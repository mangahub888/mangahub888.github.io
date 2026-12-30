"""Unit tests for PROMPT2 TEMPT fallback in GoogleWorkspaceClient.download_source_txt_from_folder."""

from __future__ import annotations

import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from tools.translator import cli
from tools.translator.gdocs_client import (
    GlossaryData,
    GlossaryEntry,
    GoogleWorkspaceClient,
    extract_source_text_from_prompt,
)


class TestExtractSourceTextFromPrompt(unittest.TestCase):
    """Tests for stripping the 4-section prompt header from PROMPT2 TEMPT files."""

    def test_strips_section_4_header_with_optional_parenthetical(self) -> None:
        prompt = (
            "1.ลิงก์ Google Docs ของเอกสารอ้างอิง (แท็บแรกเป็น Glossary)\n"
            "https://docs.google.com/document/d/abc\n\n"
            "2. ตอนที่ให้ใช้เป็นข้อมูลอ้างอิง 5 ตอนล่าสุด\n"
            "ตอนที่ 1, 2, 3, 4, 5\n\n"
            "3. เลขตอนที่กำลังจะแปล\n"
            "ตอนที่ 6\n\n"
            "4. เนื้อหาต้นฉบับที่ต้องแปล (วางข้อความได้เลย) : (มังงะญี่ปุ่น: ลำดับข้อความเรียงจากขวาไปซ้ายตามช่องคำพูด)\n"
            "[#1] สวัสดี\n\n[#2] ลาก่อน\n"
        )
        self.assertEqual(
            extract_source_text_from_prompt(prompt),
            "[#1] สวัสดี\n\n[#2] ลาก่อน",
        )

    def test_falls_back_to_first_numbered_block_without_header_4(self) -> None:
        prompt = "Some intro\nMore intro\n[#1] 第一句\n\n[#2] 第二句\n"
        self.assertEqual(
            extract_source_text_from_prompt(prompt),
            "[#1] 第一句\n\n[#2] 第二句",
        )

    def test_returns_stripped_content_when_no_markers_found(self) -> None:
        raw = "\n  plain dialogue text \n"
        self.assertEqual(extract_source_text_from_prompt(raw), "plain dialogue text")


class TestDownloadSourceTxtPromptFallback(unittest.TestCase):
    """Tests for fallback discovery of PROMPT2 TEMPT / text/plain files in Drive."""

    def _make_client_with_files(self, list_responses: list[dict], file_bytes: bytes) -> GoogleWorkspaceClient:
        client = object.__new__(GoogleWorkspaceClient)
        client.drive = MagicMock()
        client.drive.files.return_value.list.return_value.execute.side_effect = list_responses
        client.drive.files.return_value.get_media.return_value = MagicMock()

        def fake_downloader(buf: io.BytesIO, _request):
            buf.write(file_bytes)
            dl = MagicMock()
            dl.next_chunk.return_value = (None, True)
            return dl

        self._dl_patch = patch("googleapiclient.http.MediaIoBaseDownload", side_effect=fake_downloader)
        self._dl_patch.start()
        self.addCleanup(self._dl_patch.stop)
        return client

    def test_primary_txt_file_takes_precedence_without_prompt_stripping(self) -> None:
        client = self._make_client_with_files(
            list_responses=[{"files": [{"id": "txt-1", "name": "manga_ch1_ocr.txt"}]}],
            file_bytes="[#1] primary".encode("utf-8"),
        )
        name, text = client.download_source_txt_from_folder("folder-1", chapter_num="1")

        self.assertEqual(name, "manga_ch1_ocr.txt")
        self.assertEqual(text, "[#1] primary")
        self.assertEqual(client.drive.files.return_value.list.call_count, 1)

    def test_falls_back_to_prompt2_tempt_when_no_valid_txt_exists(self) -> None:
        prompt_content = (
            "1.ลิงก์ Google Docs\nhttps://example.com\n\n"
            "4. เนื้อหาต้นฉบับที่ต้องแปล (วางข้อความได้เลย) :\n"
            "[#1] fallback line 1\n\n[#2] fallback line 2\n"
        )
        client = self._make_client_with_files(
            list_responses=[
                {"files": [{"id": "tmp-1", "name": "(ชั่วคราว ห้ามใช้ลงคำ) draft.txt"}]},
                {
                    "files": [
                        {"id": "other-1", "name": "notes"},
                        {"id": "prompt-1", "name": "PROMPT2 TEMPT"},
                    ]
                },
            ],
            file_bytes=prompt_content.encode("utf-8"),
        )
        name, text = client.download_source_txt_from_folder("folder-1")

        self.assertEqual(name, "PROMPT2 TEMPT")
        self.assertEqual(text, "[#1] fallback line 1\n\n[#2] fallback line 2")
        client.drive.files.return_value.get_media.assert_called_once_with(fileId="prompt-1")

    def test_raises_file_not_found_when_no_txt_or_plain_text_exists(self) -> None:
        client = self._make_client_with_files(
            list_responses=[
                {"files": []},
                {"files": [{"id": "tmp-1", "name": "(ชั่วคราว ห้ามใช้ลงคำ)"}]},
            ],
            file_bytes=b"",
        )
        with self.assertRaises(FileNotFoundError):
            client.download_source_txt_from_folder("folder-empty")

    def test_prompt2_tempt_txt_excluded_from_primary_and_stripped(self) -> None:
        prompt_content = (
            "1.ลิงก์ Google Docs\nhttps://example.com\n\n"
            "4. เนื้อหาต้นฉบับที่ต้องแปล (วางข้อความได้เลย) :\n"
            "[#1] from backup txt\n"
        )
        client = self._make_client_with_files(
            list_responses=[
                {"files": [{"id": "ptxt-1", "name": "PROMPT2 TEMPT.txt"}]},
                {"files": [{"id": "ptxt-1", "name": "PROMPT2 TEMPT.txt"}]},
            ],
            file_bytes=prompt_content.encode("utf-8"),
        )
        name, text = client.download_source_txt_from_folder("folder-1")

        self.assertEqual(name, "PROMPT2 TEMPT.txt")
        self.assertEqual(text, "[#1] from backup txt")

    def test_real_ocr_txt_beats_prompt2_tempt_txt(self) -> None:
        client = self._make_client_with_files(
            list_responses=[
                {
                    "files": [
                        {"id": "ptxt-1", "name": "PROMPT2 TEMPT.txt"},
                        {"id": "ocr-1", "name": "chapter_10_ocr.txt"},
                    ]
                }
            ],
            file_bytes="[#1] real ocr".encode("utf-8"),
        )
        name, text = client.download_source_txt_from_folder("folder-1")

        self.assertEqual(name, "chapter_10_ocr.txt")
        self.assertEqual(text, "[#1] real ocr")
        self.assertEqual(client.drive.files.return_value.list.call_count, 1)


class TestInferChapterNumPromptFallback(unittest.TestCase):
    """Tests that PROMPT2 TEMPT never yields chapter '2' when --chapter-num is omitted."""

    def test_prompt2_tempt_without_fallback_returns_empty(self) -> None:
        self.assertEqual(cli.infer_chapter_num("PROMPT2 TEMPT", ""), "")

    def test_prompt2_tempt_with_fallback_uses_fallback(self) -> None:
        self.assertEqual(cli.infer_chapter_num("PROMPT2 TEMPT", "15"), "15")

    def test_regular_chapter_filename_preserves_inference(self) -> None:
        self.assertEqual(cli.infer_chapter_num("Chapter 29_ocr.txt", ""), "29")

    def test_prompt2_tempt_variants_do_not_return_2(self) -> None:
        for name in (
            "PROMPT2 TEMPT (1)",
            "PROMPT2 TEMPT (1).txt",
            "Copy of PROMPT2 TEMPT",
            "PROMPT2 TEMPT copy",
            "PROMPT2 TEMPT.txt",
        ):
            with self.subTest(name=name):
                self.assertEqual(cli.infer_chapter_num(name, ""), "")
        self.assertEqual(cli.infer_chapter_num("PROMPT2_TEMPT_ch15.txt", ""), "15")

    def _make_glossary(self) -> GlossaryData:
        return GlossaryData(
            tab_id="t1",
            has_table=True,
            table_start_index=1,
            table_end_index=10,
            row_count=2,
            entries=[
                GlossaryEntry(
                    source="剑",
                    thai="กระบี่",
                    category="คำศัพท์",
                    status="ล็อกแล้ว",
                    note="",
                    row_index=1,
                )
            ],
        )

    def test_cli_input_file_prompt2_tempt_fails_fast(self) -> None:
        fake_gws = MagicMock()
        fake_gws.read_glossary.return_value = self._make_glossary()
        with tempfile.TemporaryDirectory() as tmpdir:
            inp_file = Path(tmpdir) / "PROMPT2 TEMPT.txt"
            inp_file.write_text("[#1] line", encoding="utf-8")
            with (
                patch.object(cli, "GoogleWorkspaceClient", return_value=fake_gws),
                patch.object(cli, "GeminiTranslatorEngine") as mock_engine,
                patch.object(cli, "save_context"),
                patch.object(cli, "load_context") as mock_load_ctx,
                patch(
                    "sys.argv",
                    [
                        "cli.py",
                        "--doc-url",
                        "https://docs.google.com/document/d/doc123/edit",
                        "--input",
                        str(inp_file),
                        "--output-dir",
                        tmpdir,
                    ],
                ),
            ):
                mock_load_ctx.return_value.last_chapter = ""
                mock_load_ctx.return_value.tail_excerpt = ""
                rc = cli.main()

        self.assertEqual(rc, 1)
        mock_engine.return_value.translate_chapter.assert_not_called()

    def test_cli_input_dir_prompt2_tempt_fails_fast(self) -> None:
        fake_gws = MagicMock()
        fake_gws.read_glossary.return_value = self._make_glossary()
        with tempfile.TemporaryDirectory() as tmpdir:
            in_dir = Path(tmpdir) / "in"
            in_dir.mkdir()
            (in_dir / "PROMPT2 TEMPT.txt").write_text("[#1] line", encoding="utf-8")
            with (
                patch.object(cli, "GoogleWorkspaceClient", return_value=fake_gws),
                patch.object(cli, "GeminiTranslatorEngine") as mock_engine,
                patch.object(cli, "save_context"),
                patch.object(cli, "load_context") as mock_load_ctx,
                patch(
                    "sys.argv",
                    [
                        "cli.py",
                        "--doc-url",
                        "https://docs.google.com/document/d/doc123/edit",
                        "--input",
                        str(in_dir),
                        "--output-dir",
                        tmpdir,
                    ],
                ),
            ):
                mock_load_ctx.return_value.last_chapter = ""
                mock_load_ctx.return_value.tail_excerpt = ""
                rc = cli.main()

        self.assertEqual(rc, 1)
        mock_engine.return_value.translate_chapter.assert_not_called()

    def test_cli_fails_fast_when_prompt2_tempt_without_chapter_num(self) -> None:
        fake_gws = MagicMock()
        fake_gws.read_glossary.return_value = GlossaryData(
            tab_id="t1",
            has_table=True,
            table_start_index=1,
            table_end_index=10,
            row_count=2,
            entries=[
                GlossaryEntry(
                    source="剑",
                    thai="กระบี่",
                    category="คำศัพท์",
                    status="ล็อกแล้ว",
                    note="",
                    row_index=1,
                )
            ],
        )
        fake_gws.download_source_txt_from_folder.return_value = ("PROMPT2 TEMPT", "[#1] line")

        with (
            tempfile.TemporaryDirectory() as tmpdir,
            patch.object(
                cli,
                "GoogleWorkspaceClient",
                return_value=fake_gws,
            ),
            patch.object(cli, "GeminiTranslatorEngine") as mock_engine,
            patch.object(cli, "save_context"),
            patch.object(cli, "load_context") as mock_load_ctx,
            patch(
                "sys.argv",
                [
                    "cli.py",
                    "--doc-url",
                    "https://docs.google.com/document/d/doc123/edit",
                    "--folder-id",
                    "folder-abc",
                    "--output-dir",
                    tmpdir,
                ],
            ),
        ):
            mock_load_ctx.return_value.last_chapter = ""
            mock_load_ctx.return_value.tail_excerpt = ""
            rc = cli.main()

        self.assertEqual(rc, 1)
        mock_engine.return_value.translate_chapter.assert_not_called()
        fake_gws.upload_txt_to_folder.assert_not_called()


if __name__ == "__main__":
    unittest.main()
