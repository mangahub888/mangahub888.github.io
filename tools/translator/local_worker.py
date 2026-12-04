#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Local Boot Translation Worker for MangaHub Auto-OCR -> Antigravity Pipeline.

Polls GAS (GET_DASHBOARD_DATA) for WorkQueue items where extractstatus == "รอแปล"
with a valid Google Drive folder_id and Google Docs doc_url, translates them
sequentially using `tools.translator.cli --provider antigravity --mode auto`,
updates GAS extractstatus -> "เสร็จแล้ว" on success, and waits 10 minutes (600s)
between chapters.
"""

from __future__ import annotations

import argparse
import json
import re
import socket
import subprocess
import sys
import time
import traceback
import urllib.request
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

DEFAULT_GAS_URL = (
    "https://script.google.com/macros/s/"
    "AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw/exec"
)
DEFAULT_PASSCODE = "10211032"
PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
DEFAULT_LOG_FILE = PROJECT_ROOT / "logs" / "local_worker.log"


class _TeeStream:
    """Mirrors writes to both the original stream and a UTF-8 log file."""

    def __init__(self, primary: Any, log_handle: Any) -> None:
        self._primary = primary
        self._log = log_handle

    def write(self, data: str) -> int:
        if self._primary is not None:
            try:
                self._primary.write(data)
            except Exception:
                pass
        try:
            self._log.write(data)
            self._log.flush()
        except Exception:
            pass
        return len(data)

    def flush(self) -> None:
        if self._primary is not None:
            try:
                self._primary.flush()
            except Exception:
                pass
        try:
            self._log.flush()
        except Exception:
            pass


def _setup_file_logging(log_path: str) -> Optional[Any]:
    if not str(log_path or "").strip():
        return None
    p = Path(log_path)
    p.parent.mkdir(parents=True, exist_ok=True)
    fh = open(p, "a", encoding="utf-8", errors="replace")
    sys.stdout = _TeeStream(sys.stdout, fh)  # type: ignore[assignment]
    sys.stderr = _TeeStream(sys.stderr, fh)  # type: ignore[assignment]
    return fh

if sys.stdout is not None:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass


def _ts() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def extract_drive_folder_id(worklink: str) -> str:
    """Extracts a Google Drive folder ID from a WorkQueue worklink string."""
    text = str(worklink or "")
    m = re.search(r"drive\.google\.com/drive/(?:u/\d+/)?folders/([A-Za-z0-9_-]{10,})", text)
    if m:
        return m.group(1)
    m = re.search(r"drive\.google\.com/open\?id=([A-Za-z0-9_-]{10,})", text)
    if m:
        return m.group(1)
    return ""


def extract_doc_url(manga: Optional[Dict[str, Any]], queue_item: Optional[Dict[str, Any]] = None) -> str:
    """Resolves Google Docs reference URL from manga settings or queue item."""
    candidates: List[str] = []
    for obj in (manga or {}, queue_item or {}):
        for key in ("translationdocurl", "docurl", "doc_url", "googledoc", "google_doc", "refdoc", "workdoc"):
            val = str(obj.get(key) or "").strip()
            if val:
                candidates.append(val)
    for c in candidates:
        if "docs.google.com/document" in c:
            return c
    return candidates[0] if candidates else ""


def post_gas(action: str, payload: Dict[str, Any], gas_url: str = DEFAULT_GAS_URL, passcode: str = DEFAULT_PASSCODE) -> Dict[str, Any]:
    body = {
        "action": action,
        "passcode": passcode,
        "payload": payload,
    }
    req = urllib.request.Request(
        gas_url,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        return json.loads(resp.read().decode("utf-8"))


def claim_translator_lease(
    worker_id: str,
    ttl_seconds: int = 900,
    gas_url: str = DEFAULT_GAS_URL,
    passcode: str = DEFAULT_PASSCODE,
) -> Tuple[bool, str, str, int]:
    """Attempts to claim or renew the single-active translator worker lease in GAS.

    Returns (acquired, holder_worker_id, expires_at_iso, expires_in_seconds).
    """
    res = post_gas(
        "CLAIM_TRANSLATOR_LEASE",
        {"workerId": str(worker_id), "ttlSeconds": int(ttl_seconds)},
        gas_url=gas_url,
        passcode=passcode,
    )
    if not isinstance(res, dict) or res.get("status") != "success":
        raise RuntimeError(f"GAS CLAIM_TRANSLATOR_LEASE failed: {res}")
    data = res.get("data") if isinstance(res.get("data"), dict) else res
    acquired = bool(data.get("acquired"))
    holder = str(data.get("workerId") or "")
    expires_at = str(data.get("expiresAt") or "")
    expires_in = int(data.get("expiresInSeconds") or 0)
    return acquired, holder, expires_at, expires_in


def release_translator_lease(
    worker_id: str,
    gas_url: str = DEFAULT_GAS_URL,
    passcode: str = DEFAULT_PASSCODE,
) -> bool:
    """Releases the single-active translator worker lease in GAS if held by worker_id."""
    res = post_gas(
        "RELEASE_TRANSLATOR_LEASE",
        {"workerId": str(worker_id)},
        gas_url=gas_url,
        passcode=passcode,
    )
    if not isinstance(res, dict) or res.get("status") != "success":
        return False
    data = res.get("data") if isinstance(res.get("data"), dict) else res
    return bool(data.get("released"))


def fetch_pending_translate_items(
    gas_url: str = DEFAULT_GAS_URL,
    passcode: str = DEFAULT_PASSCODE,
    target_status: str = "รอแปล",
    legacy_pending: bool = False,
) -> List[Dict[str, Any]]:
    """Polls GAS GET_DASHBOARD_DATA and returns queue items ready for local translation."""
    res = post_gas("GET_DASHBOARD_DATA", {}, gas_url=gas_url, passcode=passcode)
    data = res.get("data", res) if isinstance(res, dict) else {}
    queue_list = data.get("queue") or data.get("queueList") or data.get("workQueue") or []
    manga_list = data.get("manga") or data.get("mangaList") or []

    manga_by_id = {
        str(m.get("mangaid") or m.get("id") or "").strip(): m
        for m in manga_list
        if isinstance(m, dict)
    }

    ready: List[Dict[str, Any]] = []
    for item in queue_list:
        if not isinstance(item, dict):
            continue
        ocr_st = str(item.get("ocrstatus") or "").strip()
        extract_st = str(item.get("extractstatus") or "").strip()
        if legacy_pending:
            tr_st = str(item.get("translatestatus") or "").strip()
            if not (tr_st == "รอเริ่ม" and (ocr_st == "เสร็จแล้ว" or extract_st == "เสร็จแล้ว")):
                continue
        elif ocr_st != target_status:
            continue

        folder_id = extract_drive_folder_id(str(item.get("worklink") or ""))
        manga_id = str(item.get("mangaid") or "").strip()
        manga = manga_by_id.get(manga_id)
        tr_name = str(item.get("translatorname") or (manga.get("lockedtranslator") if manga else "") or "").lower()
        if "pratchaya" in tr_name:
            continue
        doc_url = extract_doc_url(manga, item)

        if not folder_id:
            continue

        chapter_raw = str(item.get("chapter") or "").strip()
        chapter_clean = re.sub(r"[^\d.]", "", chapter_raw) or chapter_raw
        ready.append({
            "queue_id": str(item.get("queueid") or item.get("id") or "").strip(),
            "manga_id": manga_id,
            "manga_name": (manga.get("manganame") if manga else "") or str(item.get("manganame") or ""),
            "chapter": chapter_clean,
            "folder_id": folder_id,
            "doc_url": doc_url,
            "session_slug": f"manga-{manga_id or folder_id}",
        })
    return ready


def update_extract_status(
    queue_id: str,
    status: str,
    gas_url: str = DEFAULT_GAS_URL,
    passcode: str = DEFAULT_PASSCODE,
    step: str = "ocr",
    retries: int = 3,
    retry_delay: float = 5.0,
) -> bool:
    if not queue_id:
        return False
    attempts = max(1, int(retries))
    for attempt in range(1, attempts + 1):
        try:
            res = post_gas(
                "UPDATE_QUEUE_STEP",
                {"queueId": str(queue_id), "step": step, "status": status},
                gas_url=gas_url,
                passcode=passcode,
            )
            if isinstance(res, dict) and res.get("status") == "success":
                return True
            print(f"[{_ts()}] ⚠️ GAS UPDATE_QUEUE_STEP attempt {attempt}/{attempts} non-success for Queue {queue_id}: {res}")
        except Exception as exc:
            print(f"[{_ts()}] ⚠️ GAS UPDATE_QUEUE_STEP attempt {attempt}/{attempts} error for Queue {queue_id}: {exc}")
        if attempt < attempts:
            time.sleep(retry_delay * attempt)
    return False


def build_translate_command(
    item: Dict[str, Any],
    provider: str = "antigravity",
    output_dir: str = "./translated_output",
) -> List[str]:
    return [
        sys.executable,
        "-u",
        "-m",
        "tools.translator.cli",
        "--provider",
        provider,
        "--mode",
        "auto",
        "--session-slug",
        item["session_slug"],
        "--doc-url",
        item["doc_url"],
        "--folder-id",
        item["folder_id"],
        "--chapter-num",
        str(item["chapter"]),
        "--output-dir",
        output_dir,
    ]


def is_translated_output_filename(filename: str) -> bool:
    """Returns True if filename matches our translated output pattern, e.g. '<ch> (ชั่วคราว ห้ามใช้ลงคำ).txt'."""
    name = str(filename or "").strip()
    if not name.lower().endswith(".txt"):
        return False
    return ("ชั่วคราว" in name) and ("ห้าม" in name)


def find_existing_translated_file(folder_id: str) -> str:
    """Checks the source Google Drive folder for an already-translated .txt file. Returns filename or ''."""
    if not folder_id:
        return ""
    try:
        from tools.translator.gdocs_client import GoogleWorkspaceClient
        gws = GoogleWorkspaceClient()
        query = f"'{folder_id}' in parents and trashed = false"
        res = gws.drive.files().list(q=query, pageSize=200, fields="files(id, name)").execute()
        for f in res.get("files", []):
            fname = str(f.get("name") or "")
            if is_translated_output_filename(fname):
                return fname
    except Exception:
        return ""
    return ""


def process_one_item(
    item: Dict[str, Any],
    *,
    provider: str = "antigravity",
    output_dir: str = "./translated_output",
    gas_url: str = DEFAULT_GAS_URL,
    passcode: str = DEFAULT_PASSCODE,
    lock_status: str = "",
) -> Tuple[bool, int, bool]:
    """Translates a single queue item via tools.translator.cli and updates GAS on success.

    Returns (ok, returncode, skipped).
    """
    qid = item["queue_id"]
    label = f"{item['manga_name'] or item['session_slug']} Ch.{item['chapter']} (Queue {qid})"

    existing_file = find_existing_translated_file(item["folder_id"])
    if existing_file:
        print(f"[{_ts()}] ⏭️ Skipping {label} — already translated file found in Drive: '{existing_file}'")
        if not item.get("_skip_gas_update"):
            update_extract_status(qid, "เสร็จแล้ว", gas_url=gas_url, passcode=passcode)
        return True, 0, True

    if not str(item.get("doc_url") or "").strip():
        print(f"[{_ts()}] ❌ Missing doc_url for {label} — please add Google Docs URL in Manga settings!")
        return False, 2, False

    print(f"[{_ts()}] 🚀 Starting translation: {label}")

    if lock_status:
        try:
            update_extract_status(qid, lock_status, gas_url=gas_url, passcode=passcode)
            print(f"[{_ts()}] 🔒 Locked Queue {qid} -> extractstatus='{lock_status}'")
        except Exception as exc:
            print(f"[{_ts()}] ⚠️ Lock warning for Queue {qid}: {exc}")

    cmd = build_translate_command(item, provider=provider, output_dir=output_dir)
    proc = subprocess.run(cmd, cwd=str(PROJECT_ROOT))
    if proc.returncode == 0:
        ok = update_extract_status(qid, "เสร็จแล้ว", gas_url=gas_url, passcode=passcode)
        if ok:
            print(f"[{_ts()}] ✅ Completed & updated GAS extractstatus='เสร็จแล้ว' for {label}")
        else:
            print(f"[{_ts()}] ⚠️ Translation succeeded but GAS status update returned non-success for {label}")
        return True, 0, False

    print(f"[{_ts()}] ❌ Translation failed (exit={proc.returncode}) for {label}")
    if lock_status:
        try:
            update_extract_status(qid, "รอแปล", gas_url=gas_url, passcode=passcode)
            print(f"[{_ts()}] 🔓 Reverted Queue {qid} -> extractstatus='รอแปล'")
        except Exception as exc:
            print(f"[{_ts()}] ⚠️ Revert warning for Queue {qid}: {exc}")
    return False, proc.returncode, False


def main() -> None:
    parser = argparse.ArgumentParser(description="MangaHub Local Boot Translation Worker")
    parser.add_argument("--gas-url", default=DEFAULT_GAS_URL, help="GAS Web App exec URL")
    parser.add_argument("--gas-passcode", default=DEFAULT_PASSCODE, help="GAS Passcode")
    parser.add_argument("--provider", default="antigravity", help="Translator provider (default: antigravity)")
    parser.add_argument("--log-file", default=str(DEFAULT_LOG_FILE), help="Path to worker log file (empty to disable)")
    parser.add_argument("--status", default="รอแปล", help="Target extractstatus to poll (default: รอแปล)")
    parser.add_argument("--lock-status", default="", help="Optional intermediate lock status for multi-machine setups (e.g. กำลังทำ)")
    parser.add_argument("--delay-seconds", type=int, default=600, help="Delay in seconds between chapters (default: 600)")
    parser.add_argument("--poll-interval", type=int, default=120, help="Poll interval in seconds when idle (default: 120)")
    parser.add_argument("--output-dir", default="./translated_output", help="Local output directory")
    parser.add_argument("--once", action="store_true", help="Process at most one chapter and exit")
    parser.add_argument("--dry-run", action="store_true", help="List pending items without translating")
    parser.add_argument("--legacy-pending", action="store_true", help="Pick up pre-0017 items where ocr/extract=='เสร็จแล้ว' and translatestatus=='รอเริ่ม'")
    parser.add_argument("--worker-id", default=socket.gethostname(), help="Unique worker ID for single-active lease election (default: hostname)")
    parser.add_argument("--lease-ttl", type=int, default=0, help="Lease TTL in seconds (default: max(900, delay_seconds + 300))")
    parser.add_argument("--no-lease", action="store_true", help="Disable single-active translator worker lease election")
    args = parser.parse_args()
    _setup_file_logging(args.log_file)

    worker_id = str(args.worker_id or socket.gethostname()).strip() or "local-worker"
    lease_ttl = args.lease_ttl if args.lease_ttl > 0 else max(900, args.delay_seconds + 300)
    use_lease = (not args.no_lease) and (not args.dry_run)

    mode_label = "legacy-pending (ocr/extract=เสร็จแล้ว & translate=รอเริ่ม)" if args.legacy_pending else f"target='{args.status}'"
    lease_label = f"lease=ON(id={worker_id}, ttl={lease_ttl}s)" if use_lease else "lease=OFF"
    print(
        f"[{_ts()}] 🤖 Local Translation Worker online "
        f"(provider={args.provider}, {mode_label}, delay={args.delay_seconds}s, poll={args.poll_interval}s, {lease_label})"
    )

    processed_ids: set[str] = set()
    lease_held = False

    try:
        while True:
            if use_lease:
                try:
                    acquired, holder, expires_at, expires_in = claim_translator_lease(
                        worker_id=worker_id,
                        ttl_seconds=lease_ttl,
                        gas_url=args.gas_url,
                        passcode=args.gas_passcode,
                    )
                except Exception as exc:
                    print(f"[{_ts()}] ⚠️ Failed to claim translator lease: {exc}")
                    if args.once:
                        sys.exit(1)
                    time.sleep(max(10, args.poll_interval))
                    continue

                if not acquired:
                    lease_held = False
                    print(
                        f"[{_ts()}] ⏸️ Standby: another runner '{holder}' is currently active "
                        f"until {expires_at} (~{expires_in}s left). Sleeping {args.poll_interval}s..."
                    )
                    if args.once:
                        return
                    time.sleep(max(10, args.poll_interval))
                    continue

                if not lease_held:
                    print(
                        f"[{_ts()}] 👑 Acquired active translator lease "
                        f"(worker_id='{worker_id}', ttl={lease_ttl}s, expires_at={expires_at})"
                    )
                lease_held = True

            try:
                items = fetch_pending_translate_items(
                    gas_url=args.gas_url,
                    passcode=args.gas_passcode,
                    target_status=args.status,
                    legacy_pending=args.legacy_pending,
                )
                if processed_ids:
                    items = [it for it in items if it["queue_id"] not in processed_ids]
            except Exception as exc:
                print(f"[{_ts()}] ⚠️ Failed to poll GAS: {exc}")
                if args.once or args.dry_run:
                    sys.exit(1)
                time.sleep(max(10, args.poll_interval))
                continue

            if args.dry_run:
                print(f"[{_ts()}] 📋 Found {len(items)} item(s) with extractstatus='{args.status}':")
                for it in items:
                    print(f"  - Queue {it['queue_id']}: {it['manga_name']} Ch.{it['chapter']} (folder={it['folder_id']}, slug={it['session_slug']})")
                return

            if not items:
                if args.once:
                    print(f"[{_ts()}] ℹ️ No items with extractstatus='{args.status}'. Exiting (--once).")
                    return
                print(f"[{_ts()}] 💤 No '{args.status}' items found. Sleeping {args.poll_interval}s...")
                time.sleep(max(10, args.poll_interval))
                continue

            if use_lease:
                try:
                    acquired, holder, expires_at, expires_in = claim_translator_lease(
                        worker_id=worker_id,
                        ttl_seconds=lease_ttl,
                        gas_url=args.gas_url,
                        passcode=args.gas_passcode,
                    )
                    if not acquired:
                        lease_held = False
                        print(
                            f"[{_ts()}] ⏸️ Standby: lost lease before starting chapter; "
                            f"runner '{holder}' is active until {expires_at} (~{expires_in}s left)."
                        )
                        if args.once:
                            return
                        time.sleep(max(10, args.poll_interval))
                        continue
                except Exception as exc:
                    print(f"[{_ts()}] ⚠️ Lease renewal warning before chapter: {exc}")

            first = items[0]
            processed_ids.add(first["queue_id"])
            try:
                _, _, skipped = process_one_item(
                    first,
                    provider=args.provider,
                    output_dir=args.output_dir,
                    gas_url=args.gas_url,
                    passcode=args.gas_passcode,
                    lock_status=args.lock_status,
                )
            except Exception as exc:
                processed_ids.discard(first["queue_id"])
                print(f"[{_ts()}] ❌ Unhandled error while processing Queue {first['queue_id']}: {exc}")
                print(traceback.format_exc())
                if args.once:
                    sys.exit(1)
                time.sleep(max(10, args.poll_interval))
                continue

            if args.once:
                return

            if use_lease:
                try:
                    claim_translator_lease(
                        worker_id=worker_id,
                        ttl_seconds=lease_ttl,
                        gas_url=args.gas_url,
                        passcode=args.gas_passcode,
                    )
                except Exception as exc:
                    print(f"[{_ts()}] ⚠️ Lease renewal warning after chapter: {exc}")

            if skipped:
                continue

            if args.delay_seconds > 0:
                print(f"[{_ts()}] ⏳ Waiting {args.delay_seconds}s ({args.delay_seconds / 60:.1f} mins) before next chapter...")
                time.sleep(args.delay_seconds)
    except KeyboardInterrupt:
        print(f"[{_ts()}] 🛑 Local Translation Worker interrupted. Shutting down...")
    finally:
        if use_lease and lease_held:
            try:
                released = release_translator_lease(
                    worker_id=worker_id,
                    gas_url=args.gas_url,
                    passcode=args.gas_passcode,
                )
                print(f"[{_ts()}] 🔓 Released translator lease (worker_id='{worker_id}', released={released})")
            except Exception as exc:
                print(f"[{_ts()}] ⚠️ Failed to release translator lease on exit: {exc}")


if __name__ == "__main__":
    main()
