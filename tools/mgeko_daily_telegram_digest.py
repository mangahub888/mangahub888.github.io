#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Mgeko Daily Telegram Digest
---------------------------
Fetches https://www.mgeko.cc/jumbo/manga/, extracts embedded
<script id="updates-data"> JSON, filters updated titles by recency,
formats per-item Telegram photo cards (cover + title + chapter + URL,
caption <= 1024 chars), and delivers them either directly via Telegram Bot API
or via Google Apps Script relay (action: SEND_TELEGRAM_DIGEST).
"""

import argparse
import json
import math
import os
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import lxml.html
import requests

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

MGEKO_JUMBO_URL = "https://www.mgeko.cc/jumbo/manga/"
MGEKO_BASE_URL = "https://www.mgeko.cc"
DEFAULT_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)
# Passive `challenge-platform` is expected on mgeko.cc and is allowed.
ACTIVE_CF_MARKERS = (
    "just a moment",
    "cf-chl-",
    "turnstile",
    "attention required",
)
BANGKOK_TZ = timezone(timedelta(hours=7))
MAX_CHUNK_CHARS = 3900
PREFIX_RESERVE_CHARS = 16
MAX_CAPTION_CHARS = 1024
DEFAULT_ITEM_DELAY_SECONDS = 3.1
MAX_RETRY_AFTER_SECONDS = 60.0

_PHOTO_FALLBACK_RE = re.compile(
    r"wrong file identifier|failed to get http url content|wrong type of the web page content"
    r"|file of size|webpage_curl_failed|webpage_media_empty|photo_invalid_dimensions"
    r"|photo_save_file_invalid|invalid file http url|failed to get url|webp|image_process_failed",
    re.IGNORECASE,
)
_NON_FALLBACK_CHAT_AUTH_RE = re.compile(
    r"chat not found|bot was blocked|user is deactivated|forbidden|unauthorized"
    r"|chat_id|not enough rights|have no rights",
    re.IGNORECASE,
)
_RETRY_AFTER_RE = re.compile(r"retry_after[=:\s]+(\d+(?:\.\d+)?)", re.IGNORECASE)


def fetch_jumbo_html(url: str = MGEKO_JUMBO_URL, timeout: int = 25) -> str:
    """Fetch the Mgeko jumbo page HTML and fail loudly on HTTP or active CF errors."""
    headers = {
        "User-Agent": DEFAULT_USER_AGENT,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
    }
    resp = requests.get(url, headers=headers, timeout=timeout)
    if resp.status_code != 200:
        raise RuntimeError(f"Mgeko fetch failed: HTTP {resp.status_code} for {url}")

    body = resp.text or ""
    lower = body.lower()
    for marker in ACTIVE_CF_MARKERS:
        if marker in lower:
            raise RuntimeError(
                f"Active Cloudflare challenge detected ('{marker}') on {url}"
            )
    return body


def extract_updates_data(page_html: str) -> Dict[str, Any]:
    """Extract and parse JSON from <script id='updates-data'>."""
    if not page_html.strip():
        raise RuntimeError("Empty HTML body received from Mgeko.")

    doc = lxml.html.fromstring(page_html)
    nodes = doc.xpath('//script[@id="updates-data"]')
    if not nodes:
        raise RuntimeError("Missing <script id=\"updates-data\"> in Mgeko HTML.")

    raw_json = (nodes[0].text_content() or "").strip()
    if not raw_json:
        raise RuntimeError("<script id=\"updates-data\"> is empty.")

    try:
        data = json.loads(raw_json)
    except json.JSONDecodeError as exc:
        raise RuntimeError(f"Invalid JSON in updates-data: {exc}") from exc

    if not isinstance(data, dict):
        raise RuntimeError("updates-data JSON root is not an object.")
    return data


def parse_when_to_hours(when_raw: Any) -> Optional[float]:
    """Convert Mgeko relative time strings (just now, 12m, 3h, 1d) to hours."""
    if when_raw is None:
        return None
    text = str(when_raw).strip().lower()
    if not text:
        return None
    if text in ("just now", "now", "moments ago"):
        return 0.0

    match = re.match(
        r"^(\d+(?:\.\d+)?)\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days|w|wk|wks|week|weeks)(?:\s+ago)?$",
        text,
    )
    if not match:
        return None

    value = float(match.group(1))
    unit = match.group(2)
    if unit.startswith("s"):
        return value / 3600.0
    if unit.startswith("m"):
        return value / 60.0
    if unit.startswith("h"):
        return value
    if unit.startswith("d"):
        return value * 24.0
    if unit.startswith("w"):
        return value * 168.0
    return None


def parse_chapter_number(ch_raw: Any) -> Optional[float]:
    """Extract numeric chapter count from a chapter label string."""
    if ch_raw is None:
        return None
    match = re.search(r"\d+(?:\.\d+)?", str(ch_raw))
    if not match:
        return None
    try:
        return float(match.group(0))
    except ValueError:
        return None


def filter_and_sort_books(
    books: List[Dict[str, Any]],
    hours: float,
    max_chapters: int = 0,
) -> List[Dict[str, Any]]:
    """Filter books by age/chapters, deduplicate by slug (keeping newest), and sort newest first."""
    by_slug: Dict[str, Dict[str, Any]] = {}
    for item in books:
        if not isinstance(item, dict):
            continue
        slug = str(item.get("slug") or "").strip()
        title = str(item.get("title") or "").strip()
        if not slug or not title:
            continue

        age_hours = parse_when_to_hours(item.get("when"))
        if age_hours is None or age_hours > hours:
            continue

        if max_chapters > 0:
            ch_num = parse_chapter_number(item.get("ch"))
            if ch_num is None or ch_num > max_chapters:
                continue

        candidate = {
            "slug": slug,
            "title": title,
            "ch": str(item.get("ch") or "?").strip(),
            "when": str(item.get("when") or "").strip(),
            "cover": str(item.get("cover") or "").strip(),
            "age_hours": age_hours,
        }
        existing = by_slug.get(slug)
        if existing is None or candidate["age_hours"] < existing["age_hours"]:
            by_slug[slug] = candidate

    results = list(by_slug.values())
    results.sort(key=lambda x: (x["age_hours"], x["title"].lower()))
    return results


def dedupe_new_items(new_items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Deduplicate the 'new' shelf by slug preserving order."""
    seen = set()
    results: List[Dict[str, Any]] = []
    for item in new_items:
        if not isinstance(item, dict):
            continue
        slug = str(item.get("slug") or "").strip()
        title = str(item.get("title") or "").strip()
        if not slug or not title or slug in seen:
            continue
        seen.add(slug)
        results.append(
            {
                "slug": slug,
                "title": title,
                "kind": str(item.get("kind") or "Unknown").strip(),
                "cover": str(item.get("cover") or "").strip(),
            }
        )
    return results


def format_manga_url(slug: str) -> str:
    return f"{MGEKO_BASE_URL}/manga/{slug.strip('/')}/"


def _fit_caption(title: str, tail_lines: List[str], max_chars: int = MAX_CAPTION_CHARS) -> str:
    """Fit a title plus trailing lines into <= max_chars, truncating title if needed."""
    safe_title = str(title or "").strip()
    suffix = "\n".join(tail_lines)
    if not suffix:
        return safe_title if len(safe_title) <= max_chars else safe_title[: max_chars - 1] + "…"
    full = f"{safe_title}\n{suffix}"
    if len(full) <= max_chars:
        return full
    available_title = max_chars - len(suffix) - 1
    if available_title <= 1:
        return suffix[:max_chars]
    return f"{safe_title[: available_title - 1]}…\n{suffix}"


def build_item_caption(title: str, ch: str, when: str, url: str) -> str:
    """Build a per-item caption (<= 1024 chars) keeping chapter and URL intact."""
    ch_text = str(ch or "?").strip()
    when_text = str(when or "").strip()
    line2 = f"ตอนที่ {ch_text} ({when_text})" if when_text else f"ตอนที่ {ch_text}"
    return _fit_caption(title, [line2, str(url or "").strip()], max_chars=MAX_CAPTION_CHARS)


def build_digest_items(
    books: List[Dict[str, Any]],
    new_items: List[Dict[str, Any]],
    include_new: bool,
) -> List[Dict[str, str]]:
    """Build per-item Telegram photo cards (no summary header message)."""
    items: List[Dict[str, str]] = []
    for book in books:
        url = format_manga_url(book["slug"])
        caption = build_item_caption(
            title=book["title"],
            ch=book.get("ch", "?"),
            when=book.get("when", ""),
            url=url,
        )
        items.append({"photo": str(book.get("cover") or "").strip(), "caption": caption})

    if include_new:
        for entry in new_items:
            url = format_manga_url(entry["slug"])
            kind = str(entry.get("kind") or "Unknown").strip()
            title_line = f"{str(entry['title']).strip()} [{kind}]"
            caption = _fit_caption(title_line, [url], max_chars=MAX_CAPTION_CHARS)
            items.append({"photo": str(entry.get("cover") or "").strip(), "caption": caption})

    return items


def _is_photo_fallback_error(status_code: Optional[int], error_text: str) -> bool:
    """Return True only for HTTP 400 photo/media/URL errors safe to fall back to text."""
    if status_code != 400:
        return False
    text = str(error_text or "")
    if _NON_FALLBACK_CHAT_AUTH_RE.search(text):
        return False
    return bool(_PHOTO_FALLBACK_RE.search(text))


def _normalize_retry_after(raw_val: Any) -> Optional[float]:
    """Convert raw retry_after value to a finite non-negative float, or None."""
    if raw_val is None or isinstance(raw_val, bool):
        return None
    try:
        val = float(raw_val)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(val) or val < 0.0:
        return None
    return val


def _extract_retry_after(text: str) -> Optional[float]:
    """Extract numeric retry_after seconds from an error message if present."""
    match = _RETRY_AFTER_RE.search(str(text or ""))
    if not match:
        return None
    return _normalize_retry_after(match.group(1))


def build_lines(
    books: List[Dict[str, Any]],
    new_items: List[Dict[str, Any]],
    include_new: bool,
    now_bkk: datetime,
    hours: float,
    max_chapters: int = 0,
) -> List[str]:
    """Build pure plain-text Telegram lines for the digest."""
    date_str = now_bkk.strftime("%Y-%m-%d")
    hours_label = f"{int(hours)}" if float(hours).is_integer() else f"{hours:g}"
    filter_note = f"ตอนที่ <= {max_chapters}" if max_chapters > 0 else "ทุกตอน"
    lines = [
        f"สรุป Mgeko อัปเดตประจำวัน ({date_str})",
        f"อัปเดตในช่วง {hours_label} ชม. ({filter_note}): {len(books)} เรื่อง",
        "",
    ]

    if not books:
        lines.append("ไม่พบเรื่องที่อัปเดตในช่วงเวลาที่กำหนด")
    else:
        for idx, item in enumerate(books, start=1):
            url = format_manga_url(item["slug"])
            title = item["title"]
            ch = item["ch"]
            when = item["when"]
            lines.append(f"{idx}. {title} — ตอนที่ {ch} ({when})")
            lines.append(url)

    if include_new:
        lines.append("")
        lines.append(f"เรื่องใหม่เข้าเว็บ ({len(new_items)} เรื่อง)")
        if not new_items:
            lines.append("ไม่มีรายการเรื่องใหม่")
        else:
            for idx, item in enumerate(new_items, start=1):
                url = format_manga_url(item["slug"])
                title = item["title"]
                kind = item["kind"]
                lines.append(f"{idx}. {title} [{kind}]")
                lines.append(url)

    return lines


def split_into_chunks(lines: List[str], max_chars: int = MAX_CHUNK_CHARS) -> List[str]:
    """Split lines into chunks <= max_chars, prefixing [i/total] when multi-chunk."""
    if not lines:
        return []

    budget = max(200, max_chars - PREFIX_RESERVE_CHARS)
    chunks: List[str] = []
    current_lines: List[str] = []
    current_len = 0

    for line in lines:
        # Guard against a single unexpectedly huge line.
        safe_line = line if len(line) <= budget else line[: budget - 1] + "…"
        added_len = len(safe_line) if not current_lines else len(safe_line) + 1
        if current_lines and current_len + added_len > budget:
            chunks.append("\n".join(current_lines))
            current_lines = [safe_line]
            current_len = len(safe_line)
        else:
            current_lines.append(safe_line)
            current_len += added_len

    if current_lines:
        chunks.append("\n".join(current_lines))

    total = len(chunks)
    if total <= 1:
        return chunks

    prefixed = [f"[{idx}/{total}]\n{chunk}" for idx, chunk in enumerate(chunks, start=1)]
    return prefixed


def send_direct_telegram(
    messages: List[str],
    bot_token: str,
    chat_id: str,
    timeout: int = 25,
) -> None:
    """Send plain-text chunks directly to Telegram Bot API."""
    api_url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
    for idx, text in enumerate(messages, start=1):
        payload = {
            "chat_id": chat_id,
            "text": text,
            "disable_web_page_preview": True,
        }
        resp = requests.post(api_url, json=payload, timeout=timeout)
        if resp.status_code != 200:
            raise RuntimeError(
                f"Telegram API error on chunk {idx}/{len(messages)}: "
                f"HTTP {resp.status_code} {resp.text[:300]}"
            )
        try:
            body = resp.json()
        except ValueError as exc:
            raise RuntimeError(
                f"Invalid JSON from Telegram API on chunk {idx}: {exc}"
            ) from exc
        if not body.get("ok"):
            raise RuntimeError(
                f"Telegram API rejected chunk {idx}/{len(messages)}: {body}"
            )


def _redact_secret(text: str, secret: str) -> str:
    if secret and secret in text:
        return text.replace(secret, "[REDACTED]")
    return text


def _post_telegram_method(
    method: str,
    payload: Dict[str, Any],
    bot_token: str,
    timeout: int = 25,
) -> Dict[str, Any]:
    api_url = f"https://api.telegram.org/bot{bot_token}/{method}"
    try:
        resp = requests.post(api_url, json=payload, timeout=timeout)
    except Exception as exc:
        safe_exc = _redact_secret(str(exc), bot_token)
        return {"ok": False, "status_code": None, "retry_after": None, "error": safe_exc}

    body: Optional[Dict[str, Any]] = None
    try:
        parsed = resp.json()
        if isinstance(parsed, dict):
            body = parsed
    except ValueError:
        body = None

    if resp.status_code == 200 and body is not None and body.get("ok") is True:
        return {"ok": True, "status_code": 200, "body": body}

    detail = str(body.get("description")) if (body and body.get("description")) else (resp.text or "")[:300]
    safe_detail = _redact_secret(detail, bot_token)
    retry_after: Optional[float] = None
    if resp.status_code == 429 and body and isinstance(body.get("parameters"), dict):
        retry_after = _normalize_retry_after(body["parameters"].get("retry_after"))
    if retry_after is None and resp.status_code == 429:
        retry_after = _extract_retry_after(safe_detail)
    retry_suffix = f" (retry_after={retry_after:g})" if retry_after is not None else ""
    return {
        "ok": False,
        "status_code": resp.status_code,
        "retry_after": retry_after,
        "error": f"Telegram {method} error (HTTP {resp.status_code}): {safe_detail}{retry_suffix}",
    }


def _send_direct_with_retry(
    method: str,
    payload: Dict[str, Any],
    bot_token: str,
    timeout: int = 25,
) -> Dict[str, Any]:
    res = _post_telegram_method(method, payload, bot_token=bot_token, timeout=timeout)
    if not res["ok"] and res.get("status_code") == 429:
        retry_after = _normalize_retry_after(res.get("retry_after"))
        if retry_after is not None:
            if retry_after > MAX_RETRY_AFTER_SECONDS:
                raise RuntimeError(
                    f"Telegram {method} retry_after={retry_after:g}s exceeds "
                    f"max cap of {MAX_RETRY_AFTER_SECONDS:g}s"
                )
            time.sleep(retry_after + 1.0)
            res = _post_telegram_method(method, payload, bot_token=bot_token, timeout=timeout)
    return res


def send_direct_telegram_items(
    items: List[Dict[str, str]],
    bot_token: str,
    chat_id: str,
    delay_seconds: float = DEFAULT_ITEM_DELAY_SECONDS,
    timeout: int = 25,
) -> Dict[str, int]:
    """Send per-item photo cards directly to Telegram Bot API with text fallback."""
    sent = 0
    photos = 0
    fallbacks = 0
    total = len(items)
    for idx, item in enumerate(items, start=1):
        photo = str(item.get("photo") or "").strip()
        caption = str(item.get("caption") or "").strip()
        if not caption:
            continue

        if photo:
            res = _send_direct_with_retry(
                "sendPhoto",
                {"chat_id": chat_id, "photo": photo, "caption": caption[:MAX_CAPTION_CHARS]},
                bot_token=bot_token,
                timeout=timeout,
            )
            if res["ok"]:
                sent += 1
                photos += 1
            elif _is_photo_fallback_error(res.get("status_code"), res.get("error", "")):
                fb_res = _send_direct_with_retry(
                    "sendMessage",
                    {"chat_id": chat_id, "text": caption},
                    bot_token=bot_token,
                    timeout=timeout,
                )
                if not fb_res["ok"]:
                    raise RuntimeError(f"Item {idx}/{total} fallback failed: {fb_res['error']}")
                sent += 1
                fallbacks += 1
            else:
                raise RuntimeError(f"Item {idx}/{total} failed: {res['error']}")
        else:
            res = _send_direct_with_retry(
                "sendMessage",
                {"chat_id": chat_id, "text": caption},
                bot_token=bot_token,
                timeout=timeout,
            )
            if not res["ok"]:
                raise RuntimeError(f"Item {idx}/{total} failed: {res['error']}")
            sent += 1
            fallbacks += 1

        if idx < total and delay_seconds > 0:
            time.sleep(delay_seconds)

    return {"sent": sent, "photos": photos, "fallbacks": fallbacks}


def send_via_gas_relay_items(
    items: List[Dict[str, str]],
    gas_url: str,
    passcode: str,
    delay_seconds: float = DEFAULT_ITEM_DELAY_SECONDS,
    timeout: int = 60,
) -> Dict[str, int]:
    """Relay per-item photo cards through GAS SEND_TELEGRAM_DIGEST (1 item per POST)."""
    sent = 0
    photos = 0
    fallbacks = 0
    total = len(items)

    for idx, item in enumerate(items, start=1):
        payload = {
            "action": "SEND_TELEGRAM_DIGEST",
            "passcode": passcode,
            "payload": {
                "items": [item],
            },
        }
        attempt = 0
        while True:
            attempt += 1
            try:
                resp = requests.post(gas_url, json=payload, timeout=timeout)
            except requests.RequestException as exc:
                raise RuntimeError(
                    _redact_secret(
                        f"GAS relay request failed on item {idx}/{total}: {exc}",
                        passcode,
                    )
                ) from exc
            if resp.status_code != 200:
                raise RuntimeError(
                    _redact_secret(
                        f"GAS relay error on item {idx}/{total}: HTTP {resp.status_code} {resp.text[:300]}",
                        passcode,
                    )
                )
            try:
                body = resp.json()
            except ValueError as exc:
                raise RuntimeError(
                    _redact_secret(
                        f"Invalid JSON from GAS relay on item {idx}/{total}: {exc}",
                        passcode,
                    )
                ) from exc

            if not isinstance(body, dict) or body.get("status") != "success":
                err_msg = str(body.get("message") if isinstance(body, dict) else body)
                if attempt == 1 and "429" in err_msg:
                    retry_after = _extract_retry_after(err_msg)
                    if retry_after is not None:
                        if retry_after > MAX_RETRY_AFTER_SECONDS:
                            raise RuntimeError(
                                _redact_secret(
                                    f"GAS relay retry_after={retry_after:g}s on item {idx}/{total} "
                                    f"exceeds max cap of {MAX_RETRY_AFTER_SECONDS:g}s",
                                    passcode,
                                )
                            )
                        time.sleep(retry_after + 1.0)
                        continue
                raise RuntimeError(
                    _redact_secret(
                        f"GAS relay returned non-success status on item {idx}/{total}: {body}",
                        passcode,
                    )
                )

            data = body.get("data")
            if not isinstance(data, dict) or data.get("sent") != 1:
                raise RuntimeError(
                    _redact_secret(
                        f"GAS relay sent count mismatch on item {idx}/{total} (expected 1): {body}",
                        passcode,
                    )
                )
            sent += 1
            photos += int(data.get("photos") or 0)
            fallbacks += int(data.get("fallbacks") or 0)
            break

        if idx < total and delay_seconds > 0:
            time.sleep(delay_seconds)

    return {"sent": sent, "photos": photos, "fallbacks": fallbacks}


def send_via_gas_relay(
    messages: List[str],
    gas_url: str,
    passcode: str,
    timeout: int = 60,
) -> None:
    """Relay plain-text message chunks through Google Apps Script SEND_TELEGRAM_DIGEST action."""
    payload = {
        "action": "SEND_TELEGRAM_DIGEST",
        "passcode": passcode,
        "payload": {
            "messages": messages,
        },
    }
    try:
        resp = requests.post(gas_url, json=payload, timeout=timeout)
    except requests.RequestException as exc:
        raise RuntimeError(
            _redact_secret(f"GAS relay request failed: {exc}", passcode)
        ) from exc
    if resp.status_code != 200:
        raise RuntimeError(
            _redact_secret(
                f"GAS relay error: HTTP {resp.status_code} {resp.text[:300]}",
                passcode,
            )
        )
    try:
        body = resp.json()
    except ValueError as exc:
        raise RuntimeError(
            _redact_secret(f"Invalid JSON from GAS relay: {exc}", passcode)
        ) from exc

    if not isinstance(body, dict) or body.get("status") != "success":
        raise RuntimeError(
            _redact_secret(f"GAS relay returned non-success status: {body}", passcode)
        )
    data = body.get("data")
    if not isinstance(data, dict) or data.get("sent") != len(messages):
        raise RuntimeError(
            _redact_secret(
                f"GAS relay sent count mismatch (expected {len(messages)}): {body}",
                passcode,
            )
        )
    if "total" in data and data.get("total") != len(messages):
        raise RuntimeError(
            _redact_secret(
                f"GAS relay total count mismatch (expected {len(messages)}): {body}",
                passcode,
            )
        )


def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Fetch Mgeko daily updates and send per-item Telegram cover cards."
    )
    parser.add_argument(
        "--hours",
        type=float,
        default=24.0,
        help="Include updates newer than or equal to this many hours (default: 24).",
    )
    parser.add_argument(
        "--max-chapters",
        type=int,
        default=34,
        help="Only include titles with chapter <= max-chapters (0 = all, default: 34).",
    )
    parser.add_argument(
        "--include-new",
        action="store_true",
        help="Include the 'new' shelf section from updates-data.",
    )
    parser.add_argument(
        "--delay",
        type=float,
        default=DEFAULT_ITEM_DELAY_SECONDS,
        help=f"Seconds to sleep between Telegram items (default: {DEFAULT_ITEM_DELAY_SECONDS}).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print item count, cover URLs, and captions without sending.",
    )
    return parser.parse_args(argv)


def main(argv: Optional[List[str]] = None) -> int:
    args = parse_args(argv)
    if args.hours < 0:
        raise RuntimeError("--hours must be >= 0")
    if args.max_chapters < 0:
        raise RuntimeError("--max-chapters must be >= 0")
    if args.delay < 0:
        raise RuntimeError("--delay must be >= 0")

    page_html = fetch_jumbo_html()
    data = extract_updates_data(page_html)

    raw_books = data.get("books")
    if not isinstance(raw_books, list):
        raise RuntimeError("updates-data missing valid 'books' list.")
    raw_new = data.get("new") if isinstance(data.get("new"), list) else []

    filtered_books = filter_and_sort_books(
        raw_books,
        hours=args.hours,
        max_chapters=args.max_chapters,
    )
    new_items = dedupe_new_items(raw_new) if args.include_new else []
    items = build_digest_items(filtered_books, new_items, include_new=args.include_new)

    if args.dry_run:
        print(
            f"[DRY-RUN] updates={len(filtered_books)} new={len(new_items)} "
            f"items={len(items)}"
        )
        for idx, item in enumerate(items, start=1):
            print(f"\n--- ITEM {idx}/{len(items)} (len={len(item['caption'])}) ---")
            print(f"cover: {item['photo'] or '(none)'}")
            print(item["caption"])
        return 0

    if not items:
        print("No matching updates found; nothing to send.")
        return 0

    bot_token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
    gas_url = os.environ.get("GAS_URL", "").strip()
    passcode = os.environ.get("PASSCODE", "").strip()

    if bot_token and chat_id:
        stats = send_direct_telegram_items(
            items,
            bot_token=bot_token,
            chat_id=chat_id,
            delay_seconds=args.delay,
        )
        print(
            f"Sent {stats['sent']} item(s) directly via Telegram Bot API "
            f"(photos={stats['photos']}, fallbacks={stats['fallbacks']})."
        )
        return 0

    if gas_url:
        stats = send_via_gas_relay_items(
            items,
            gas_url=gas_url,
            passcode=passcode,
            delay_seconds=args.delay,
        )
        print(
            f"Sent {stats['sent']} item(s) via GAS relay (SEND_TELEGRAM_DIGEST) "
            f"(photos={stats['photos']}, fallbacks={stats['fallbacks']})."
        )
        return 0

    raise RuntimeError(
        "Missing delivery credentials: set TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID, "
        "or set GAS_URL (+ PASSCODE)."
    )


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        raise SystemExit(1)
