#!/usr/bin/env python3
# -*- coding: utf-8 -*-

import argparse
import base64
import html
import io
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

GAS_URL = os.environ.get(
    "GAS_URL",
    "https://script.google.com/macros/s/AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw/exec",
)
PASSCODE = os.environ.get("PASSCODE", "10211032")
TARGET_TOTAL_PAGES = 20
ASURA_BASE_URL = "https://asurascans.com"
DEFAULT_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)
HTML_ACCEPT = "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8"
IMAGE_ACCEPT = "image/webp,*/*;q=0.8"


def call_gas(action, payload=None, retries=3):
    body = {
        "passcode": PASSCODE,
        "action": action,
        "payload": payload or {},
    }
    data = json.dumps(body).encode("utf-8")
    for attempt in range(1, retries + 1):
        try:
            req = urllib.request.Request(
                GAS_URL,
                data=data,
                headers={"Content-Type": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=90) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as e:
            if attempt == retries:
                return {"status": "error", "message": str(e)}
            time.sleep(2 * attempt)


def build_html_headers(referer=None, cookie=""):
    headers = {
        "User-Agent": DEFAULT_USER_AGENT,
        "Accept": HTML_ACCEPT,
        "Referer": referer or f"{ASURA_BASE_URL}/",
    }
    if cookie:
        headers["Cookie"] = cookie
    return headers


def build_image_headers(referer=None):
    return {
        "User-Agent": DEFAULT_USER_AGENT,
        "Accept": IMAGE_ACCEPT,
        "Referer": referer or f"{ASURA_BASE_URL}/",
    }


def decode_astro_props(value):
    if isinstance(value, list):
        if len(value) == 1 and value[0] == 0:
            return None
        if len(value) == 2 and value[0] == 0:
            return decode_astro_props(value[1])
        if len(value) == 2 and value[0] == 1 and isinstance(value[1], list):
            return [decode_astro_props(item) for item in value[1]]
        return [decode_astro_props(item) for item in value]
    if isinstance(value, dict):
        return {k: decode_astro_props(v) for k, v in value.items()}
    return value


def extract_astro_island_props(page_html, component_substring):
    for match in re.finditer(r"<astro-island\b[^>]*>", page_html, re.IGNORECASE):
        tag = match.group(0)
        comp_match = re.search(r'component-url=(["\'])(.*?)\1', tag, re.IGNORECASE)
        if not comp_match or component_substring not in comp_match.group(2):
            continue
        props_match = re.search(r'props=(["\'])(.*?)\1', tag, re.IGNORECASE)
        if not props_match:
            continue
        raw_json = html.unescape(props_match.group(2))
        return decode_astro_props(json.loads(raw_json))
    return None


def format_chapter_number(num):
    if num is None:
        return ""
    try:
        val = float(num)
        return str(int(val)) if val.is_integer() else str(val)
    except (TypeError, ValueError):
        return str(num).strip()


def normalize_asura_url(url):
    cleaned = str(url or "").strip()
    if not cleaned:
        return ""
    if cleaned.startswith("/"):
        cleaned = f"{ASURA_BASE_URL}{cleaned}"
    elif not re.match(r"^https?://", cleaned, re.IGNORECASE):
        cleaned = f"https://{cleaned}"
    parsed = urllib.parse.urlsplit(cleaned)
    scheme = parsed.scheme or "https"
    netloc = parsed.netloc or "asurascans.com"
    path = parsed.path.rstrip("/")
    return urllib.parse.urlunsplit((scheme, netloc, path, "", ""))


def parse_asura_url(url):
    normalized = normalize_asura_url(url)
    chapter_match = re.search(
        r"/comics/([^/?#]+)/chapter/([^/?#]+)$",
        normalized,
        re.IGNORECASE,
    )
    if chapter_match:
        slug = chapter_match.group(1)
        ch_str = chapter_match.group(2)
        try:
            ch_num = float(ch_str)
        except ValueError:
            ch_num = None
        return {
            "type": "chapter",
            "url": normalized,
            "seriesSlug": slug,
            "chapterNumber": ch_num,
            "chapterStr": ch_str,
        }

    series_match = re.search(r"/comics/([^/?#]+)$", normalized, re.IGNORECASE)
    if series_match:
        return {
            "type": "series",
            "url": normalized,
            "seriesSlug": series_match.group(1),
            "chapterNumber": None,
            "chapterStr": "",
        }

    return {
        "type": "unknown",
        "url": normalized,
        "seriesSlug": "",
        "chapterNumber": None,
        "chapterStr": "",
    }


def extract_dom_fallback_pages(page_html):
    urls = []
    seen = set()

    patterns = [
        r'<div[^>]*\bdata-page\b[^>]*>[\s\S]*?<img[^>]*\bsrc=["\']([^"\']+)["\']',
        r'<img[^>]*\bdata-page-index\b[^>]*\bsrc=["\']([^"\']+)["\']',
        r'<img[^>]*\bsrc=["\']([^"\']+)["\'][^>]*\bdata-page-index\b',
    ]
    for pattern in patterns:
        for m in re.finditer(pattern, page_html, re.IGNORECASE):
            img_url = html.unescape(m.group(1).strip())
            if img_url and img_url not in seen:
                seen.add(img_url)
                urls.append({"url": img_url, "width": 0, "height": 0})
    return urls


def filter_credit_banner(pages, skip_credit_banner=False):
    if not skip_credit_banner or len(pages) <= 1:
        return list(pages), False
    first = pages[0]
    width = first.get("width") or 0
    height = first.get("height") or 0
    if width > 0 and height > 0 and width > height:
        return list(pages[1:]), True
    return list(pages), False


def filter_downloadable_chapters(chapters, current_chap=0.0):
    eligible = []
    skipped_premium = []
    for ch in chapters:
        num = ch.get("number")
        if num is None:
            continue
        try:
            c_num = float(num)
        except (TypeError, ValueError):
            continue
        if c_num <= current_chap:
            continue
        if ch.get("is_premium") is True:
            skipped_premium.append(ch)
            continue
        eligible.append(ch)
    eligible.sort(key=lambda c: float(c.get("number", 0)))
    return eligible, skipped_premium


def fetch_html(url, cookie="", timeout=25):
    req = urllib.request.Request(url, headers=build_html_headers(cookie=cookie))
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def _extract_page_title(page_html):
    h1_match = re.search(r"<h1[^>]*>([\s\S]*?)</h1>", page_html, re.IGNORECASE)
    if h1_match:
        title = html.unescape(re.sub(r"<[^>]+>", "", h1_match.group(1))).strip()
        if title:
            return title
    og_match = re.search(
        r'<meta[^>]*property=["\']og:title["\'][^>]*content=["\']([^"\']+)["\']',
        page_html,
        re.IGNORECASE,
    )
    if og_match:
        title = html.unescape(og_match.group(1)).strip()
        return re.sub(r"\s*[-|–]\s*Asura\s*Scans.*$", "", title, flags=re.IGNORECASE).strip()
    t_match = re.search(r"<title>([\s\S]*?)</title>", page_html, re.IGNORECASE)
    if t_match:
        title = html.unescape(t_match.group(1)).strip()
        return re.sub(r"\s*[-|–]\s*Asura\s*Scans.*$", "", title, flags=re.IGNORECASE).strip()
    return ""


def fetch_series_info(series_url, cookie=""):
    normalized = normalize_asura_url(series_url)
    try:
        page_html = fetch_html(normalized, cookie=cookie)
    except Exception as e:
        return {"success": False, "error": f"Failed to fetch series page: {e}"}

    props = extract_astro_island_props(page_html, "ChapterListReact")
    if not isinstance(props, dict):
        return {"success": False, "error": "ChapterListReact astro-island props not found"}

    parsed = parse_asura_url(normalized)
    public_url = str(props.get("publicUrl") or f"/comics/{parsed['seriesSlug']}").rstrip("/")
    if not public_url.startswith("/"):
        public_url = f"/{public_url}"

    raw_chapters = props.get("chapters") or []
    chapters = []
    for ch in raw_chapters:
        if not isinstance(ch, dict):
            continue
        num = ch.get("number")
        num_str = format_chapter_number(num)
        ch_url = f"{ASURA_BASE_URL}{public_url}/chapter/{num_str}" if num_str else ""
        chapters.append(
            {
                "id": ch.get("id"),
                "number": num,
                "slug": ch.get("slug"),
                "page_count": ch.get("page_count"),
                "is_premium": bool(ch.get("is_premium", False)),
                "early_access_until": ch.get("early_access_until"),
                "published_at": ch.get("published_at"),
                "time_ago": ch.get("time_ago"),
                "chapterUrl": ch_url,
            }
        )

    return {
        "success": True,
        "url": normalized,
        "title": _extract_page_title(page_html),
        "seriesSlug": props.get("seriesSlug") or parsed["seriesSlug"],
        "publicUrl": public_url,
        "totalChapters": props.get("totalChapters", len(chapters)),
        "coverUrl": props.get("coverUrl") or "",
        "chapters": chapters,
    }


def fetch_chapter_info(chapter_url, cookie="", skip_credit_banner=False):
    normalized = normalize_asura_url(chapter_url)
    try:
        page_html = fetch_html(normalized, cookie=cookie)
    except Exception as e:
        return {"success": False, "error": f"Failed to fetch chapter page: {e}"}

    props = extract_astro_island_props(page_html, "ChapterReader")
    if isinstance(props, dict):
        is_locked = bool(props.get("isLocked", False))
        is_premium = bool(props.get("isPremium", False))
        raw_pages = [p for p in (props.get("pages") or []) if isinstance(p, dict) and p.get("url")]
        if not raw_pages and not is_locked and not is_premium:
            raw_pages = extract_dom_fallback_pages(page_html)

        pages, skipped_banner = filter_credit_banner(raw_pages, skip_credit_banner=skip_credit_banner)
        images = [p["url"] for p in pages]
        series_name = props.get("seriesName") or _extract_page_title(page_html)
        ch_num = props.get("chapterNumber")
        ch_num_str = format_chapter_number(ch_num)
        ch_title = props.get("chapterTitle")
        display_title = f"{series_name} Chapter {ch_num_str}".strip() if ch_num_str else series_name

        return {
            "success": True,
            "chapterUrl": normalized,
            "seriesName": series_name,
            "seriesSlug": props.get("seriesSlug") or parse_asura_url(normalized)["seriesSlug"],
            "chapterNumber": ch_num,
            "chapterTitle": ch_title,
            "title": display_title,
            "isLocked": is_locked,
            "isPremium": is_premium,
            "unlockTime": props.get("unlockTime"),
            "pages": pages,
            "images": images,
            "imagesCount": len(images),
            "skippedBanner": skipped_banner,
            "prevChapter": props.get("prevChapter"),
            "nextChapter": props.get("nextChapter"),
            "chapterList": props.get("chapterList") or [],
        }

    fallback_pages = extract_dom_fallback_pages(page_html)
    if fallback_pages:
        pages, skipped_banner = filter_credit_banner(
            fallback_pages,
            skip_credit_banner=skip_credit_banner,
        )
        parsed = parse_asura_url(normalized)
        images = [p["url"] for p in pages]
        title = _extract_page_title(page_html)
        return {
            "success": True,
            "chapterUrl": normalized,
            "seriesName": title,
            "seriesSlug": parsed["seriesSlug"],
            "chapterNumber": parsed["chapterNumber"],
            "chapterTitle": None,
            "title": title,
            "isLocked": False,
            "isPremium": False,
            "unlockTime": None,
            "pages": pages,
            "images": images,
            "imagesCount": len(images),
            "skippedBanner": skipped_banner,
            "prevChapter": None,
            "nextChapter": None,
            "chapterList": [],
        }

    return {"success": False, "error": "ChapterReader astro-island props and DOM images not found"}


def download_asura_image(url, retries=3):
    req = urllib.request.Request(url, headers=build_image_headers())
    for attempt in range(1, retries + 1):
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                data = resp.read()
                if data:
                    return data
        except Exception:
            if attempt == retries:
                return None
            time.sleep(1 * attempt)
    return None


def stitch_asurascans_pages_in_memory(downloaded_slices):
    valid_slices = [Image.open(io.BytesIO(b)).convert("RGB") for b in downloaded_slices if b]
    if not valid_slices:
        return []

    sample_idx = 14 if len(valid_slices) >= 15 else len(valid_slices) // 2
    standard_width = valid_slices[sample_idx].width

    class SliceInfo:
        def __init__(self, img, y_top, y_bottom, scale):
            self.img = img
            self.y_top = y_top
            self.y_bottom = y_bottom
            self.scale = scale

    running_y = 0
    slices = []
    for img in valid_slices:
        scale = standard_width / img.width
        scaled_h = round(img.height * scale)
        slices.append(SliceInfo(img, running_y, running_y + scaled_h, scale))
        running_y += scaled_h

    total_chapter_height = running_y
    target_parts = TARGET_TOTAL_PAGES
    page_target_height = math.ceil(total_chapter_height / target_parts)

    pages = []
    for part_idx in range(target_parts):
        part_num = part_idx + 1
        y_start = part_idx * page_target_height
        y_end = min((part_idx + 1) * page_target_height, total_chapter_height)
        page_h = y_end - y_start
        if page_h <= 0:
            continue

        canvas = Image.new("RGB", (standard_width, page_h), (255, 255, 255))
        for s in slices:
            if s.y_bottom <= y_start or s.y_top >= y_end:
                continue
            y_overlap_start = max(s.y_top, y_start)
            y_overlap_end = min(s.y_bottom, y_end)
            draw_h = y_overlap_end - y_overlap_start
            if draw_h <= 0:
                continue

            slice_top_offset = y_overlap_start - s.y_top
            sy = round(slice_top_offset / s.scale)
            sh = round(draw_h / s.scale)
            sy = max(0, min(s.img.height - 1, sy))
            sh = max(1, min(s.img.height - sy, sh))

            cropped = s.img.crop((0, sy, s.img.width, sy + sh))
            if cropped.width == standard_width and cropped.height == draw_h:
                resized = cropped
            else:
                resized = cropped.resize((standard_width, draw_h), Image.Resampling.BILINEAR)
            dy = y_overlap_start - y_start
            canvas.paste(resized, (0, dy))

        buf = io.BytesIO()
        canvas.save(buf, format="JPEG", quality=85)
        pages.append((f"{part_num:03d}.jpg", buf.getvalue(), page_h))

    return pages


def process_single_asurascans_chapter(task, dry_run=False, skip_credit_banner=False):
    manga_id = task.get("mangaId")
    manga_name = task.get("mangaName")
    chapter_title = task.get("chapterTitle")
    chapter_num = task.get("chapterNum")
    chapter_url = task.get("chapterUrl")

    print(f"\n[AsuraScans] Processing: {manga_name} {chapter_title}")
    print(f"URL: {chapter_url}")

    info = fetch_chapter_info(chapter_url, skip_credit_banner=skip_credit_banner)
    if not info.get("success"):
        print(f"Failed to fetch chapter info: {info.get('error')}")
        return False

    if info.get("isLocked") or info.get("isPremium"):
        print(
            f"Skipping locked/premium chapter: {chapter_title} "
            f"(isLocked={info.get('isLocked')}, isPremium={info.get('isPremium')}, "
            f"unlockTime={info.get('unlockTime')})"
        )
        return False

    raw_images = info.get("images") or []
    total_slices = len(raw_images)
    if total_slices == 0:
        print(f"No images found for {chapter_title}")
        return False

    banner_note = " (credit banner skipped)" if info.get("skippedBanner") else ""
    print(f"Found {total_slices} images{banner_note}")

    t_dl = time.time()
    downloaded_slices = [None] * total_slices

    def _dl_worker(item_tuple):
        idx, u = item_tuple
        return idx, download_asura_image(u)

    with ThreadPoolExecutor(max_workers=12) as executor:
        futures = [executor.submit(_dl_worker, (i, raw_images[i])) for i in range(total_slices)]
        for fut in as_completed(futures):
            i_idx, i_bytes = fut.result()
            downloaded_slices[i_idx] = i_bytes

    success_slices = sum(1 for b in downloaded_slices if b is not None)
    print(f"Downloaded {success_slices}/{total_slices} images in {time.time() - t_dl:.1f}s")
    if success_slices != total_slices:
        failed_indices = [i + 1 for i, b in enumerate(downloaded_slices) if b is None]
        preview = ", ".join(str(i) for i in failed_indices[:10])
        suffix = "..." if len(failed_indices) > 10 else ""
        print(
            f"Aborting incomplete chapter: {len(failed_indices)}/{total_slices} image(s) failed "
            f"(pages: {preview}{suffix})"
        )
        return False

    t_stitch = time.time()
    stitched_pages = stitch_asurascans_pages_in_memory(downloaded_slices)
    total_parts = len(stitched_pages)
    if total_parts == 0:
        print("Failed to stitch chapter pages")
        return False

    total_bytes = sum(len(b) for _, b, _ in stitched_pages)
    print(
        f"Stitched {total_parts} pages ({total_bytes / 1024:.1f} KB total) "
        f"in {time.time() - t_stitch:.1f}s"
    )

    if dry_run:
        print("[DRY-RUN] Skipping Drive/GAS upload and RawTracker update.")
        return True

    pages_payloads = [None] * total_parts
    for idx, (p_name, img_bytes, _h) in enumerate(stitched_pages):
        part_num = idx + 1
        b64_str = base64.b64encode(img_bytes).decode("utf-8")
        pages_payloads[idx] = {
            "mangaName": manga_name,
            "chapter": chapter_title,
            "partIndex": part_num,
            "totalParts": total_parts,
            "fileName": p_name,
            "mimeType": "image/jpeg",
            "base64Data": f"data:image/jpeg;base64,{b64_str}",
            "isLastPart": False,
            "clearFolder": False,
            "mangaId": manga_id,
            "skipQueue": True,
            "isTest": False,
            "uploadername": "Apt",
            "uploadstatus": "เสร็จแล้ว",
        }

    t_up = time.time()
    p1 = pages_payloads[0]
    p1["clearFolder"] = True
    p1["isLastPart"] = total_parts == 1
    p1["skipQueue"] = total_parts > 1

    res_p1 = call_gas("UPLOAD_CHAPTER_STITCHED_PART", p1)
    if res_p1.get("status") != "success":
        print(f"Upload Phase A failed: {res_p1.get('message')}")
        return False

    last_folder_url = res_p1.get("data", {}).get("folderUrl") or ""
    print(f"Phase A complete: {last_folder_url}")

    if total_parts > 2:
        def _upload_worker(payload):
            payload["worklink"] = f"[อัป Raw] {last_folder_url}"
            payload["skipQueue"] = True
            payload["isLastPart"] = False
            last_err = "Unknown error"
            for attempt in range(1, 4):
                try:
                    res = call_gas("UPLOAD_CHAPTER_STITCHED_PART", payload)
                    if res.get("status") == "success":
                        return payload["partIndex"], True, ""
                    last_err = res.get("message") or res.get("error") or f"status={res.get('status')}"
                    time.sleep(1 * attempt)
                except Exception as ex:
                    last_err = str(ex)
                    if attempt == 3:
                        return payload["partIndex"], False, last_err
                    time.sleep(1 * attempt)
            return payload["partIndex"], False, last_err

        failed_pages = []
        with ThreadPoolExecutor(max_workers=5) as executor:
            futures = [executor.submit(_upload_worker, pages_payloads[i]) for i in range(1, total_parts - 1)]
            for fut in as_completed(futures):
                p_idx, ok, err_msg = fut.result()
                if not ok:
                    failed_pages.append((p_idx, err_msg))
                    print(f"Phase B page {p_idx:02d}/{total_parts} failed: {err_msg}")

        if failed_pages:
            failed_summary = ", ".join(f"{idx:02d}" for idx, _ in sorted(failed_pages))
            print(f"Aborting before Phase C: {len(failed_pages)} Phase B page(s) failed ({failed_summary})")
            return False

    if total_parts > 1:
        p_last = pages_payloads[total_parts - 1]
        p_last["worklink"] = f"[อัป Raw] {last_folder_url}"
        p_last["isLastPart"] = True
        p_last["skipQueue"] = False
        p_last["uploadername"] = "Apt"
        p_last["uploadstatus"] = "เสร็จแล้ว"

        res_last = call_gas("UPLOAD_CHAPTER_STITCHED_PART", p_last)
        if res_last.get("status") != "success":
            print(f"Upload Phase C failed: {res_last.get('message')}")
            return False
        last_folder_url = res_last.get("data", {}).get("folderUrl") or last_folder_url

    print(f"Upload complete ({total_parts} pages in {time.time() - t_up:.1f}s): {last_folder_url}")

    comp_res = call_gas(
        "COMPLETE_RAW_TRACKER_CHAPTER",
        {
            "mangaId": manga_id,
            "chapterNum": chapter_num,
        },
    )
    comp_data = comp_res.get("data") if isinstance(comp_res, dict) else None
    if (
        not isinstance(comp_res, dict)
        or comp_res.get("status") != "success"
        or (isinstance(comp_data, dict) and (comp_data.get("error") or comp_data.get("success") is False))
    ):
        err_detail = (
            (comp_data.get("error") or comp_data.get("message"))
            if isinstance(comp_data, dict) and (comp_data.get("error") or comp_data.get("success") is False)
            else (comp_res.get("message") or comp_res.get("error") if isinstance(comp_res, dict) else comp_res)
        )
        print(f"RawTracker update failed: {err_detail}")
        return False
    print(f"RawTracker updated: {comp_res.get('message')}")
    return True


def get_pending_asurascans_tasks():
    print("\nScanning Asura Scans trackers from RawTracker & Mangas...")
    res = call_gas("GET_RAW_TRACKER_LIST")
    if res.get("status") != "success":
        print(f"Failed to fetch RawTracker list: {res}")
        return []

    m_res = call_gas("GET_MANGA_LIST")
    m_map = {}
    if m_res.get("status") == "success":
        m_map = {str(m.get("mangaid")): m for m in m_res.get("data", [])}

    trackers = res.get("data", [])
    asura_trackers = [t for t in trackers if "asurascans.com" in str(t.get("url", "")).lower()]
    print(f"Found {len(asura_trackers)} Asura Scans series in RawTracker")

    pending_tasks = []
    for t in asura_trackers:
        status = str(t.get("status", ""))
        url = t.get("url", "")
        manga_name = t.get("manganame")
        manga_id = str(t.get("mangaid"))

        m_obj = m_map.get(manga_id, {})
        m_status = str(m_obj.get("status") or m_obj.get("Status") or "").strip().lower()
        if m_status in ("drop", "dropped", "เลิกทำแล้ว"):
            continue

        manga_last_chap = float(m_obj.get("lastchapter") or 0) if m_obj else 0.0
        rt_curr_chap = float(t.get("currentchapter") or 0) if t.get("currentchapter") else 0.0
        current_chap = rt_curr_chap if rt_curr_chap > 0 else manga_last_chap
        last_raw_count = float(t.get("lastrawcount") or 0)

        if "มีตอนใหม่" not in status and last_raw_count <= current_chap:
            continue

        series_info = fetch_series_info(url)
        if not series_info.get("success"):
            print(f"   Failed to fetch series {manga_name}: {series_info.get('error')}")
            continue

        eligible, skipped_premium = filter_downloadable_chapters(
            series_info.get("chapters", []),
            current_chap=current_chap,
        )
        for p_ch in skipped_premium:
            print(
                f"   Skipping premium chapter: {manga_name} Chapter {format_chapter_number(p_ch.get('number'))} "
                f"(early_access_until={p_ch.get('early_access_until')})"
            )

        for ch in eligible:
            c_num = float(ch["number"])
            c_num_str = format_chapter_number(c_num)
            pending_tasks.append(
                {
                    "trackerId": t.get("trackerid"),
                    "mangaId": manga_id,
                    "mangaName": manga_name,
                    "chapterTitle": f"Chapter {c_num_str}",
                    "chapterNum": c_num,
                    "chapterUrl": ch["chapterUrl"],
                    "connector": "asurascans",
                }
            )
            print(f"   Queued: {manga_name} Chapter {c_num_str} -> {ch['chapterUrl']}")

    return pending_tasks


def countdown_sleep(seconds=300):
    mins_total = seconds // 60
    print(f"\nCooldown {mins_total}m ({seconds}s) before next chapter...", flush=True)

    if not sys.stdout.isatty():
        step = 60
        remaining = seconds
        while remaining > 0:
            mins = remaining // 60
            secs = remaining % 60
            print(f"   [AsuraScans Cooldown] {mins:02d}:{secs:02d} remaining...", flush=True)
            sleep_time = min(step, remaining)
            time.sleep(sleep_time)
            remaining -= sleep_time
        return

    for remaining in range(seconds, 0, -1):
        mins = remaining // 60
        secs = remaining % 60
        print(
            f"\r   [AsuraScans Cooldown] {mins:02d}:{secs:02d} remaining... (Ctrl+C to skip)",
            end="",
            flush=True,
        )
        try:
            time.sleep(1)
        except KeyboardInterrupt:
            print("\n   Cooldown skipped.", flush=True)
            return
    print("\n   Cooldown complete.", flush=True)


def _print_info_only(url, skip_credit_banner=False):
    parsed = parse_asura_url(url)
    if parsed["type"] == "chapter":
        info = fetch_chapter_info(url, skip_credit_banner=skip_credit_banner)
        if not info.get("success"):
            print(f"Error: {info.get('error')}")
            return 1
        print(f"Type: chapter")
        print(f"Series: {info.get('seriesName')} ({info.get('seriesSlug')})")
        print(f"Chapter: {format_chapter_number(info.get('chapterNumber'))}")
        if info.get("chapterTitle"):
            print(f"ChapterTitle: {info.get('chapterTitle')}")
        print(f"IsLocked: {info.get('isLocked')}")
        print(f"IsPremium: {info.get('isPremium')}")
        if info.get("unlockTime"):
            print(f"UnlockTime: {info.get('unlockTime')}")
        print(f"Images: {info.get('imagesCount')}")
        if info.get("skippedBanner"):
            print("CreditBannerSkipped: True")
        if info.get("images"):
            print(f"SampleImage1: {info['images'][0]}")
        return 0

    info = fetch_series_info(url)
    if not info.get("success"):
        print(f"Error: {info.get('error')}")
        return 1
    chapters = info.get("chapters") or []
    premium_count = sum(1 for c in chapters if c.get("is_premium"))
    print(f"Type: series")
    print(f"Title: {info.get('title')}")
    print(f"SeriesSlug: {info.get('seriesSlug')}")
    print(f"PublicUrl: {info.get('publicUrl')}")
    print(f"TotalChapters: {info.get('totalChapters')} (loaded={len(chapters)}, premium={premium_count})")
    if chapters:
        latest = chapters[0]
        print(
            f"LatestChapter: {format_chapter_number(latest.get('number'))} "
            f"(pages={latest.get('page_count')}, premium={latest.get('is_premium')}, "
            f"url={latest.get('chapterUrl')})"
        )
    return 0


def main(argv=None):
    parser = argparse.ArgumentParser(description="Asura Scans Raw Pipeline")
    parser.add_argument("url", nargs="?", help="Asura Scans series or chapter URL")
    parser.add_argument("--info-only", action="store_true", help="Inspect series or chapter metadata only")
    parser.add_argument("--scan", action="store_true", help="Scan RawTracker for pending Asura Scans chapters")
    parser.add_argument("--run-all", action="store_true", help="Process all pending Asura Scans chapters")
    parser.add_argument("--dry-run", action="store_true", help="Download and stitch in memory without uploading")
    parser.add_argument(
        "--skip-credit-banner",
        action="store_true",
        help="Skip leading landscape credit banner image if detected",
    )
    args = parser.parse_args(argv)

    if args.scan:
        tasks = get_pending_asurascans_tasks()
        print(f"\nPending Asura Scans chapters: {len(tasks)}")
        return 0

    if args.run_all:
        tasks = get_pending_asurascans_tasks()
        max_ch = int(os.environ.get("MAX_CHAPTERS", "0"))
        if max_ch > 0 and len(tasks) > max_ch:
            tasks = tasks[:max_ch]
        cooldown = int(
            os.environ.get("ASURASCANS_COOLDOWN_SECONDS", os.environ.get("COOLDOWN_SECONDS", "300"))
        )
        failed_count = 0
        for idx, task in enumerate(tasks):
            print(f"\n[{idx + 1}/{len(tasks)}] {task.get('mangaName')} {task.get('chapterTitle')}")
            ok = process_single_asurascans_chapter(
                task,
                dry_run=args.dry_run,
                skip_credit_banner=args.skip_credit_banner,
            )
            if not ok:
                failed_count += 1
            if idx < len(tasks) - 1 and ok and not args.dry_run:
                countdown_sleep(cooldown)
        if failed_count > 0:
            print(f"\nRun completed with {failed_count}/{len(tasks)} failed chapter(s).")
            return 1
        return 0

    if not args.url:
        parser.print_help()
        return 1

    if args.info_only:
        return _print_info_only(args.url, skip_credit_banner=args.skip_credit_banner)

    parsed = parse_asura_url(args.url)
    target_url = parsed["url"]
    if parsed["type"] == "series":
        series = fetch_series_info(target_url)
        if not series.get("success"):
            print(f"Error: {series.get('error')}")
            return 1
        eligible, _ = filter_downloadable_chapters(series.get("chapters") or [], current_chap=-1.0)
        if not eligible:
            print("No free/unlocked chapters found for series")
            return 1
        target_url = eligible[-1]["chapterUrl"]
        parsed = parse_asura_url(target_url)

    info = fetch_chapter_info(target_url, skip_credit_banner=args.skip_credit_banner)
    if not info.get("success"):
        print(f"Error: {info.get('error')}")
        return 1

    c_num = info.get("chapterNumber")
    if c_num is None:
        c_num = parsed.get("chapterNumber") or 1.0
    c_num = float(c_num)

    matched_manga = None
    if not args.dry_run:
        m_res = call_gas("GET_MANGA_LIST")
        m_list = m_res.get("data", []) if m_res.get("status") == "success" else []
        slug = parsed["seriesSlug"]
        for m in m_list:
            if slug and slug in str(m.get("originalurl", "")):
                matched_manga = m
                break

    task = {
        "mangaId": str(matched_manga.get("mangaid")) if matched_manga else "0",
        "mangaName": matched_manga.get("manganame") if matched_manga else info.get("seriesName") or "AsuraScans",
        "chapterTitle": f"Chapter {format_chapter_number(c_num)}",
        "chapterNum": c_num,
        "chapterUrl": target_url,
        "connector": "asurascans",
    }

    ok = process_single_asurascans_chapter(
        task,
        dry_run=args.dry_run,
        skip_credit_banner=args.skip_credit_banner,
    )
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
