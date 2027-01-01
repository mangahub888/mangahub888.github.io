"""Tests for translation mode wiring across local_worker and CLI."""

from __future__ import annotations

import io
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import MagicMock, patch

from tools.translator import cli, local_worker
from tools.translator.context_store import RollingContext
from tools.translator.gdocs_client import GlossaryData, GlossaryEntry
from tools.translator.session import read_locked_mode, write_locked_mode


class TestLocalWorkerTranslationModeWiring(unittest.TestCase):
    def test_fetch_pending_jobs_reads_and_normalizes_translationmode(self) -> None:
        dashboard_payload = {
            "status": "success",
            "data": {
                "manga": [
                    {
                        "mangaid": "m-modern",
                        "manganame": "ราชันย์เงาพิชิตหอคอย",
                        "translationdocurl": "https://docs.google.com/document/d/doc1/edit",
                        "translationmode": "ปัจจุบัน",
                    },
                    {
                        "mangaid": "m-wuxia",
                        "manganame": "กระบี่ไร้พ่าย",
                        "translationdocurl": "https://docs.google.com/document/d/doc2/edit",
                        "TranslationMode": "กำลังภายใน",
                    },
                    {
                        "mangaid": "m-auto",
                        "manganame": "เรื่องใหม่",
                        "translationdocurl": "https://docs.google.com/document/d/doc3/edit",
                    },
                ],
                "queue": [
                    {
                        "queueid": "q1",
                        "mangaid": "m-modern",
                        "chapter": "12",
                        "ocrstatus": "รอแปล",
                        "worklink": "https://drive.google.com/drive/folders/folder111111111",
                    },
                    {
                        "queueid": "q2",
                        "mangaid": "m-wuxia",
                        "chapter": "34",
                        "ocrstatus": "รอแปล",
                        "worklink": "https://drive.google.com/drive/folders/folder222222222",
                    },
                    {
                        "queueid": "q3",
                        "mangaid": "m-auto",
                        "chapter": "5",
                        "ocrstatus": "รอแปล",
                        "worklink": "https://drive.google.com/drive/folders/folder333333333",
                    },
                ],
            },
        }
        with patch("tools.translator.local_worker.post_gas", return_value=dashboard_payload):
            _, translate_items = local_worker.fetch_pending_jobs()

        by_qid = {item["queue_id"]: item for item in translate_items}
        self.assertEqual(by_qid["q1"]["translation_mode"], "modern")
        self.assertEqual(by_qid["q2"]["translation_mode"], "wuxia")
        self.assertEqual(by_qid["q3"]["translation_mode"], "auto")

    def test_build_translate_command_uses_item_translation_mode(self) -> None:
        base_item = {
            "session_slug": "manga-m1",
            "doc_url": "https://docs.google.com/document/d/doc1/edit",
            "folder_id": "folder111111111",
            "chapter": "12",
        }
        for raw_mode, expected_mode in (
            ("modern", "modern"),
            ("wuxia", "wuxia"),
            ("ย้อนยุค", "wuxia"),
            ("auto", "auto"),
            ("", "auto"),
            (None, "auto"),
        ):
            with self.subTest(raw_mode=raw_mode):
                item = dict(base_item)
                if raw_mode is not None:
                    item["translation_mode"] = raw_mode
                cmd = local_worker.build_translate_command(item)
                idx = cmd.index("--mode")
                self.assertEqual(cmd[idx + 1], expected_mode)


class TestCliModePrecedenceAndSync(unittest.TestCase):
    def _run_cli(
        self,
        *,
        mode_arg: str,
        initial_locked_mode: str | None = None,
        ref_tabs: dict[str, str] | None = None,
    ) -> tuple[int, str, str | None, str, int]:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            src_file = tmp / "12.txt"
            src_file.write_text("[#1] 原文\n", encoding="utf-8")
            out_dir = tmp / "out"
            session_dir = tmp / "session"
            session_dir.mkdir(parents=True, exist_ok=True)
            if initial_locked_mode is not None:
                write_locked_mode(session_dir, initial_locked_mode, 6)

            glossary = GlossaryData(
                tab_id="t1",
                has_table=True,
                table_start_index=1,
                table_end_index=10,
                row_count=2,
                entries=[GlossaryEntry(source="影", thai="เงา", category="ศัพท์", status="ล็อกแล้ว", note="1")],
            )

            gws = MagicMock()
            gws.drive = MagicMock()
            gws.read_glossary.return_value = glossary
            gws.read_reference_tabs.return_value = ref_tabs if ref_tabs is not None else {}

            engine = MagicMock()
            engine.model = "fake-model"
            engine.translate_chapter.return_value = (
                "ส่วนที่ 1 คำแปล\n[#1] 原文\n[#1] ฉันเข้าใจแล้ว\n\n"
                "ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\nไม่มี\n\n"
                "ส่วนที่ 3 บันทึกข้อสงสัย\nไม่มี\n"
            )
            engine.update_rolling_summary.return_value = "สรุป"
            engine.update_characters_profile.return_value = "# Characters"

            stdout_buf = io.StringIO()
            write_spy = MagicMock(wraps=write_locked_mode)
            with (
                patch("tools.translator.cli.GoogleWorkspaceClient", return_value=gws),
                patch("tools.translator.cli.GeminiTranslatorEngine", return_value=engine),
                patch("tools.translator.cli.load_context", return_value=RollingContext(doc_id="doc1")),
                patch("tools.translator.cli.save_context", return_value=tmp / "ctx.json"),
                patch("tools.translator.cli.pull_session", return_value=session_dir),
                patch("tools.translator.cli.push_and_clean_session", return_value=["Mode.md"]),
                patch("tools.translator.cli.write_locked_mode", write_spy),
                redirect_stdout(stdout_buf),
            ):
                rc = cli.main([
                    "--doc-url", "https://docs.google.com/document/d/doc1/edit",
                    "--input", str(src_file),
                    "--chapter-num", "12",
                    "--mode", mode_arg,
                    "--session-slug", "manga-test",
                    "--output-dir", str(out_dir),
                    "--no-upload",
                ])

            passed_mode = engine.translate_chapter.call_args.kwargs["mode"]
            final_locked_mode = read_locked_mode(session_dir)
            return rc, passed_mode, final_locked_mode, stdout_buf.getvalue(), write_spy.call_count

    def test_explicit_modern_overrides_wuxia_mode_md_and_syncs(self) -> None:
        rc, passed_mode, final_locked, stdout, write_calls = self._run_cli(
            mode_arg="modern",
            initial_locked_mode="wuxia",
        )
        self.assertEqual(rc, 0)
        self.assertEqual(passed_mode, "modern")
        self.assertEqual(final_locked, "modern")
        self.assertEqual(write_calls, 1)
        self.assertIn("mode=modern", stdout)

    def test_explicit_wuxia_creates_mode_md_when_missing(self) -> None:
        rc, passed_mode, final_locked, stdout, write_calls = self._run_cli(
            mode_arg="wuxia",
            initial_locked_mode=None,
        )
        self.assertEqual(rc, 0)
        self.assertEqual(passed_mode, "wuxia")
        self.assertEqual(final_locked, "wuxia")
        self.assertEqual(write_calls, 1)
        self.assertIn("mode=wuxia", stdout)

    def test_explicit_mode_skips_rewrite_when_mode_md_already_matches(self) -> None:
        rc, passed_mode, final_locked, stdout, write_calls = self._run_cli(
            mode_arg="modern",
            initial_locked_mode="modern",
        )
        self.assertEqual(rc, 0)
        self.assertEqual(passed_mode, "modern")
        self.assertEqual(final_locked, "modern")
        self.assertEqual(write_calls, 0)
        self.assertIn("mode=modern", stdout)

    def test_auto_mode_uses_locked_mode_md_and_logs_effective_mode(self) -> None:
        rc, passed_mode, final_locked, stdout, write_calls = self._run_cli(
            mode_arg="auto",
            initial_locked_mode="wuxia",
        )
        self.assertEqual(rc, 0)
        self.assertEqual(passed_mode, "wuxia")
        self.assertEqual(final_locked, "wuxia")
        self.assertEqual(write_calls, 0)
        self.assertIn("mode=wuxia", stdout)

    def test_auto_mode_detects_modern_hunter_series_without_false_positive(self) -> None:
        ref_tabs = {
            f"ตอน {i}": "เจ้าเงาตัวน้อยรีบพุ่งไปข้างหน้าเพื่อช่วยเจ้าของ ฉันกับเธอต้องสู้ต่อ"
            for i in range(1, 6)
        }
        rc, passed_mode, final_locked, stdout, write_calls = self._run_cli(
            mode_arg="auto",
            initial_locked_mode=None,
            ref_tabs=ref_tabs,
        )
        self.assertEqual(rc, 0)
        self.assertEqual(passed_mode, "modern")
        self.assertEqual(final_locked, "modern")
        self.assertEqual(write_calls, 1)
        self.assertIn("mode=modern", stdout)


if __name__ == "__main__":
    unittest.main()
