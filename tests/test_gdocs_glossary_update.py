"""Unit tests for GlossaryEntry.row_index and GoogleWorkspaceClient.update_glossary_rows()."""

from __future__ import annotations

from dataclasses import dataclass
import unittest
from unittest.mock import MagicMock

from tools.translator.gdocs_client import GlossaryEntry, GoogleWorkspaceClient


@dataclass
class _RowUpdate:
    source: str
    thai: str | None = None
    status: str | None = None
    note: str | None = None
    row_index: int | None = None


def _make_cell(text: str, start_index: int) -> dict:
    """Build a Google Docs tableCell dict ending with a trailing paragraph newline."""
    raw = text + "\n"
    end_index = start_index + len(raw)
    return {
        "content": [
            {
                "startIndex": start_index,
                "endIndex": end_index,
                "paragraph": {
                    "elements": [
                        {
                            "startIndex": start_index,
                            "endIndex": end_index,
                            "textRun": {"content": raw},
                        }
                    ]
                },
            }
        ]
    }


def _make_table_doc(
    rows: list[list[str]],
    tab_id: str = "t.0",
    title: str = "Glossary",
) -> dict:
    """Build a fake Google Docs API response with a single table on Tab 1."""
    cursor = 5
    table_rows = []
    for row_vals in rows:
        cells = []
        for val in row_vals:
            cells.append(_make_cell(val, cursor))
            cursor += len(val) + 2  # +1 for '\n', +1 cell separator
        table_rows.append({"tableCells": cells})
        cursor += 1
    table_end = cursor
    return {
        "tabs": [
            {
                "tabProperties": {"tabId": tab_id, "title": title},
                "documentTab": {
                    "body": {
                        "content": [
                            {
                                "startIndex": 2,
                                "endIndex": table_end,
                                "table": {"tableRows": table_rows},
                            }
                        ]
                    }
                },
            }
        ]
    }


def _make_client(doc_response: dict) -> tuple[GoogleWorkspaceClient, MagicMock]:
    """Instantiate GoogleWorkspaceClient without invoking Google auth."""
    client = object.__new__(GoogleWorkspaceClient)
    client._service_account_json = ""
    client._used_access_token = False
    docs_mock = MagicMock()
    docs_mock.documents().get().execute.return_value = doc_response
    docs_mock.documents().get.reset_mock()
    batch_update_mock = docs_mock.documents().batchUpdate
    batch_update_mock.return_value.execute.return_value = {}
    batch_update_mock.reset_mock()
    client.docs = docs_mock
    client.drive = MagicMock()
    return client, batch_update_mock


def _cell_range(doc: dict, row_idx: int, col_idx: int) -> tuple[int, int]:
    cell_content = doc["tabs"][0]["documentTab"]["body"]["content"][0]["table"]["tableRows"][
        row_idx
    ]["tableCells"][col_idx]["content"]
    return cell_content[0]["startIndex"], cell_content[-1]["endIndex"]


class TestGlossaryEntryAndReadRowIndex(unittest.TestCase):
    """Tests for GlossaryEntry backwards compatibility and read_glossary() row_index."""

    def test_glossary_entry_positional_5_args_backwards_compatible(self) -> None:
        entry = GlossaryEntry("林轩", "หลินเซวียน", "ชื่อคน", "ล็อกแล้ว", "พระเอก")
        self.assertIsNone(entry.row_index)

    def test_read_glossary_populates_row_index_skipping_header(self) -> None:
        doc = _make_table_doc(
            [
                ["จีน", "ไทย", "ประเภท", "สถานะ", "หมายเหตุ"],
                ["林轩", "หลินเซวียน", "ชื่อคน", "รอยืนยัน", ""],
                ["天剑宗", "สำนักกระบี่สวรรค์", "สถานที่", "ล็อกแล้ว", "เดิม"],
            ]
        )
        client, _ = _make_client(doc)
        glossary = client.read_glossary("doc-1")
        self.assertEqual(len(glossary.entries), 2)
        self.assertEqual(glossary.entries[0].source, "林轩")
        self.assertEqual(glossary.entries[0].row_index, 1)
        self.assertEqual(glossary.entries[1].source, "天剑宗")
        self.assertEqual(glossary.entries[1].row_index, 2)


class TestUpdateGlossaryRows(unittest.TestCase):
    """Tests for GoogleWorkspaceClient.update_glossary_rows()."""

    def test_empty_updates_makes_no_api_calls(self) -> None:
        doc = _make_table_doc([["จีน", "ไทย", "ประเภท", "สถานะ", "หมายเหตุ"]])
        client, batch_update_mock = _make_client(doc)
        updated = client.update_glossary_rows("doc-1", [])
        self.assertEqual(updated, 0)
        client.docs.documents().get.assert_not_called()
        batch_update_mock.assert_not_called()

    def test_no_table_returns_zero(self) -> None:
        doc = {
            "tabs": [
                {
                    "tabProperties": {"tabId": "t.0", "title": "Glossary"},
                    "documentTab": {"body": {"content": []}},
                }
            ]
        }
        client, batch_update_mock = _make_client(doc)
        updated = client.update_glossary_rows("doc-1", [{"source": "林轩", "status": "ล็อกแล้ว"}])
        self.assertEqual(updated, 0)
        batch_update_mock.assert_not_called()

    def test_updates_status_thai_note_single_batch_reverse_order_with_tab_id(self) -> None:
        doc = _make_table_doc(
            [
                ["จีน", "ไทย", "ประเภท", "สถานะ", "หมายเหตุ"],
                ["林轩", "หลินซวน", "ชื่อคน", "รอยืนยัน", "หมายเหตุเดิม"],
                ["天剑宗", "สำนักกระบี่ฟ้า", "สถานที่", "รอยืนยัน", ""],
            ],
            tab_id="tab-glossary-1",
        )
        client, batch_update_mock = _make_client(doc)

        updates = [
            _RowUpdate(
                source="林轩",
                thai="หลินเซวียน",
                status="ล็อกแล้ว",
                note="อัปเดตตอน 5",
                row_index=1,
            ),
            # Fallback by case-insensitive source scan because row_index is wrong
            {
                "source": "  天剑宗  ",
                "status": "ล็อกแล้ว",
                "note": "ยืนยันอัตโนมัติ",
                "row_index": 99,
            },
        ]

        updated_rows = client.update_glossary_rows("doc-123", updates)
        self.assertEqual(updated_rows, 2)
        batch_update_mock.assert_called_once()
        _, kwargs = batch_update_mock.call_args
        self.assertEqual(kwargs["documentId"], "doc-123")
        requests = kwargs["body"]["requests"]

        # Expected edited cells: (1,1), (1,3), (1,4), (2,3), (2,4)
        # Note (2,4) is empty -> insertText only (no deleteContentRange)
        expected_cells = [(1, 1), (1, 3), (1, 4), (2, 3), (2, 4)]
        cell_starts_desc = sorted(
            [(_cell_range(doc, r, c), r, c) for r, c in expected_cells],
            key=lambda x: x[0][0],
            reverse=True,
        )

        # Verify reverse index order across requests and delete-before-insert per cell
        seen_cell_indices: list[int] = []
        pos = 0
        for (start, end), r_idx, c_idx in cell_starts_desc:
            seen_cell_indices.append(start)
            if end - 1 > start:
                del_req = requests[pos]
                self.assertIn("deleteContentRange", del_req)
                self.assertEqual(
                    del_req["deleteContentRange"]["range"],
                    {
                        "startIndex": start,
                        "endIndex": end - 1,
                        "tabId": "tab-glossary-1",
                    },
                )
                pos += 1
            ins_req = requests[pos]
            self.assertIn("insertText", ins_req)
            self.assertEqual(
                ins_req["insertText"]["location"],
                {"index": start, "tabId": "tab-glossary-1"},
            )
            pos += 1

        self.assertEqual(pos, len(requests))
        self.assertEqual(seen_cell_indices, sorted(seen_cell_indices, reverse=True))

        # Spot-check text values
        texts = [r["insertText"]["text"] for r in requests if "insertText" in r]
        self.assertEqual(
            set(texts),
            {"หลินเซวียน", "ล็อกแล้ว", "อัปเดตตอน 5", "ยืนยันอัตโนมัติ"},
        )

    def test_empty_cell_emits_only_insert_text(self) -> None:
        doc = _make_table_doc(
            [
                ["จีน", "ไทย", "ประเภท", "สถานะ", "หมายเหตุ"],
                ["林轩", "หลินเซวียน", "ชื่อคน", "ล็อกแล้ว", ""],
            ],
            tab_id="t.0",
        )
        client, batch_update_mock = _make_client(doc)
        note_start, note_end = _cell_range(doc, 1, 4)
        self.assertEqual(note_end - 1, note_start)

        updated = client.update_glossary_rows(
            "doc-1", [{"source": "林轩", "note": "ใหม่", "row_index": 1}]
        )
        self.assertEqual(updated, 1)
        requests = batch_update_mock.call_args.kwargs["body"]["requests"]
        self.assertEqual(len(requests), 1)
        self.assertEqual(
            requests[0],
            {
                "insertText": {
                    "location": {"index": note_start, "tabId": "t.0"},
                    "text": "ใหม่",
                }
            },
        )

    def test_idempotent_skips_matching_cells_and_avoids_batch_update(self) -> None:
        doc = _make_table_doc(
            [
                ["จีน", "ไทย", "ประเภท", "สถานะ", "หมายเหตุ"],
                ["林轩", "หลินเซวียน", "ชื่อคน", "ล็อกแล้ว", "พระเอก"],
            ]
        )
        client, batch_update_mock = _make_client(doc)

        updated = client.update_glossary_rows(
            "doc-1",
            [
                {
                    "source": "林轩",
                    "thai": "  หลินเซวียน  ",
                    "status": "ล็อกแล้ว",
                    "note": "พระเอก",
                    "row_index": 1,
                }
            ],
        )
        self.assertEqual(updated, 0)
        batch_update_mock.assert_not_called()

    def test_omits_tab_id_when_empty(self) -> None:
        doc = _make_table_doc(
            [
                ["จีน", "ไทย", "ประเภท", "สถานะ", "หมายเหตุ"],
                ["林轩", "หลินเซวียน", "ชื่อคน", "รอยืนยัน", ""],
            ],
            tab_id="",
        )
        client, batch_update_mock = _make_client(doc)
        status_start, status_end = _cell_range(doc, 1, 3)

        updated = client.update_glossary_rows(
            "doc-1", [{"source": "林轩", "status": "ล็อกแล้ว", "row_index": 1}]
        )
        self.assertEqual(updated, 1)
        requests = batch_update_mock.call_args.kwargs["body"]["requests"]
        self.assertEqual(len(requests), 2)
        self.assertEqual(
            requests[0],
            {
                "deleteContentRange": {
                    "range": {"startIndex": status_start, "endIndex": status_end - 1}
                }
            },
        )
        self.assertEqual(
            requests[1],
            {
                "insertText": {
                    "location": {"index": status_start},
                    "text": "ล็อกแล้ว",
                }
            },
        )

    def test_row_index_mismatch_falls_back_to_source_scan(self) -> None:
        doc = _make_table_doc(
            [
                ["จีน", "ไทย", "ประเภท", "สถานะ", "หมายเหตุ"],
                ["Other", "อื่นๆ", "ทั่วไป", "รอยืนยัน", ""],
                ["HeroName", "ชื่อฮีโร่", "ชื่อคน", "รอยืนยัน", ""],
            ],
            tab_id="t.0",
        )
        client, batch_update_mock = _make_client(doc)
        start, end = _cell_range(doc, 2, 3)

        # row_index=1 points to "Other", not "heroname" -> must scan and match row 2
        updated = client.update_glossary_rows(
            "doc-1",
            [{"source": "heroname", "status": "ล็อกแล้ว", "row_index": 1}],
        )
        self.assertEqual(updated, 1)
        requests = batch_update_mock.call_args.kwargs["body"]["requests"]
        self.assertEqual(
            requests[0]["deleteContentRange"]["range"],
            {"startIndex": start, "endIndex": end - 1, "tabId": "t.0"},
        )
        self.assertEqual(
            requests[1]["insertText"]["location"],
            {"index": start, "tabId": "t.0"},
        )


if __name__ == "__main__":
    unittest.main()
