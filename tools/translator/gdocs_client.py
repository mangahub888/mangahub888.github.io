"""Headless Google Docs & Drive client for GitHub Actions and local runs.

Auth priority (matching tools/gdrive_ocr_job.py):
1. GOOGLE_ACCESS_TOKEN (OAuth Bearer token from GAS / workflow_dispatch)
2. GDRIVE_SERVICE_ACCOUNT_KEY (Service Account JSON string or file path)
3. Local OAuth2 token.json / credentials.json (for local dev)
"""

from __future__ import annotations

import io
import json
import os
import re
from dataclasses import dataclass
from typing import Any

SCOPES = [
    "https://www.googleapis.com/auth/drive",
    "https://www.googleapis.com/auth/documents",
]

GLOSSARY_HEADERS = ["จีน", "ไทย", "ประเภท", "สถานะ", "หมายเหตุ"]


@dataclass
class GlossaryEntry:
    source: str
    thai: str
    category: str
    status: str
    note: str
    row_index: int | None = None


@dataclass
class GlossaryData:
    tab_id: str
    has_table: bool
    table_start_index: int | None
    table_end_index: int | None
    row_count: int
    entries: list[GlossaryEntry]

    @property
    def is_bootstrap_needed(self) -> bool:
        """Case ก: Tab 1 has no table or only header/empty rows."""
        return (not self.has_table) or len(self.entries) == 0

    @property
    def locked(self) -> list[GlossaryEntry]:
        return [e for e in self.entries if "ล็อกแล้ว" in e.status]

    @property
    def pending(self) -> list[GlossaryEntry]:
        return [e for e in self.entries if "รอยืนยัน" in e.status]

    @property
    def deprecated(self) -> list[GlossaryEntry]:
        return [e for e in self.entries if "เลิกใช้" in e.status]


def extract_doc_id(doc_url_or_id: str) -> str:
    """Extract Google Docs document ID from a URL or raw ID."""
    val = doc_url_or_id.strip()
    m = re.search(r"/document/d/([a-zA-Z0-9_-]+)", val)
    if m:
        return m.group(1)
    return val


def extract_folder_id(folder_url_or_id: str) -> str:
    """Extract Google Drive folder ID from a URL or raw ID."""
    val = folder_url_or_id.strip()
    m = re.search(r"/folders/([a-zA-Z0-9_-]+)", val)
    if m:
        return m.group(1)
    m = re.search(r"[?&]id=([a-zA-Z0-9_-]+)", val)
    if m:
        return m.group(1)
    return val


def _load_service_account_credentials(sa: str) -> Any:
    """Load Google Service Account credentials from a JSON file path or raw JSON string."""
    from google.oauth2 import service_account

    if os.path.exists(sa):
        return service_account.Credentials.from_service_account_file(sa, scopes=SCOPES)
    info = json.loads(sa)
    return service_account.Credentials.from_service_account_info(info, scopes=SCOPES)


def get_google_credentials(
    google_access_token: str | None = None,
    service_account_json: str | None = None,
    token_path: str = "token.json",
    credentials_path: str = "credentials.json",
) -> Any:
    """Obtain Google credentials using the 3-tier fallback."""
    # 1. OAuth Access Token (from GAS / GitHub Actions input)
    token = google_access_token or os.environ.get("GOOGLE_ACCESS_TOKEN")
    if token and token.strip():
        from google.oauth2.credentials import Credentials

        print("🔑 Authenticated Google APIs via OAuth Access Token")
        return Credentials(token.strip())

    # 2. Service Account JSON (GitHub Actions secret or file)
    sa = service_account_json or os.environ.get("GDRIVE_SERVICE_ACCOUNT_KEY")
    if sa and sa.strip():
        creds = _load_service_account_credentials(sa)
        print("🔑 Authenticated Google APIs via Service Account")
        return creds

    # 3. Local OAuth2 (interactive fallback for local dev)
    from google.auth.exceptions import RefreshError
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials
    from google_auth_oauthlib.flow import InstalledAppFlow

    creds = None
    if os.path.exists(token_path):
        creds = Credentials.from_authorized_user_file(token_path, SCOPES)
    if not creds or not creds.valid:
        refreshed = False
        if creds and creds.expired and creds.refresh_token:
            try:
                creds.refresh(Request())
                refreshed = True
            except RefreshError as exc:
                print(
                    f"⚠️ Google OAuth token refresh failed ({exc}); "
                    f"removing stale {token_path} and re-authenticating..."
                )
                try:
                    os.remove(token_path)
                except OSError:
                    pass
                creds = None
        if not refreshed:
            if os.path.exists(credentials_path):
                flow = InstalledAppFlow.from_client_secrets_file(credentials_path, SCOPES)
                creds = flow.run_local_server(port=0)
            else:
                raise RuntimeError(
                    "No Google credentials found. Provide GOOGLE_ACCESS_TOKEN, "
                    "GDRIVE_SERVICE_ACCOUNT_KEY, or local credentials.json."
                )
        with open(token_path, "w", encoding="utf-8") as f:
            f.write(creds.to_json())
    print("🔑 Authenticated Google APIs via local OAuth2")
    return creds


def _is_prompt_template_name(filename: str) -> bool:
    """Return True if a Drive/local filename is a PROMPT2 TEMPT template file."""
    return bool(re.search(r"prompt\d*[\s_-]*tempt", filename, re.IGNORECASE))


def extract_source_text_from_prompt(content: str) -> str:
    """Strip the 4-section PROMPT2 TEMPT header and return the OCR source text."""
    lines = content.splitlines()
    for idx, line in enumerate(lines):
        if re.match(r"^\s*4\.\s*เนื้อหาต้นฉบับที่ต้องแปล(?:\s*\([^)]*\))?\s*:", line):
            return "\n".join(lines[idx + 1 :]).strip()
    for idx, line in enumerate(lines):
        if re.match(r"^\s*\[#\d+\]", line):
            return "\n".join(lines[idx:]).strip()
    return content.strip()


def _extract_text_from_elements(elements: list[dict[str, Any]]) -> str:
    """Flatten Google Docs structural elements into plain text."""
    parts: list[str] = []
    for elem in elements:
        if "paragraph" in elem:
            for pe in elem["paragraph"].get("elements", []):
                tr = pe.get("textRun")
                if tr and "content" in tr:
                    parts.append(tr["content"])
        elif "table" in elem:
            for row in elem["table"].get("tableRows", []):
                cells = [
                    _extract_text_from_elements(cell.get("content", [])).strip()
                    for cell in row.get("tableCells", [])
                ]
                parts.append(" | ".join(cells) + "\n")
    return "".join(parts)


class GoogleWorkspaceClient:
    """Wrapper for Google Docs (tabs + Tab 1 Glossary) and Google Drive (.txt I/O)."""

    def __init__(
        self,
        google_access_token: str | None = None,
        service_account_json: str | None = None,
    ) -> None:
        from googleapiclient.discovery import build

        self._service_account_json = (
            service_account_json or os.environ.get("GDRIVE_SERVICE_ACCOUNT_KEY") or ""
        ).strip()
        self._used_access_token = bool(
            (google_access_token or os.environ.get("GOOGLE_ACCESS_TOKEN") or "").strip()
        )
        creds = get_google_credentials(
            google_access_token=google_access_token,
            service_account_json=service_account_json,
        )
        self.docs = build("docs", "v1", credentials=creds)
        self.drive = build("drive", "v3", credentials=creds)

    def _fallback_docs_to_service_account(self) -> bool:
        """Switch self.docs to Service Account credentials if OAuth token lacks Docs scope."""
        if not self._used_access_token or not self._service_account_json:
            return False
        from googleapiclient.discovery import build

        print("⚠️ Docs API rejected OAuth Access Token (401/403); falling back to Service Account...")
        sa_creds = _load_service_account_credentials(self._service_account_json)
        self.docs = build("docs", "v1", credentials=sa_creds)
        self._used_access_token = False
        return True

    def fetch_document_tabs(self, doc_id: str) -> list[dict[str, Any]]:
        """Fetch all tabs of a Google Doc (with automatic Service Account fallback on 401/403)."""
        try:
            doc = (
                self.docs.documents()
                .get(documentId=doc_id, includeTabsContent=True)
                .execute()
            )
        except Exception as exc:
            status = getattr(getattr(exc, "resp", None), "status", None)
            if status in (401, 403) and self._fallback_docs_to_service_account():
                doc = (
                    self.docs.documents()
                    .get(documentId=doc_id, includeTabsContent=True)
                    .execute()
                )
            else:
                raise
        tabs = doc.get("tabs", [])
        if not tabs and "body" in doc:
            # Legacy single-body fallback
            return [{"tabProperties": {"tabId": "", "title": "Tab 1"}, "documentTab": {"body": doc["body"]}}]
        return tabs

    def _is_glossary_tab(self, tab: dict[str, Any]) -> bool:
        """Return True if a tab looks like a Glossary tab (by title or 5-col table header)."""
        title = (tab.get("tabProperties", {}).get("title") or "").strip().lower()
        if any(k in title for k in ("glossary", "ศัพท์", "อภิธาน")):
            return True
        content = tab.get("documentTab", {}).get("body", {}).get("content", [])
        for elem in content:
            if "table" not in elem:
                continue
            rows = elem["table"].get("tableRows", [])
            if not rows:
                continue
            first_row = [
                _extract_text_from_elements(c.get("content", [])).strip()
                for c in rows[0].get("tableCells", [])
            ]
            if len(first_row) >= 2 and (
                first_row[0] in ("จีน", "ต้นฉบับ", "Source") or first_row[1] == "ไทย"
            ):
                return True
        return False

    def create_glossary_tab_first(self, doc_id: str) -> None:
        """Create a new 'Glossary' tab at index 0 (Tab 1), shifting existing tabs right."""
        print("📑 Tab 1 is non-empty and not a Glossary; creating 'Glossary' tab at index 0...")
        self.docs.documents().batchUpdate(
            documentId=doc_id,
            body={
                "requests": [
                    {
                        "addDocumentTab": {
                            "tabProperties": {
                                "title": "Glossary",
                                "index": 0,
                            }
                        }
                    }
                ]
            },
        ).execute()

    def read_glossary(self, doc_id: str, ensure_tab: bool = True) -> GlossaryData:
        """Read Tab 1 and parse the 5-column Glossary table.

        If Tab 1 is non-empty and not a Glossary, automatically creates a new
        'Glossary' tab at index 0 and re-reads Tab 1.
        """
        tabs = self.fetch_document_tabs(doc_id)
        if not tabs:
            raise RuntimeError(f"Document {doc_id} has no readable tabs.")

        first_tab = tabs[0]
        content = first_tab.get("documentTab", {}).get("body", {}).get("content", [])
        plain_text = _extract_text_from_elements(content).strip()

        if ensure_tab and plain_text and not self._is_glossary_tab(first_tab):
            self.create_glossary_tab_first(doc_id)
            return self.read_glossary(doc_id, ensure_tab=False)

        tab_id = first_tab.get("tabProperties", {}).get("tabId", "")

        for elem in content:
            if "table" not in elem:
                continue
            table = elem["table"]
            rows = table.get("tableRows", [])
            entries: list[GlossaryEntry] = []
            for idx, row in enumerate(rows):
                cells = [
                    _extract_text_from_elements(c.get("content", [])).strip()
                    for c in row.get("tableCells", [])
                ]
                while len(cells) < 5:
                    cells.append("")
                # Skip header row or empty rows
                if idx == 0 and (cells[0] in ("จีน", "ต้นฉบับ", "Source") or cells[1] == "ไทย"):
                    continue
                if not cells[0] and not cells[1]:
                    continue
                entries.append(
                    GlossaryEntry(
                        source=cells[0],
                        thai=cells[1],
                        category=cells[2],
                        status=cells[3],
                        note=cells[4],
                        row_index=idx,
                    )
                )
            return GlossaryData(
                tab_id=tab_id,
                has_table=True,
                table_start_index=elem.get("startIndex"),
                table_end_index=elem.get("endIndex"),
                row_count=len(rows),
                entries=entries,
            )

        return GlossaryData(
            tab_id=tab_id,
            has_table=False,
            table_start_index=None,
            table_end_index=None,
            row_count=0,
            entries=[],
        )

    def read_reference_tabs(self, doc_id: str, ref_tabs_filter: str | None = None) -> dict[str, str]:
        """Read reference chapter tabs (all tabs except Tab 1, optionally filtered by title)."""
        tabs = self.fetch_document_tabs(doc_id)
        if len(tabs) <= 1:
            return {}

        wanted: list[str] = []
        if ref_tabs_filter and ref_tabs_filter.strip():
            wanted = [t.strip().lower() for t in ref_tabs_filter.split(",") if t.strip()]

        result: dict[str, str] = {}
        for tab in tabs[1:]:
            title = tab.get("tabProperties", {}).get("title", "Untitled")
            if wanted and not any(w in title.lower() for w in wanted):
                continue
            body_content = tab.get("documentTab", {}).get("body", {}).get("content", [])
            text = _extract_text_from_elements(body_content).strip()
            if text:
                result[title] = text
        return result

    def write_glossary_table(self, doc_id: str, entries: list[GlossaryEntry]) -> None:
        """Case ก: Populate Tab 1 Glossary table (reuse existing header-only table if present)."""
        glossary = self.read_glossary(doc_id)
        if glossary.has_table and glossary.table_start_index is not None:
            self.append_glossary_rows(doc_id, entries, force_pending=False)
            return

        tab_id = glossary.tab_id
        num_rows = len(entries) + 1  # header + entries

        # Step 1: Insert table at start of Tab 1 (index 1)
        loc: dict[str, Any] = {"index": 1}
        if tab_id:
            loc["tabId"] = tab_id

        self.docs.documents().batchUpdate(
            documentId=doc_id,
            body={
                "requests": [
                    {
                        "insertTable": {
                            "rows": num_rows,
                            "columns": 5,
                            "location": loc,
                        }
                    }
                ]
            },
        ).execute()

        # Step 2: Re-fetch Tab 1 to get exact cell start indices, then fill in reverse order
        tabs = self.fetch_document_tabs(doc_id)
        content = tabs[0].get("documentTab", {}).get("body", {}).get("content", [])
        target_table = next((e["table"] for e in content if "table" in e), None)
        if not target_table:
            raise RuntimeError("Failed to locate newly inserted Glossary table in Tab 1.")

        all_rows = [GLOSSARY_HEADERS] + [
            [e.source, e.thai, e.category, e.status, e.note] for e in entries
        ]
        requests: list[dict[str, Any]] = []
        table_rows = target_table.get("tableRows", [])
        for r_idx, row_values in enumerate(all_rows):
            if r_idx >= len(table_rows):
                break
            cells = table_rows[r_idx].get("tableCells", [])
            for c_idx, val in enumerate(row_values[:5]):
                if not val or c_idx >= len(cells):
                    continue
                cell_content = cells[c_idx].get("content", [])
                if not cell_content:
                    continue
                insert_idx = cell_content[0].get("startIndex", 0)
                cell_loc: dict[str, Any] = {"index": insert_idx}
                if tab_id:
                    cell_loc["tabId"] = tab_id
                requests.append({"insertText": {"location": cell_loc, "text": val}})

        # Apply in reverse index order so earlier offsets don't shift
        requests.sort(key=lambda r: r["insertText"]["location"]["index"], reverse=True)
        if requests:
            self.docs.documents().batchUpdate(
                documentId=doc_id, body={"requests": requests}
            ).execute()

    def append_glossary_rows(
        self,
        doc_id: str,
        new_entries: list[GlossaryEntry],
        force_pending: bool = True,
    ) -> int:
        """Append deduplicated rows to the existing Glossary table in Tab 1."""
        if not new_entries:
            return 0
        glossary = self.read_glossary(doc_id)
        if not glossary.has_table or glossary.table_start_index is None:
            return 0

        existing_sources = {e.source.strip().lower() for e in glossary.entries}
        to_add = [
            e for e in new_entries
            if e.source.strip() and e.source.strip().lower() not in existing_sources
        ]
        if not to_add:
            return 0

        tab_id = glossary.tab_id
        # Step 1: Insert N empty rows at the end of the table
        insert_row_reqs: list[dict[str, Any]] = []
        last_row_idx = glossary.row_count - 1
        for i in range(len(to_add)):
            table_loc: dict[str, Any] = {"index": glossary.table_start_index}
            if tab_id:
                table_loc["tabId"] = tab_id
            insert_row_reqs.append(
                {
                    "insertTableRow": {
                        "tableCellLocation": {
                            "tableStartLocation": table_loc,
                            "rowIndex": last_row_idx + i,
                            "columnIndex": 0,
                        },
                        "insertBelow": True,
                    }
                }
            )
        self.docs.documents().batchUpdate(
            documentId=doc_id, body={"requests": insert_row_reqs}
        ).execute()

        # Step 2: Re-fetch to get cell indices for the newly added rows
        tabs = self.fetch_document_tabs(doc_id)
        content = tabs[0].get("documentTab", {}).get("body", {}).get("content", [])
        target_table = next((e["table"] for e in content if "table" in e), None)
        if not target_table:
            return 0

        table_rows = target_table.get("tableRows", [])
        start_new_row = len(table_rows) - len(to_add)
        text_reqs: list[dict[str, Any]] = []
        for offset, entry in enumerate(to_add):
            row = table_rows[start_new_row + offset]
            cells = row.get("tableCells", [])
            status_val = "รอยืนยัน" if force_pending else (entry.status or "รอยืนยัน")
            vals = [entry.source, entry.thai, entry.category, status_val, entry.note]
            for c_idx, val in enumerate(vals):
                if not val or c_idx >= len(cells):
                    continue
                cell_content = cells[c_idx].get("content", [])
                if not cell_content:
                    continue
                cell_loc: dict[str, Any] = {"index": cell_content[0].get("startIndex", 0)}
                if tab_id:
                    cell_loc["tabId"] = tab_id
                text_reqs.append({"insertText": {"location": cell_loc, "text": val}})

        text_reqs.sort(key=lambda r: r["insertText"]["location"]["index"], reverse=True)
        if text_reqs:
            self.docs.documents().batchUpdate(
                documentId=doc_id, body={"requests": text_reqs}
            ).execute()
        return len(to_add)

    def update_glossary_rows(self, doc_id: str, updates: list[Any]) -> int:
        """Update existing Glossary table rows in Tab 1 in place via one batchUpdate.

        Each update item may be a dict or object exposing:
        ``source`` (str), ``thai`` (str | None), ``status`` (str | None),
        ``note`` (str | None), and ``row_index`` (int | None).
        Returns the count of updated rows.
        """
        if not updates:
            return 0

        tabs = self.fetch_document_tabs(doc_id)
        if not tabs:
            return 0
        first_tab = tabs[0]
        tab_id = first_tab.get("tabProperties", {}).get("tabId", "")
        content = first_tab.get("documentTab", {}).get("body", {}).get("content", [])
        target_table = next((e["table"] for e in content if "table" in e), None)
        if not target_table:
            return 0

        table_rows = target_table.get("tableRows", [])
        if len(table_rows) <= 1:
            return 0

        def _get_field(item: Any, name: str) -> Any:
            if isinstance(item, dict):
                return item.get(name)
            return getattr(item, name, None)

        def _cell_text(cell: dict[str, Any]) -> str:
            return _extract_text_from_elements(cell.get("content", [])).strip()

        edits_by_start: dict[int, tuple[int, int, str]] = {}
        updated_row_indices: set[int] = set()

        for item in updates:
            source_raw = _get_field(item, "source")
            source_key = (source_raw or "").strip().lower()
            if not source_key:
                continue

            matched_idx: int | None = None
            row_index = _get_field(item, "row_index")
            if (
                isinstance(row_index, int)
                and not isinstance(row_index, bool)
                and 1 <= row_index < len(table_rows)
            ):
                row_cells = table_rows[row_index].get("tableCells", [])
                if row_cells and _cell_text(row_cells[0]).lower() == source_key:
                    matched_idx = row_index

            if matched_idx is None:
                for r_idx in range(1, len(table_rows)):
                    row_cells = table_rows[r_idx].get("tableCells", [])
                    if row_cells and _cell_text(row_cells[0]).lower() == source_key:
                        matched_idx = r_idx
                        break

            if matched_idx is None:
                continue

            cells = table_rows[matched_idx].get("tableCells", [])
            col_targets = (
                (1, _get_field(item, "thai")),
                (3, _get_field(item, "status")),
                (4, _get_field(item, "note")),
            )
            for c_idx, new_val in col_targets:
                if new_val is None or c_idx >= len(cells):
                    continue
                if _cell_text(cells[c_idx]) == new_val.strip():
                    continue
                cell_content = cells[c_idx].get("content", [])
                if not cell_content:
                    continue
                cell_start = cell_content[0].get("startIndex", 0)
                cell_end = cell_content[-1].get("endIndex", cell_start)
                delete_end = cell_end - 1
                edits_by_start[cell_start] = (cell_start, delete_end, new_val)
                updated_row_indices.add(matched_idx)

        if not edits_by_start:
            return 0

        edits = sorted(edits_by_start.values(), key=lambda e: e[0], reverse=True)
        requests: list[dict[str, Any]] = []
        for cell_start, delete_end, new_val in edits:
            if delete_end > cell_start:
                del_range: dict[str, Any] = {
                    "startIndex": cell_start,
                    "endIndex": delete_end,
                }
                if tab_id:
                    del_range["tabId"] = tab_id
                requests.append({"deleteContentRange": {"range": del_range}})
            if new_val:
                ins_loc: dict[str, Any] = {"index": cell_start}
                if tab_id:
                    ins_loc["tabId"] = tab_id
                requests.append({"insertText": {"location": ins_loc, "text": new_val}})

        if not requests:
            return 0

        self.docs.documents().batchUpdate(
            documentId=doc_id, body={"requests": requests}
        ).execute()
        return len(updated_row_indices)

    def download_source_txt_from_folder(
        self, folder_id: str, chapter_num: str | None = None
    ) -> tuple[str, str]:
        """Find and download the OCR source .txt file from a Google Drive folder."""
        from googleapiclient.http import MediaIoBaseDownload

        query = f"'{folder_id}' in parents and trashed = false and name contains '.txt'"
        res = (
            self.drive.files()
            .list(q=query, fields="files(id, name, modifiedTime)", orderBy="modifiedTime desc")
            .execute()
        )
        files = [
            f for f in res.get("files", [])
            if "(ชั่วคราว ห้ามใช้ลงคำ)" not in f["name"]
            and not _is_prompt_template_name(f["name"])
        ]
        used_prompt_fallback = False
        if not files:
            fallback_query = (
                f"'{folder_id}' in parents and trashed = false and "
                f"(name = 'PROMPT2 TEMPT' or mimeType = 'text/plain')"
            )
            fb_res = (
                self.drive.files()
                .list(
                    q=fallback_query,
                    fields="files(id, name, modifiedTime)",
                    orderBy="modifiedTime desc",
                )
                .execute()
            )
            fb_files = [
                f for f in fb_res.get("files", [])
                if "(ชั่วคราว ห้ามใช้ลงคำ)" not in f["name"]
            ]
            if not fb_files:
                raise FileNotFoundError(
                    f"No source .txt or fallback text/plain file found in Drive folder {folder_id}"
                )
            exact_prompt = [f for f in fb_files if f["name"] == "PROMPT2 TEMPT"]
            prompt_like = [f for f in fb_files if _is_prompt_template_name(f["name"])]
            files = exact_prompt or prompt_like or fb_files
            used_prompt_fallback = True

        chosen = files[0]
        if chapter_num and not used_prompt_fallback:
            for f in files:
                if str(chapter_num) in f["name"]:
                    chosen = f
                    break

        request = self.drive.files().get_media(fileId=chosen["id"])
        buf = io.BytesIO()
        downloader = MediaIoBaseDownload(buf, request)
        done = False
        while not done:
            _, done = downloader.next_chunk()
        text = buf.getvalue().decode("utf-8", errors="replace")
        if used_prompt_fallback:
            text = extract_source_text_from_prompt(text)
        return chosen["name"], text

    def upload_txt_to_folder(self, folder_id: str, filename: str, content: str) -> str:
        """Upload (or overwrite if exists) a UTF-8 .txt file into a Google Drive folder."""
        from googleapiclient.http import MediaIoBaseUpload

        escaped_name = filename.replace("'", "\\'")
        query = f"'{folder_id}' in parents and trashed = false and name = '{escaped_name}'"
        existing = self.drive.files().list(q=query, fields="files(id, name)").execute().get("files", [])

        media = MediaIoBaseUpload(
            io.BytesIO(content.encode("utf-8")),
            mimetype="text/plain; charset=utf-8",
            resumable=False,
        )
        if existing:
            file_id = existing[0]["id"]
            self.drive.files().update(fileId=file_id, media_body=media).execute()
            return file_id

        created = (
            self.drive.files()
            .create(
                body={"name": filename, "parents": [folder_id]},
                media_body=media,
                fields="id",
            )
            .execute()
        )
        return created["id"]
