#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Local Boot Translation Worker for MangaHub Auto-OCR -> Antigravity Pipeline.

Polls GAS (GET_DATA_VERSION fast probe + GET_DASHBOARD_DATA) for:
1. Priority Glossary jobs: WorkQueue items where glossarystatus == "รออัปเดต"
   with a valid Google Docs doc_url (no translate cooldown after completion).
2. Translation jobs: WorkQueue items where ocrstatus == "รอแปล" with a valid
   Google Drive folder_id and Google Docs doc_url (adaptive non-blocking cooldown).
"""

from __future__ import annotations

import argparse
import json
import logging
import re
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from tools.translator.rules import normalize_style_mode_setting

DEFAULT_GAS_URL = (
    "https://script.google.com/macros/s/"
    "AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw/exec"
)
DEFAULT_PASSCODE = "10211032"
PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
LOG_DIR = PROJECT_ROOT / "logs"
LOG_FILE = LOG_DIR / "local_worker.log"
GLOSSARY_PENDING_STATUS = "รออัปเดต"
GLOSSARY_RUNNING_STATUS = "กำลังอัปเดต"
GLOSSARY_DONE_STATUS = "เสร็จแล้ว"
DEFAULT_FULL_POLL_SAFETY_SECONDS = 300.0
DEFAULT_RETRY_COOLDOWNS: Tuple[int, ...] = (300, 900, 1800)

logger = logging.getLogger("tools.translator.local_worker")

if sys.stdout is not None:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass


def _ts() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def setup_logging(log_file: Path = LOG_FILE) -> logging.Logger:
    """Configure rotating file logging (5MB x 3 backups) alongside stdout console logging."""
    log_file.parent.mkdir(parents=True, exist_ok=True)
    target_path = str(log_file.resolve())

    has_file = any(
        isinstance(h, RotatingFileHandler) and getattr(h, "baseFilename", "") == target_path
        for h in logger.handlers
    )
    has_stream = any(
        isinstance(h, logging.StreamHandler) and not isinstance(h, RotatingFileHandler)
        for h in logger.handlers
    )

    formatter = logging.Formatter("%(message)s")
    if not has_file:
        fh = RotatingFileHandler(
            target_path,
            maxBytes=5 * 1024 * 1024,
            backupCount=3,
            encoding="utf-8",
        )
        fh.setFormatter(formatter)
        logger.addHandler(fh)
    if not has_stream and sys.stdout is not None:
        sh = logging.StreamHandler(sys.stdout)
        sh.setFormatter(formatter)
        logger.addHandler(sh)

    logger.setLevel(logging.INFO)
    logger.propagate = False
    return logger


def _log(msg: str, level: int = logging.INFO) -> None:
    formatted = f"[{_ts()}] {msg}"
    if logger.handlers:
        logger.log(level, formatted)
    else:
        print(formatted)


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


def post_gas(
    action: str,
    payload: Dict[str, Any],
    gas_url: str = DEFAULT_GAS_URL,
    passcode: str = DEFAULT_PASSCODE,
    max_retries: int = 3,
    backoff_base: float = 1.0,
    sleep_fn: Optional[Callable[[float], None]] = None,
) -> Dict[str, Any]:
    body = {
        "action": action,
        "passcode": passcode,
        "payload": payload,
    }
    data_bytes = json.dumps(body).encode("utf-8")
    sleeper = sleep_fn if sleep_fn is not None else time.sleep
    for attempt in range(max_retries + 1):
        req = urllib.request.Request(
            gas_url,
            data=data_bytes,
            headers={"Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=45) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if not (exc.code == 429 or 500 <= exc.code < 600) or attempt >= max_retries:
                raise
            delay = backoff_base * (2 ** attempt)
            _log(
                f"⚠️ post_gas({action}) transient HTTP {exc.code} "
                f"(attempt {attempt + 1}/{max_retries + 1}); retrying in {delay:.1f}s...",
                level=logging.WARNING,
            )
            sleeper(delay)
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as exc:
            if attempt >= max_retries:
                raise
            delay = backoff_base * (2 ** attempt)
            _log(
                f"⚠️ post_gas({action}) transient error ({exc}) "
                f"(attempt {attempt + 1}/{max_retries + 1}); retrying in {delay:.1f}s...",
                level=logging.WARNING,
            )
            sleeper(delay)
    raise RuntimeError(f"post_gas({action}) exhausted retries")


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


def fetch_data_version(
    gas_url: str = DEFAULT_GAS_URL,
    passcode: str = DEFAULT_PASSCODE,
) -> Optional[str]:
    """Calls GAS GET_DATA_VERSION (zero-sheet-read probe) and returns version string or None on failure."""
    try:
        res = post_gas("GET_DATA_VERSION", {}, gas_url=gas_url, passcode=passcode)
        if not isinstance(res, dict) or res.get("status") != "success":
            return None
        version = res.get("version")
        if version is None and isinstance(res.get("data"), dict):
            version = res["data"].get("version")
        if version is None:
            return None
        version_str = str(version).strip()
        return version_str if version_str else None
    except Exception as exc:
        _log(f"⚠️ GET_DATA_VERSION probe failed: {exc}", level=logging.WARNING)
        return None


class RetryTracker:
    """Tracks per-(job_type, queue_id) failures with cooldown backoff and session cap."""

    def __init__(
        self,
        cooldowns: Tuple[int, ...] = DEFAULT_RETRY_COOLDOWNS,
        max_retries: int = 3,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.cooldowns = cooldowns
        self.max_retries = max_retries
        self.clock = clock
        self._state: Dict[Tuple[str, str], Dict[str, Any]] = {}

    def record_failure(self, job_type: str, queue_id: str) -> Tuple[int, Optional[float]]:
        """Records a failure. Returns (failure_count, cooldown_seconds or None if exhausted)."""
        key = (job_type, str(queue_id))
        prev = self._state.get(key)
        failures = (prev["failures"] if prev else 0) + 1
        if failures > self.max_retries:
            self._state[key] = {"failures": failures, "next_retry_at": None, "exhausted": True}
            return failures, None
        cooldown_idx = min(failures - 1, len(self.cooldowns) - 1)
        cooldown = float(self.cooldowns[cooldown_idx])
        self._state[key] = {
            "failures": failures,
            "next_retry_at": self.clock() + cooldown,
            "exhausted": False,
        }
        return failures, cooldown

    def record_success(self, job_type: str, queue_id: str) -> None:
        self._state.pop((job_type, str(queue_id)), None)

    def can_attempt(self, job_type: str, queue_id: str) -> bool:
        entry = self._state.get((job_type, str(queue_id)))
        if entry is None:
            return True
        if entry.get("exhausted"):
            return False
        next_at = entry.get("next_retry_at")
        return next_at is None or self.clock() >= next_at

    def next_available_in(self, job_type: str, queue_id: str) -> Optional[float]:
        entry = self._state.get((job_type, str(queue_id)))
        if entry is None:
            return 0.0
        if entry.get("exhausted"):
            return None
        next_at = entry.get("next_retry_at")
        if next_at is None:
            return 0.0
        return max(0.0, next_at - self.clock())

    def filter_ready(self, job_type: str, items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        return [it for it in items if self.can_attempt(job_type, str(it.get("queue_id") or ""))]


class LeaseHeartbeat:
    """Background daemon thread that renews CLAIM_TRANSLATOR_LEASE periodically."""

    def __init__(
        self,
        worker_id: str,
        lease_ttl: int,
        gas_url: str = DEFAULT_GAS_URL,
        passcode: str = DEFAULT_PASSCODE,
        interval_seconds: Optional[float] = None,
        claim_fn: Callable[..., Tuple[bool, str, str, int]] = claim_translator_lease,
    ) -> None:
        self.worker_id = worker_id
        self.lease_ttl = lease_ttl
        self.gas_url = gas_url
        self.passcode = passcode
        self.interval_seconds = (
            float(interval_seconds)
            if interval_seconds is not None
            else float(max(30, lease_ttl // 3))
        )
        self.claim_fn = claim_fn
        self.lease_lost = threading.Event()
        self._stop = threading.Event()
        self._thread: Optional[threading.Thread] = None

    @property
    def is_lease_lost(self) -> bool:
        return self.lease_lost.is_set()

    def is_running(self) -> bool:
        return self._thread is not None and self._thread.is_alive()

    def start(self) -> None:
        if self.is_running():
            return
        self._stop.clear()
        self.lease_lost.clear()
        self._thread = threading.Thread(
            target=self._run,
            name="translator-lease-heartbeat",
            daemon=True,
        )
        self._thread.start()

    def stop(self, timeout: float = 5.0) -> None:
        self._stop.set()
        if self._thread is not None:
            self._thread.join(timeout=timeout)
            self._thread = None

    def _run(self) -> None:
        while not self._stop.wait(self.interval_seconds):
            try:
                acquired, holder, expires_at, expires_in = self.claim_fn(
                    worker_id=self.worker_id,
                    ttl_seconds=self.lease_ttl,
                    gas_url=self.gas_url,
                    passcode=self.passcode,
                )
                if not acquired:
                    self.lease_lost.set()
                    _log(
                        f"⚠️ Lease heartbeat lost lease: runner '{holder}' active until "
                        f"{expires_at} (~{expires_in}s left)",
                        level=logging.WARNING,
                    )
                    return
            except Exception as exc:
                _log(f"⚠️ Lease heartbeat renewal warning: {exc}", level=logging.WARNING)


def _is_done_status(val: Any) -> bool:
    """Returns True if a workflow status indicates completion ('เสร็จแล้ว' or 'done', case-insensitive)."""
    s = str(val or "").strip().lower()
    return s in ("เสร็จแล้ว", "done")


def compute_adaptive_delay_seconds(
    remaining_translate: int,
    base_delay_seconds: int = 30,
    adaptive: bool = True,
) -> int:
    """Computes post-chapter cooldown seconds based on remaining translate queue depth."""
    base = int(base_delay_seconds)
    if base <= 0:
        return 0
    if not adaptive:
        return base
    if remaining_translate >= 5:
        return min(base, 60)
    if remaining_translate >= 2:
        return min(base, 180)
    return base


def fetch_pending_jobs(
    gas_url: str = DEFAULT_GAS_URL,
    passcode: str = DEFAULT_PASSCODE,
    target_status: str = "รอแปล",
    legacy_pending: bool = False,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Single GET_DASHBOARD_DATA call returning (pending_glossary_items, pending_translate_items)."""
    res = post_gas("GET_DASHBOARD_DATA", {}, gas_url=gas_url, passcode=passcode)
    data = res.get("data", res) if isinstance(res, dict) else {}
    queue_list = data.get("queue") or data.get("queueList") or data.get("workQueue") or []
    manga_list = data.get("manga") or data.get("mangaList") or []

    manga_by_id = {
        str(m.get("mangaid") or m.get("id") or "").strip(): m
        for m in manga_list
        if isinstance(m, dict)
    }

    glossary_ready: List[Dict[str, Any]] = []
    translate_ready: List[Dict[str, Any]] = []

    for item in queue_list:
        if not isinstance(item, dict):
            continue

        folder_id = extract_drive_folder_id(str(item.get("worklink") or ""))
        manga_id = str(item.get("mangaid") or "").strip()
        manga = manga_by_id.get(manga_id)
        doc_url = extract_doc_url(manga, item)
        manga_name = (manga.get("manganame") if manga else "") or str(item.get("manganame") or "")
        translation_mode = normalize_style_mode_setting(
            (manga.get("translationmode") or manga.get("TranslationMode")) if manga else ""
        )
        chapter_raw = str(item.get("chapter") or "").strip()
        chapter_clean = re.sub(r"[^\d.]", "", chapter_raw) or chapter_raw
        queue_id = str(item.get("queueid") or item.get("id") or "").strip()
        session_slug = f"manga-{manga_id or folder_id}" if (manga_id or folder_id) else ""

        glossary_st = str(item.get("glossarystatus") or "").strip()
        if glossary_st == GLOSSARY_PENDING_STATUS and doc_url:
            glossary_ready.append({
                "queue_id": queue_id,
                "manga_id": manga_id,
                "manga_name": manga_name,
                "chapter": chapter_clean,
                "folder_id": folder_id,
                "doc_url": doc_url,
                "session_slug": session_slug,
            })

        already_translated_or_done = any(
            _is_done_status(item.get(k))
            for k in ("translatestatus", "typesetstatus", "publishstatus", "poststatus")
        )
        ocr_st = str(item.get("ocrstatus") or "").strip()
        extract_st = str(item.get("extractstatus") or "").strip()
        if legacy_pending:
            tr_st = str(item.get("translatestatus") or "").strip()
            matches_translate = tr_st == "รอเริ่ม" and (ocr_st == "เสร็จแล้ว" or extract_st == "เสร็จแล้ว")
        else:
            matches_translate = ocr_st == target_status

        if matches_translate and not already_translated_or_done and folder_id:
            translate_ready.append({
                "queue_id": queue_id,
                "manga_id": manga_id,
                "manga_name": manga_name,
                "chapter": chapter_clean,
                "folder_id": folder_id,
                "doc_url": doc_url,
                "session_slug": session_slug,
                "translation_mode": translation_mode,
            })

    return glossary_ready, translate_ready


def fetch_pending_glossary_items(
    gas_url: str = DEFAULT_GAS_URL,
    passcode: str = DEFAULT_PASSCODE,
) -> List[Dict[str, Any]]:
    """Polls GAS GET_DASHBOARD_DATA and returns queue items waiting for glossary update."""
    glossary_items, _ = fetch_pending_jobs(gas_url=gas_url, passcode=passcode)
    return glossary_items


def fetch_pending_translate_items(
    gas_url: str = DEFAULT_GAS_URL,
    passcode: str = DEFAULT_PASSCODE,
    target_status: str = "รอแปล",
    legacy_pending: bool = False,
) -> List[Dict[str, Any]]:
    """Polls GAS GET_DASHBOARD_DATA and returns queue items ready for local translation."""
    _, translate_items = fetch_pending_jobs(
        gas_url=gas_url,
        passcode=passcode,
        target_status=target_status,
        legacy_pending=legacy_pending,
    )
    return translate_items


def update_extract_status(
    queue_id: str,
    status: str,
    gas_url: str = DEFAULT_GAS_URL,
    passcode: str = DEFAULT_PASSCODE,
    step: str = "ocr",
) -> bool:
    if not queue_id:
        return False
    res = post_gas(
        "UPDATE_QUEUE_STEP",
        {"queueId": str(queue_id), "step": step, "status": status},
        gas_url=gas_url,
        passcode=passcode,
    )
    return bool(isinstance(res, dict) and res.get("status") == "success")


def build_translate_command(
    item: Dict[str, Any],
    provider: str = "antigravity",
    output_dir: str = "./translated_output",
) -> List[str]:
    mode = normalize_style_mode_setting(item.get("translation_mode"))
    return [
        sys.executable,
        "-u",
        "-m",
        "tools.translator.cli",
        "--provider",
        provider,
        "--mode",
        mode,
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


def build_glossary_command(
    item: Dict[str, Any],
    provider: str = "antigravity",
) -> List[str]:
    cmd = [
        sys.executable,
        "-u",
        "-m",
        "tools.translator.cli",
        "--provider",
        provider,
        "--glossary-only",
        "--doc-url",
        item["doc_url"],
    ]
    chapter = str(item.get("chapter") or "").strip()
    if chapter:
        cmd.extend(["--chapter-num", chapter])
    session_slug = str(item.get("session_slug") or "").strip()
    if session_slug:
        cmd.extend(["--session-slug", session_slug])
    return cmd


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


def process_one_glossary_item(
    item: Dict[str, Any],
    *,
    provider: str = "antigravity",
    gas_url: str = DEFAULT_GAS_URL,
    passcode: str = DEFAULT_PASSCODE,
) -> Tuple[bool, int]:
    """Runs glossary-only update for a single queue item and updates GAS glossarystatus."""
    qid = item["queue_id"]
    label = f"{item.get('manga_name') or item.get('session_slug') or qid} Ch.{item.get('chapter', '')} (Queue {qid})"

    if not str(item.get("doc_url") or "").strip():
        _log(f"❌ Missing doc_url for glossary job {label}", level=logging.ERROR)
        return False, 2

    _log(f"📚 Starting glossary update: {label}")
    try:
        update_extract_status(qid, GLOSSARY_RUNNING_STATUS, gas_url=gas_url, passcode=passcode, step="glossary")
    except Exception as exc:
        _log(f"⚠️ Glossary lock warning for Queue {qid}: {exc}", level=logging.WARNING)

    cmd = build_glossary_command(item, provider=provider)
    try:
        proc = subprocess.run(cmd, cwd=str(PROJECT_ROOT))
        rc = proc.returncode
    except Exception as exc:
        _log(f"❌ Glossary subprocess error for {label}: {exc}", level=logging.ERROR)
        rc = 1

    if rc == 0:
        try:
            ok = update_extract_status(qid, GLOSSARY_DONE_STATUS, gas_url=gas_url, passcode=passcode, step="glossary")
        except Exception as exc:
            _log(f"⚠️ Glossary succeeded but GAS status update failed for {label}: {exc}", level=logging.WARNING)
            return False, 0
        if ok:
            _log(f"✅ Glossary updated & GAS glossarystatus='{GLOSSARY_DONE_STATUS}' for {label}")
        else:
            _log(f"⚠️ Glossary succeeded but GAS status update returned non-success for {label}", level=logging.WARNING)
        return True, 0

    _log(f"❌ Glossary update failed (exit={rc}) for {label}", level=logging.ERROR)
    try:
        update_extract_status(qid, GLOSSARY_PENDING_STATUS, gas_url=gas_url, passcode=passcode, step="glossary")
        _log(f"🔓 Reverted Queue {qid} -> glossarystatus='{GLOSSARY_PENDING_STATUS}'")
    except Exception as exc:
        _log(f"⚠️ Glossary revert warning for Queue {qid}: {exc}", level=logging.WARNING)
    return False, rc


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
        _log(f"⏭️ Skipping {label} — already translated file found in Drive: '{existing_file}'")
        if not item.get("_skip_gas_update"):
            try:
                update_extract_status(qid, "เสร็จแล้ว", gas_url=gas_url, passcode=passcode)
            except Exception as exc:
                _log(f"⚠️ Skip status update failed for {label}: {exc}", level=logging.WARNING)
                return False, 0, True
        return True, 0, True

    if not str(item.get("doc_url") or "").strip():
        _log(f"❌ Missing doc_url for {label} — please add Google Docs URL in Manga settings!", level=logging.ERROR)
        return False, 2, False

    _log(f"🚀 Starting translation: {label}")

    if lock_status:
        try:
            update_extract_status(qid, lock_status, gas_url=gas_url, passcode=passcode)
            _log(f"🔒 Locked Queue {qid} -> extractstatus='{lock_status}'")
        except Exception as exc:
            _log(f"⚠️ Lock warning for Queue {qid}: {exc}", level=logging.WARNING)

    cmd = build_translate_command(item, provider=provider, output_dir=output_dir)
    proc = subprocess.run(cmd, cwd=str(PROJECT_ROOT))
    if proc.returncode == 0:
        try:
            ok = update_extract_status(qid, "เสร็จแล้ว", gas_url=gas_url, passcode=passcode)
        except Exception as exc:
            _log(f"⚠️ Translation succeeded but GAS status update failed for {label}: {exc}", level=logging.WARNING)
            return False, 0, False
        if ok:
            _log(f"✅ Completed & updated GAS extractstatus='เสร็จแล้ว' for {label}")
        else:
            _log(f"⚠️ Translation succeeded but GAS status update returned non-success for {label}", level=logging.WARNING)
        return True, 0, False

    _log(f"❌ Translation failed (exit={proc.returncode}) for {label}", level=logging.ERROR)
    if lock_status:
        try:
            update_extract_status(qid, "รอแปล", gas_url=gas_url, passcode=passcode)
            _log(f"🔓 Reverted Queue {qid} -> extractstatus='รอแปล'")
        except Exception as exc:
            _log(f"⚠️ Revert warning for Queue {qid}: {exc}", level=logging.WARNING)
    return False, proc.returncode, False


def main() -> None:
    parser = argparse.ArgumentParser(description="MangaHub Local Boot Translation Worker")
    parser.add_argument("--gas-url", default=DEFAULT_GAS_URL, help="GAS Web App exec URL")
    parser.add_argument("--gas-passcode", default=DEFAULT_PASSCODE, help="GAS Passcode")
    parser.add_argument("--provider", default="antigravity", help="Translator provider (default: antigravity)")
    parser.add_argument("--status", default="รอแปล", help="Target extractstatus to poll (default: รอแปล)")
    parser.add_argument("--lock-status", default="", help="Optional intermediate lock status for multi-machine setups (e.g. กำลังทำ)")
    parser.add_argument("--delay-seconds", type=int, default=30, help="Base delay in seconds between chapters (default: 30)")
    parser.add_argument("--no-adaptive-delay", action="store_true", help="Disable queue-depth adaptive delay (always wait full --delay-seconds)")
    parser.add_argument("--poll-interval", type=int, default=30, help="Poll interval in seconds when idle (default: 30)")
    parser.add_argument("--output-dir", default="./translated_output", help="Local output directory")
    parser.add_argument("--once", action="store_true", help="Process at most one job and exit")
    parser.add_argument("--dry-run", action="store_true", help="List pending glossary and translate items without running")
    parser.add_argument("--legacy-pending", action="store_true", help="Pick up pre-0017 items where ocr/extract=='เสร็จแล้ว' and translatestatus=='รอเริ่ม'")
    parser.add_argument("--worker-id", default=socket.gethostname(), help="Unique worker ID for single-active lease election (default: hostname)")
    parser.add_argument("--lease-ttl", type=int, default=0, help="Lease TTL in seconds (default: max(900, delay_seconds + 300))")
    parser.add_argument("--no-lease", action="store_true", help="Disable single-active translator worker lease election")
    args = parser.parse_args()

    setup_logging()

    worker_id = str(args.worker_id or socket.gethostname()).strip() or "local-worker"
    lease_ttl = args.lease_ttl if args.lease_ttl > 0 else max(900, args.delay_seconds + 300)
    use_lease = (not args.no_lease) and (not args.dry_run)

    adaptive_delay = not args.no_adaptive_delay
    adaptive_label = "adaptive=ON" if adaptive_delay else "adaptive=OFF"
    mode_label = "legacy-pending (ocr/extract=เสร็จแล้ว & translate=รอเริ่ม)" if args.legacy_pending else f"target='{args.status}'"
    lease_label = f"lease=ON(id={worker_id}, ttl={lease_ttl}s)" if use_lease else "lease=OFF"
    _log(
        f"🤖 Local Translation Worker online "
        f"(provider={args.provider}, {mode_label}, delay={args.delay_seconds}s, {adaptive_label}, poll={args.poll_interval}s, {lease_label})"
    )

    retry_tracker = RetryTracker()
    lease_held = False
    heartbeat: Optional[LeaseHeartbeat] = None
    last_data_version: Optional[str] = None
    last_full_poll_ts: float = 0.0
    force_full_poll = True
    sleep_secs = max(5, args.poll_interval)
    last_translate_done_at: Optional[float] = None
    cooldown_deadline: float = 0.0
    last_cooldown_log_at: float = 0.0

    try:
        while True:
            if use_lease:
                if heartbeat is not None and heartbeat.is_lease_lost:
                    heartbeat.stop()
                    heartbeat = None
                    lease_held = False
                    _log("⏸️ Standby: lease lost in background heartbeat; re-entering election loop.")

                if not lease_held:
                    try:
                        acquired, holder, expires_at, expires_in = claim_translator_lease(
                            worker_id=worker_id,
                            ttl_seconds=lease_ttl,
                            gas_url=args.gas_url,
                            passcode=args.gas_passcode,
                        )
                    except Exception as exc:
                        _log(f"⚠️ Failed to claim translator lease: {exc}", level=logging.WARNING)
                        if args.once:
                            sys.exit(1)
                        time.sleep(sleep_secs)
                        continue

                    if not acquired:
                        _log(
                            f"⏸️ Standby: another runner '{holder}' is currently active "
                            f"until {expires_at} (~{expires_in}s left). Sleeping {sleep_secs}s..."
                        )
                        if args.once:
                            return
                        time.sleep(sleep_secs)
                        continue

                    _log(
                        f"👑 Acquired active translator lease "
                        f"(worker_id='{worker_id}', ttl={lease_ttl}s, expires_at={expires_at})"
                    )
                    lease_held = True
                    force_full_poll = True
                    heartbeat = LeaseHeartbeat(
                        worker_id=worker_id,
                        lease_ttl=lease_ttl,
                        gas_url=args.gas_url,
                        passcode=args.gas_passcode,
                    )
                    heartbeat.start()

            now = time.monotonic()
            current_version: Optional[str] = None
            if not args.dry_run and not args.once:
                current_version = fetch_data_version(gas_url=args.gas_url, passcode=args.gas_passcode)
                if (
                    not force_full_poll
                    and current_version is not None
                    and last_data_version is not None
                    and current_version == last_data_version
                    and (now - last_full_poll_ts) < DEFAULT_FULL_POLL_SAFETY_SECONDS
                ):
                    if cooldown_deadline > 0.0:
                        remaining_cd = cooldown_deadline - now
                        if remaining_cd > 0:
                            time.sleep(min(float(sleep_secs), remaining_cd))
                            continue
                    else:
                        time.sleep(sleep_secs)
                        continue

            try:
                if current_version is None and not args.dry_run:
                    current_version = fetch_data_version(gas_url=args.gas_url, passcode=args.gas_passcode)
                glossary_items, translate_items = fetch_pending_jobs(
                    gas_url=args.gas_url,
                    passcode=args.gas_passcode,
                    target_status=args.status,
                    legacy_pending=args.legacy_pending,
                )
                last_full_poll_ts = time.monotonic()
                force_full_poll = False
                if current_version is not None:
                    last_data_version = current_version
            except Exception as exc:
                _log(f"⚠️ Failed to poll GAS: {exc}", level=logging.WARNING)
                if args.once or args.dry_run:
                    sys.exit(1)
                time.sleep(sleep_secs)
                continue

            if args.dry_run:
                _log(f"📋 Pending glossary items ({len(glossary_items)}):")
                for it in glossary_items:
                    _log(f"  - [GLOSSARY] Queue {it['queue_id']}: {it['manga_name']} Ch.{it['chapter']} (slug={it['session_slug']})")
                _log(f"📋 Pending translate items with extractstatus='{args.status}' ({len(translate_items)}):")
                for it in translate_items:
                    _log(f"  - [TRANSLATE] Queue {it['queue_id']}: {it['manga_name']} Ch.{it['chapter']} (folder={it['folder_id']}, slug={it['session_slug']})")
                return

            ready_glossary = retry_tracker.filter_ready("glossary", glossary_items)
            ready_translate = retry_tracker.filter_ready("translate", translate_items)

            if not ready_translate and cooldown_deadline > 0.0 and time.monotonic() >= cooldown_deadline:
                last_translate_done_at = None
                cooldown_deadline = 0.0

            if not ready_glossary and not ready_translate:
                if args.once:
                    _log(f"ℹ️ No ready glossary or '{args.status}' translate items. Exiting (--once).")
                    return
                if glossary_items or translate_items:
                    _log(
                        f"💤 Pending items are in retry cooldown/exhausted "
                        f"(glossary={len(glossary_items)}, translate={len(translate_items)}). Sleeping {sleep_secs}s..."
                    )
                else:
                    _log(f"💤 No pending glossary or '{args.status}' items found. Sleeping {sleep_secs}s...")
                time.sleep(sleep_secs)
                continue

            if use_lease and heartbeat is not None and heartbeat.is_lease_lost:
                _log("⏸️ Lease lost right before starting job; returning to standby.")
                continue

            # Priority 1: Glossary update jobs (always run immediately without translate cooldown)
            if ready_glossary:
                job = ready_glossary[0]
                try:
                    ok, _ = process_one_glossary_item(
                        job,
                        provider=args.provider,
                        gas_url=args.gas_url,
                        passcode=args.gas_passcode,
                    )
                except Exception as exc:
                    _log(f"❌ Unexpected glossary worker error for Queue {job['queue_id']}: {exc}", level=logging.ERROR)
                    ok = False
                if ok:
                    retry_tracker.record_success("glossary", job["queue_id"])
                else:
                    failures, cooldown = retry_tracker.record_failure("glossary", job["queue_id"])
                    if cooldown is None:
                        _log(
                            f"🚫 Glossary Queue {job['queue_id']} exhausted max retries ({failures - 1}) for this session.",
                            level=logging.WARNING,
                        )
                    else:
                        _log(
                            f"⏳ Glossary Queue {job['queue_id']} retry #{failures} cooldown: {cooldown:.0f}s",
                            level=logging.WARNING,
                        )
                force_full_poll = True
                if args.once:
                    return
                continue

            # Priority 2: Chapter translation jobs (respect non-blocking adaptive cooldown)
            if last_translate_done_at is not None and cooldown_deadline > 0.0:
                now_mono = time.monotonic()
                dynamic_delay = compute_adaptive_delay_seconds(
                    len(ready_translate),
                    base_delay_seconds=args.delay_seconds,
                    adaptive=adaptive_delay,
                )
                effective_deadline = min(cooldown_deadline, last_translate_done_at + dynamic_delay)
                if now_mono < effective_deadline:
                    wait_left = effective_deadline - now_mono
                    chunk = min(float(sleep_secs), wait_left)
                    if effective_deadline < cooldown_deadline:
                        cooldown_deadline = effective_deadline
                        last_cooldown_log_at = now_mono
                        _log(
                            f"⚡ Cooldown dynamically shortened to {dynamic_delay}s "
                            f"(queue_depth={len(ready_translate)}, remaining={wait_left:.0f}s)"
                        )
                    elif (now_mono - last_cooldown_log_at) >= 60.0:
                        last_cooldown_log_at = now_mono
                        _log(
                            f"⏳ Translate cooldown active: {wait_left:.0f}s left "
                            f"(queue_depth={len(ready_translate)}, next poll in {chunk:.0f}s)..."
                        )
                    time.sleep(chunk)
                    continue
                last_translate_done_at = None
                cooldown_deadline = 0.0

            first = ready_translate[0]
            try:
                ok, _, skipped = process_one_item(
                    first,
                    provider=args.provider,
                    output_dir=args.output_dir,
                    gas_url=args.gas_url,
                    passcode=args.gas_passcode,
                    lock_status=args.lock_status,
                )
            except Exception as exc:
                _log(f"❌ Unexpected translate worker error for Queue {first['queue_id']}: {exc}", level=logging.ERROR)
                ok, skipped = False, False
            if ok:
                retry_tracker.record_success("translate", first["queue_id"])
            else:
                failures, cooldown = retry_tracker.record_failure("translate", first["queue_id"])
                if cooldown is None:
                    _log(
                        f"🚫 Translate Queue {first['queue_id']} exhausted max retries ({failures - 1}) for this session.",
                        level=logging.WARNING,
                    )
                else:
                    _log(
                        f"⏳ Translate Queue {first['queue_id']} retry #{failures} cooldown: {cooldown:.0f}s",
                        level=logging.WARNING,
                    )
            force_full_poll = True

            if args.once:
                return

            if skipped or not ok:
                continue

            remaining_after = max(0, len(ready_translate) - 1)
            delay_secs = compute_adaptive_delay_seconds(
                remaining_after,
                base_delay_seconds=args.delay_seconds,
                adaptive=adaptive_delay,
            )
            if delay_secs > 0:
                last_translate_done_at = time.monotonic()
                cooldown_deadline = last_translate_done_at + delay_secs
                last_cooldown_log_at = last_translate_done_at
                _log(
                    f"⏳ Cooldown {delay_secs}s ({delay_secs / 60:.1f} mins) before next chapter "
                    f"(remaining_queue={remaining_after}, adaptive={'ON' if adaptive_delay else 'OFF'})..."
                )
    except KeyboardInterrupt:
        _log("🛑 Local Translation Worker interrupted. Shutting down...")
    finally:
        if heartbeat is not None:
            heartbeat.stop()
        if use_lease and lease_held:
            try:
                released = release_translator_lease(
                    worker_id=worker_id,
                    gas_url=args.gas_url,
                    passcode=args.gas_passcode,
                )
                _log(f"🔓 Released translator lease (worker_id='{worker_id}', released={released})")
            except Exception as exc:
                _log(f"⚠️ Failed to release translator lease on exit: {exc}", level=logging.WARNING)


if __name__ == "__main__":
    main()
