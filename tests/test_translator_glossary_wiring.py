"""Unit and wiring tests for engine conflict resolution and CLI glossary reconciliation."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from tools.translator import cli
from tools.translator.context_store import RollingContext
from tools.translator.engine import GeminiTranslatorEngine
from tools.translator.gdocs_client import GlossaryData, GlossaryEntry
from tools.translator.glossary_reconciler import TermConflict


def _make_engine() -> GeminiTranslatorEngine:
    engine = GeminiTranslatorEngine.__new__(GeminiTranslatorEngine)
    engine.provider = "api"
    engine.model = "fake-model"
    engine.client = None
    setattr(engine, "_generate", MagicMock())
    return engine


def _make_conflict(
    source: str = "北辰紫帝",
    thai: str = "จักรพรรดิม่วงเดิม",
    latest_chapter: str = "ตอน 246",
    matched_pairs: list[tuple[str, str]] | None = None,
    row_index: int = 1,
) -> TermConflict:
    entry = GlossaryEntry(
        source=source,
        thai=thai,
        category="ตัวละคร",
        status="ล็อกแล้ว",
        note="240-#1",
        row_index=row_index,
    )
    pairs = matched_pairs if matched_pairs is not None else [(f"你好 {source}", "สวัสดี จักรพรรดิอุดรม่วง")]
    return TermConflict(entry=entry, latest_chapter=latest_chapter, matched_pairs=pairs)


class TestExtractReviewedThaiTerms(unittest.TestCase):
    def test_empty_conflicts_skips_llm_call(self) -> None:
        engine = _make_engine()
        result = engine.extract_reviewed_thai_terms([])
        self.assertEqual(result, {})
        engine._generate.assert_not_called()

    def test_parses_plain_and_fenced_json_and_drops_empty_or_non_string(self) -> None:
        engine = _make_engine()
        conflict = _make_conflict(
            matched_pairs=[(f"line {i}", f"บรรทัด {i}") for i in range(8)]
        )
        engine._generate.return_value = (
            "```json\n"
            '{"北辰紫帝": " จักรพรรดิอุดรม่วง ", "空词": "   ", "bad": 123}\n'
            "```"
        )

        result = engine.extract_reviewed_thai_terms([conflict])

        self.assertEqual(result, {"北辰紫帝": "จักรพรรดิอุดรม่วง"})
        engine._generate.assert_called_once()
        kwargs = engine._generate.call_args.kwargs
        self.assertEqual(kwargs["response_mime_type"], "application/json")
        self.assertEqual(kwargs["temperature"], 0.0)
        # Only up to 5 matched_pairs should be included in the prompt
        self.assertIn("line 4", kwargs["contents"])
        self.assertNotIn("line 5", kwargs["contents"])

    def test_invalid_json_logs_warning_and_returns_empty_dict(self) -> None:
        engine = _make_engine()
        engine._generate.return_value = "not valid json {"

        with self.assertLogs("tools.translator.engine", level="WARNING") as cm:
            result = engine.extract_reviewed_thai_terms([_make_conflict()])

        self.assertEqual(result, {})
        self.assertTrue(any("JSON" in msg for msg in cm.output))

    def test_non_object_json_logs_warning_and_returns_empty_dict(self) -> None:
        engine = _make_engine()
        engine._generate.return_value = '["unexpected", "list"]'

        with self.assertLogs("tools.translator.engine", level="WARNING") as cm:
            result = engine.extract_reviewed_thai_terms([_make_conflict()])

        self.assertEqual(result, {})
        self.assertTrue(any("Expected JSON object" in msg for msg in cm.output))


class TestCliGlossaryReconcileWiring(unittest.TestCase):
    def _run_cli_with_mocks(
        self,
        initial_glossary: GlossaryData,
        updated_glossary: GlossaryData,
        ref_tabs: dict[str, str],
        translated_output: str,
        llm_json_response: str = "{}",
        chapter_num: str = "248",
    ) -> tuple[int, MagicMock, GeminiTranslatorEngine, str]:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            src_file = tmp / f"{chapter_num}.txt"
            src_file.write_text("[#1] 原文\n", encoding="utf-8")
            out_dir = tmp / "out"
            session_dir = tmp / "session"
            session_dir.mkdir(parents=True, exist_ok=True)

            gws = MagicMock()
            gws.drive = MagicMock()
            gws.read_glossary.side_effect = [initial_glossary, updated_glossary]
            gws.read_reference_tabs.return_value = ref_tabs
            gws.update_glossary_rows.return_value = 1
            gws.append_glossary_rows.return_value = 1

            engine = _make_engine()
            engine._generate.return_value = llm_json_response
            setattr(engine, "translate_chapter", MagicMock(return_value=translated_output))
            setattr(engine, "update_rolling_summary", MagicMock(return_value="สรุปตอน"))
            setattr(engine, "update_characters_profile", MagicMock(return_value="# Character Profiles\n"))

            ctx = RollingContext(doc_id="doc123")
            with (
                patch.object(cli, "GoogleWorkspaceClient", return_value=gws),
                patch.object(cli, "GeminiTranslatorEngine", return_value=engine),
                patch.object(cli, "load_context", return_value=ctx),
                patch.object(cli, "save_context", return_value=tmp / "state.json"),
                patch.object(cli, "pull_session", return_value=session_dir),
                patch.object(cli, "push_and_clean_session", return_value=["glossary.md"]),
            ):
                rc = cli.main(
                    [
                        "--doc-url",
                        "doc123",
                        "--input",
                        str(src_file),
                        "--chapter-num",
                        chapter_num,
                        "--mode",
                        "modern",
                        "--session-slug",
                        "test-slug",
                        "--output-dir",
                        str(out_dir),
                        "--no-upload",
                    ]
                )

            glossary_md = (session_dir / "glossary.md").read_text(encoding="utf-8")
            return rc, gws, engine, glossary_md

    def test_pending_term_promoted_updates_docs_and_syncs_glossary_md(self) -> None:
        pending_entry = GlossaryEntry(
            source="魔力回音",
            thai="เสียงสะท้อนเวท",
            category="สกิล",
            status="รอยืนยัน",
            note="245-#3",
            row_index=1,
        )
        initial = GlossaryData(
            tab_id="t0",
            has_table=True,
            table_start_index=2,
            table_end_index=20,
            row_count=2,
            entries=[pending_entry],
        )
        promoted = GlossaryEntry(
            source="魔力回音",
            thai="เสียงสะท้อนเวท",
            category="สกิล",
            status="ล็อกแล้ว",
            note="245-#3, ตอน 248",
            row_index=1,
        )
        new_term_entry = GlossaryEntry(
            source="星界门",
            thai="ประตูแดนดารา",
            category="สถานที่",
            status="รอยืนยัน",
            note="248-#2",
            row_index=2,
        )
        after = GlossaryData(
            tab_id="t0",
            has_table=True,
            table_start_index=2,
            table_end_index=30,
            row_count=3,
            entries=[promoted, new_term_entry],
        )
        translated = (
            "[#1] 释放魔力回音！\n"
            "[#1] ปล่อยเสียงสะท้อนเวท!\n\n"
            "ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\n"
            "| จีน | ไทยที่เสนอ | ประเภท | ตอน-บอลลูนที่เจอ |\n"
            "| --- | --- | --- | --- |\n"
            "| 星界门 | ประตูแดนดารา | สถานที่ | 248-#2 |\n"
        )

        rc, gws, engine, glossary_md = self._run_cli_with_mocks(
            initial_glossary=initial,
            updated_glossary=after,
            ref_tabs={},
            translated_output=translated,
            chapter_num="248",
        )

        self.assertEqual(rc, 0)
        engine._generate.assert_not_called()
        gws.update_glossary_rows.assert_called_once()
        updates = gws.update_glossary_rows.call_args.args[1]
        self.assertEqual(len(updates), 1)
        self.assertEqual(updates[0].source, "魔力回音")
        self.assertIsNone(updates[0].thai)
        self.assertEqual(updates[0].status, "ล็อกแล้ว")
        self.assertEqual(updates[0].reason, "auto_lock_repeat")

        gws.append_glossary_rows.assert_called_once()
        appended = gws.append_glossary_rows.call_args.args[1]
        self.assertEqual([e.source for e in appended], ["星界门"])
        self.assertEqual(gws.read_glossary.call_count, 2)

        self.assertIn("| 魔力回音 | เสียงสะท้อนเวท | สกิล | ล็อกแล้ว |", glossary_md)
        self.assertIn("| 星界门 | ประตูแดนดารา | สถานที่ | รอยืนยัน |", glossary_md)

    def test_conflict_in_latest_ref_tabs_overrides_thai_locks_and_syncs_md(self) -> None:
        entry = GlossaryEntry(
            source="北辰紫帝",
            thai="จักรพรรดิม่วงเดิม",
            category="ตัวละคร",
            status="รอยืนยัน",
            note="240-#1",
            row_index=1,
        )
        initial = GlossaryData(
            tab_id="t0",
            has_table=True,
            table_start_index=2,
            table_end_index=20,
            row_count=2,
            entries=[entry],
        )
        overridden = GlossaryEntry(
            source="北辰紫帝",
            thai="จักรพรรดิอุดรม่วง",
            category="ตัวละคร",
            status="ล็อกแล้ว",
            note="240-#1, อัปเดตจาก ตอน 246",
            row_index=1,
        )
        after = GlossaryData(
            tab_id="t0",
            has_table=True,
            table_start_index=2,
            table_end_index=25,
            row_count=2,
            entries=[overridden],
        )
        ref_tabs = {
            f"ตอน {n}": f"[#1] 普通台词\n[#1] บทพูดทั่วไป\n"
            for n in range(237, 246)
        }
        ref_tabs["ตอน 246"] = "[#1] 拜见北辰紫帝！\n[#1] คารวะจักรพรรดิอุดรม่วง!\n"
        translated = "[#1] 你好\n[#1] สวัสดี\n"

        rc, gws, engine, glossary_md = self._run_cli_with_mocks(
            initial_glossary=initial,
            updated_glossary=after,
            ref_tabs=ref_tabs,
            translated_output=translated,
            llm_json_response='```json\n{"北辰紫帝": "จักรพรรดิอุดรม่วง"}\n```',
            chapter_num="248",
        )

        self.assertEqual(rc, 0)
        engine._generate.assert_called_once()
        gws.update_glossary_rows.assert_called_once()
        updates = gws.update_glossary_rows.call_args.args[1]
        self.assertEqual(len(updates), 1)
        self.assertEqual(updates[0].source, "北辰紫帝")
        self.assertEqual(updates[0].thai, "จักรพรรดิอุดรม่วง")
        self.assertEqual(updates[0].status, "ล็อกแล้ว")
        self.assertEqual(updates[0].reason, "reviewed_override")
        gws.append_glossary_rows.assert_not_called()
        self.assertEqual(gws.read_glossary.call_count, 2)

        self.assertIn("| 北辰紫帝 | จักรพรรดิอุดรม่วง | ตัวละคร | ล็อกแล้ว |", glossary_md)


if __name__ == "__main__":
    unittest.main()
