"""Ephemeral session manager: pull/push per-title .md memory from Google Drive and clean local scratchpad."""

from __future__ import annotations

import io
import shutil
from pathlib import Path
from typing import Any

DEFAULT_MEMORY_FOLDER_ID = "1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ"
SESSION_ROOT = Path("workspace/_session")
SESSION_FILES = ("meta.json", "Mode.md", "เรื่องย่อ.md", "glossary.md", "characters.md", "memory.md")


def ensure_drive_subfolder(drive: Any, parent_id: str, folder_name: str) -> str:
    """Find or create a subfolder named `folder_name` inside `parent_id`."""
    safe_name = folder_name.replace("'", "\\'")
    q = (
        f"'{parent_id}' in parents and name = '{safe_name}' "
        "and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
    )
    res = drive.files().list(q=q, fields="files(id, name)", pageSize=5).execute()
    files = res.get("files", [])
    if files:
        return files[0]["id"]
    meta = {
        "name": folder_name,
        "mimeType": "application/vnd.google-apps.folder",
        "parents": [parent_id],
    }
    created = drive.files().create(body=meta, fields="id").execute()
    return created["id"]


def pull_session(
    drive: Any,
    slug: str,
    memory_folder_id: str = DEFAULT_MEMORY_FOLDER_ID,
    session_root: Path = SESSION_ROOT,
) -> Path:
    """Pull per-title memory files from Drive into `workspace/_session/<slug>/`."""
    from googleapiclient.http import MediaIoBaseDownload

    session_dir = session_root / slug
    session_dir.mkdir(parents=True, exist_ok=True)
    sub_id = ensure_drive_subfolder(drive, memory_folder_id, slug)

    q = f"'{sub_id}' in parents and trashed = false"
    res = drive.files().list(q=q, fields="files(id, name, mimeType)", pageSize=50).execute()
    for f in res.get("files", []):
        if f["name"] not in SESSION_FILES:
            continue
        req = drive.files().get_media(fileId=f["id"])
        buf = io.BytesIO()
        downloader = MediaIoBaseDownload(buf, req)
        done = False
        while not done:
            _, done = downloader.next_chunk()
        (session_dir / f["name"]).write_bytes(buf.getvalue())

    return session_dir


def push_and_clean_session(
    drive: Any,
    slug: str,
    session_dir: Path,
    memory_folder_id: str = DEFAULT_MEMORY_FOLDER_ID,
    keep_local: bool = False,
) -> list[str]:
    """Upload updated session files back to Drive and remove local scratchpad."""
    from googleapiclient.http import MediaFileUpload

    sub_id = ensure_drive_subfolder(drive, memory_folder_id, slug)
    uploaded: list[str] = []

    q = f"'{sub_id}' in parents and trashed = false"
    existing = {
        f["name"]: f["id"]
        for f in drive.files().list(q=q, fields="files(id, name)", pageSize=50).execute().get("files", [])
    }

    for fname in SESSION_FILES:
        fpath = session_dir / fname
        if not fpath.exists():
            continue
        mime = "application/json" if fname.endswith(".json") else "text/markdown"
        media = MediaFileUpload(str(fpath), mimetype=mime, resumable=False)
        if fname in existing:
            drive.files().update(fileId=existing[fname], media_body=media).execute()
        else:
            drive.files().create(
                body={"name": fname, "parents": [sub_id]},
                media_body=media,
                fields="id",
            ).execute()
        uploaded.append(fname)

    if not keep_local and session_dir.exists():
        shutil.rmtree(session_dir, ignore_errors=True)

    return uploaded


def append_chapter_memory(session_dir: Path, chapter_num: str, summary: str) -> Path:
    """Append a concise chapter summary to `memory.md` inside the session directory."""
    mem_path = session_dir / "memory.md"
    if not mem_path.exists():
        mem_path.write_text("# Rolling Memory\n\n## สรุปเนื้อเรื่องรายตอน\n", encoding="utf-8")
    existing = mem_path.read_text(encoding="utf-8").rstrip()
    entry = f"\n\n### ตอนที่ {chapter_num}\n{summary.strip()}\n"
    mem_path.write_text(existing + entry, encoding="utf-8")
    return mem_path


def sync_glossary_md(session_dir: Path, glossary: Any) -> Path:
    """Write/sync locked and pending glossary entries into `glossary.md` in the session directory."""
    glossary_path = session_dir / "glossary.md"
    lines = [
        "# Glossary",
        "",
        "| ต้นฉบับ | ไทย | ประเภท | สถานะ | หมายเหตุ |",
        "| --- | --- | --- | --- | --- |",
    ]
    entries = list(getattr(glossary, "locked", []) or []) + list(getattr(glossary, "pending", []) or [])
    for e in entries:
        src = str(getattr(e, "source", "") or "").replace("|", "/").strip()
        thai = str(getattr(e, "thai", "") or "").replace("|", "/").strip()
        cat = str(getattr(e, "category", "") or "ศัพท์เฉพาะ").replace("|", "/").strip()
        status = str(getattr(e, "status", "") or "รอยืนยัน").replace("|", "/").strip()
        note = str(getattr(e, "note", "") or "-").replace("|", "/").strip()
        if src:
            lines.append(f"| {src} | {thai} | {cat} | {status} | {note} |")
    glossary_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return glossary_path


def update_synopsis_md(session_dir: Path, chapter_num: str, summary: str) -> Path:
    """Create or update `เรื่องย่อ.md` with chapter progress without overwriting manual synopsis."""
    import re

    syn_path = session_dir / "เรื่องย่อ.md"
    if not syn_path.exists():
        syn_path.write_text(
            "# เรื่องย่อ & บริบทโลก\n\n"
            "## โลก / ฉากหลัง & โทนเรื่อง\n"
            "- (ระบุแนวเรื่อง/โลก/โทนภาษาเพิ่มเติมได้ที่นี่)\n",
            encoding="utf-8",
        )
    existing = syn_path.read_text(encoding="utf-8")
    heading = f"ความคืบหน้าตอนที่ {chapter_num}"
    body = (summary or "").strip() or f"แปลตอนที่ {chapter_num} เสร็จสิ้น"
    pattern = re.compile(rf"(?ms)^##\s+{re.escape(heading)}\s*\n.*?(?=^##\s+|\Z)")
    new_block = f"## {heading}\n\n{body}\n\n"
    if pattern.search(existing):
        updated = pattern.sub(new_block, existing, count=1).rstrip() + "\n"
    else:
        updated = f"{existing.rstrip()}\n\n{new_block}".rstrip() + "\n"
    syn_path.write_text(updated, encoding="utf-8")
    return syn_path


def read_locked_mode(session_dir: Path) -> str | None:
    """Read locked style mode ('modern' or 'wuxia') from `Mode.md` if present."""
    mode_path = session_dir / "Mode.md"
    if not mode_path.exists():
        return None
    text = mode_path.read_text(encoding="utf-8").lower()
    for line in text.splitlines():
        s = line.strip()
        if s.startswith("mode:"):
            val = s.split(":", 1)[1].strip()
            if val in ("modern", "wuxia"):
                return val
    return None


def write_locked_mode(session_dir: Path, mode: str, chapters_scanned: int) -> Path:
    """Persist detected style mode into `Mode.md` so future runs skip auto-detection."""
    mode_path = session_dir / "Mode.md"
    content = (
        "# Translation Style Mode (Locked)\n\n"
        f"mode: {mode}\n"
        f"chapters_scanned: {chapters_scanned}\n"
    )
    mode_path.write_text(content, encoding="utf-8")
    return mode_path
