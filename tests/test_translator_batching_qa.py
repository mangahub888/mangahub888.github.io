"""Unit and regression tests for Ticket 0071: ref-tab slicing, adaptive batching, QA gate, Pass 2 polish, and temperature."""

from __future__ import annotations

import io
import json
import logging
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from tools.translator import cli
from tools.translator.context_store import RollingContext
from tools.translator.engine import (
    BatchQAResult,
    GeminiTranslatorEngine,
    _merge_batch_outputs,
    _repair_single_line_output,
    _split_output_parts,
    parse_source_balloons,
    validate_batch_translation,
)
from tools.translator.glossary_reconciler import parse_paired_balloons
from tools.translator.gdocs_client import GlossaryData, GlossaryEntry


def _make_engine(provider: str = "api") -> GeminiTranslatorEngine:
    engine = GeminiTranslatorEngine.__new__(GeminiTranslatorEngine)
    engine.provider = provider
    engine.model = "fake-model"
    engine.effort = None
    engine.retry_delay_step_seconds = 0.0
    engine.max_retries = 0
    engine.sleep_fn = lambda _: None
    engine.client = None
    setattr(engine, "_generate", MagicMock())
    return engine


def _make_glossary(
    locked: list[tuple[str, str, str]] | None = None,
    pending: list[tuple[str, str, str]] | None = None,
) -> GlossaryData:
    entries: list[GlossaryEntry] = []
    for i, (src, th, cat) in enumerate(locked or [], start=1):
        entries.append(
            GlossaryEntry(source=src, thai=th, category=cat, status="ล็อกแล้ว", note="", row_index=i)
        )
    offset = len(entries)
    for i, (src, th, cat) in enumerate(pending or [], start=1):
        entries.append(
            GlossaryEntry(source=src, thai=th, category=cat, status="รอยืนยัน", note="", row_index=offset + i)
        )
    return GlossaryData(
        tab_id="t0",
        has_table=True,
        table_start_index=1,
        table_end_index=10,
        row_count=len(entries) + 1,
        entries=entries,
    )


def _make_source_balloons(count: int, text_prefix: str = "你好") -> str:
    return "\n\n".join(f"[#{i}] {text_prefix}{i}" for i in range(1, count + 1))


def _make_translated_block(
    ids: list[int],
    src_prefix: str = "你好",
    th_prefix: str = "สวัสดี",
    part2_rows: list[str] | None = None,
    part3_notes: list[str] | None = None,
) -> str:
    pairs = [
        f"[#{i}] {src_prefix}{i}\n[#{i}] {th_prefix}{i}"
        for i in ids
    ]
    part2 = "\n".join(
        [
            "| จีน | ไทยที่เสนอ | ประเภท | ตอน-บอลลูนที่เจอ | ความมั่นใจ | ตัวเลือกอื่น |",
            "| --- | --- | --- | --- | --- | --- |",
            *part2_rows,
        ]
    ) if part2_rows else "ไม่มี"
    part3 = "\n".join(part3_notes) if part3_notes else "ไม่มี"
    return (
        "ส่วนที่ 1 คำแปล\n"
        + "\n\n".join(pairs)
        + "\n\nส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\n"
        + part2
        + "\n\nส่วนที่ 3 บันทึกข้อสงสัย\n"
        + part3
    )


class TestReferenceTabSlicing(unittest.TestCase):
    def test_translate_chapter_only_injects_latest_max_ref_chapters(self) -> None:
        engine = _make_engine()
        engine._generate.return_value = _make_translated_block([1])
        ref_tabs = {f"ตอน {i}": f"เนื้อหาตอน {i}" for i in range(1, 16)}

        engine.translate_chapter(
            source_text="[#1] 你好1",
            chapter_num="16",
            glossary=_make_glossary(),
            reference_tabs=ref_tabs,
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
            max_ref_chapters=5,
        )

        prompt = engine._generate.call_args.kwargs["contents"]
        for i in range(1, 11):
            self.assertNotIn(f"ตัวอย่างสำนวน: ตอน {i} ", prompt)
        for i in range(11, 16):
            self.assertIn(f"ตัวอย่างสำนวน: ตอน {i}", prompt)

    def test_default_max_ref_chapters_is_two(self) -> None:
        engine = _make_engine()
        engine._generate.return_value = _make_translated_block([1])
        ref_tabs = {f"ตอน {i}": f"เนื้อหาตอน {i}" for i in range(1, 15)}

        engine.translate_chapter(
            source_text="[#1] 你好1",
            chapter_num="15",
            glossary=_make_glossary(),
            reference_tabs=ref_tabs,
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
        )

        prompt = engine._generate.call_args.kwargs["contents"]
        for i in range(1, 13):
            self.assertNotIn(f"ตัวอย่างสำนวน: ตอน {i} ", prompt)
            self.assertNotIn(f"ตัวอย่างสำนวน: ตอน {i} ---", prompt)
        for i in range(13, 15):
            self.assertIn(f"ตัวอย่างสำนวน: ตอน {i} ---", prompt)

    def test_max_ref_chapters_zero_or_negative_injects_no_ref_tabs(self) -> None:
        engine = _make_engine()
        engine._generate.return_value = _make_translated_block([1])
        ref_tabs = {f"ตอน {i}": f"เนื้อหาตอน {i}" for i in range(1, 5)}

        for val in (0, -1):
            engine._generate.reset_mock()
            engine.translate_chapter(
                source_text="[#1] 你好1",
                chapter_num="15",
                glossary=_make_glossary(),
                reference_tabs=ref_tabs,
                rolling_context=RollingContext(doc_id="d1"),
                mode="modern",
                max_ref_chapters=val,
            )
            prompt = engine._generate.call_args.kwargs["contents"]
            self.assertNotIn("ตัวอย่างสำนวน:", prompt)

    def test_auto_mode_scans_up_to_ten_tabs_while_prompt_injects_two(self) -> None:
        engine = _make_engine()
        engine._generate.return_value = _make_translated_block([1])
        ref_tabs = {f"ตอน {i}": f"เนื้อหาตอน {i}" for i in range(1, 15)}

        with patch("tools.translator.engine.detect_style_mode", return_value=("modern", {"chapters_scanned": 10, "wuxia": 0, "modern": 0})) as mock_detect:
            engine.translate_chapter(
                source_text="[#1] 你好1",
                chapter_num="15",
                glossary=_make_glossary(),
                reference_tabs=ref_tabs,
                rolling_context=RollingContext(doc_id="d1"),
                mode="auto",
            )

        self.assertEqual(mock_detect.call_args.kwargs["max_chapters"], 10)
        self.assertEqual(list(mock_detect.call_args.kwargs["reference_tabs"].keys()), [f"ตอน {i}" for i in range(5, 15)])

        prompt = engine._generate.call_args.kwargs["contents"]
        for i in range(1, 13):
            self.assertNotIn(f"ตัวอย่างสำนวน: ตอน {i} ---", prompt)
        for i in range(13, 15):
            self.assertIn(f"ตัวอย่างสำนวน: ตอน {i} ---", prompt)


class TestBalloonParsingAndAdaptiveBatching(unittest.TestCase):
    def test_parse_source_balloons_ordered_and_multiline(self) -> None:
        src = "[#1] 第一行\n第二行\n\n[#2] 你好\n\n[#3] 再见"
        balloons = parse_source_balloons(src)
        self.assertEqual(
            balloons,
            [
                ("[#1]", "[#1] 第一行\n第二行"),
                ("[#2]", "[#2] 你好"),
                ("[#3]", "[#3] 再见"),
            ],
        )

    def test_parse_source_balloons_empty_when_no_ids(self) -> None:
        self.assertEqual(parse_source_balloons("plain text without balloon ids"), [])

    def test_single_shot_when_count_lte_batch_size(self) -> None:
        engine = _make_engine()
        engine._generate.return_value = _make_translated_block([1, 2, 3])
        out = engine.translate_chapter(
            source_text=_make_source_balloons(3),
            chapter_num="10",
            glossary=_make_glossary(),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
            batch_size=3,
        )
        self.assertEqual(engine._generate.call_count, 1)
        self.assertIn("[#3] สวัสดี3", out)

    def test_single_shot_when_no_balloon_ids(self) -> None:
        engine = _make_engine()
        engine._generate.return_value = "แปลแล้ว"
        out = engine.translate_chapter(
            source_text="ไม่มีเลขบอลลูนเลย",
            chapter_num="10",
            glossary=_make_glossary(),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
            batch_size=2,
        )
        self.assertEqual(engine._generate.call_count, 1)
        self.assertEqual(out, "แปลแล้ว")

    def test_multi_batch_splits_injects_rolling_tail_and_merges_three_parts(self) -> None:
        engine = _make_engine()
        batch1_out = _make_translated_block(
            [1, 2, 3],
            th_prefix="คำแปลหนึ่ง_",
            part2_rows=[
                "| 星界门 | ประตูแดนดารา | สถานที่ | 10-#1 | สูง | - |",
                "| 灵气 | ปราณวิญญาณ | ศัพท์ | 10-#2 | สูง | - |",
            ],
            part3_notes=["- [#2] OCR อาจเพี้ยน"],
        )
        batch2_out = _make_translated_block(
            [4, 5],
            th_prefix="คำแปลสอง_",
            part2_rows=[
                "| 灵气 | ปราณวิญญาณ | ศัพท์ | 10-#4 | สูง | - |",
                "| 暗影步 | ก้าวเงา | ท่า | 10-#5 | กลาง | - |",
            ],
            part3_notes=["- [#5] เดาสีหน้าจากบริบท"],
        )
        engine._generate.side_effect = [batch1_out, batch2_out]

        result = engine.translate_chapter(
            source_text=_make_source_balloons(5),
            chapter_num="10",
            glossary=_make_glossary(),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1", summary="สรุปตอน 9"),
            mode="modern",
            batch_size=3,
            tail_size=2,
        )

        self.assertEqual(engine._generate.call_count, 2)
        second_prompt = engine._generate.call_args_list[1].kwargs["contents"]
        self.assertNotIn("[#1] คำแปลหนึ่ง_1", second_prompt)
        self.assertIn("[#2] คำแปลหนึ่ง_2", second_prompt)
        self.assertIn("[#3] คำแปลหนึ่ง_3", second_prompt)
        self.assertIn("[#4] 你好4", second_prompt)
        self.assertNotIn("[#1] 你好1", second_prompt.split("=== ต้นฉบับที่ต้องแปล")[1])

        self.assertIn("ส่วนที่ 1 คำแปล", result)
        self.assertIn("[#1] คำแปลหนึ่ง_1", result)
        self.assertIn("[#5] คำแปลสอง_5", result)
        self.assertIn("ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้", result)
        self.assertEqual(result.count("| 灵气 |"), 1)
        self.assertIn("| 星界门 |", result)
        self.assertIn("| 暗影步 |", result)
        self.assertIn("ส่วนที่ 3 บันทึกข้อสงสัย", result)
        self.assertIn("[#2] OCR อาจเพี้ยน", result)
        self.assertIn("[#5] เดาสีหน้าจากบริบท", result)


class TestDeterministicQAGateAndRetry(unittest.TestCase):
    def test_validate_batch_translation_detects_missing_cjk_and_glossary(self) -> None:
        locked = [
            GlossaryEntry(source="江浩", thai="เจียงฮ่าว", category="ชื่อคน", status="ล็อกแล้ว", note=""),
            GlossaryEntry(source="OK", thai="OK", category="ศัพท์", status="ล็อกแล้ว", note=""),
        ]
        output = (
            "ส่วนที่ 1 คำแปล\n"
            "[#1] 江浩你好\n"
            "[#1] สวัสดี 你好\n\n"
            "[#2] 我很好\n"
            "[#2] ฉันสบายดี\n\n"
            "ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\nไม่มี\n\n"
            "ส่วนที่ 3 บันทึกข้อสงสัย\nไม่มี"
        )
        qa = validate_batch_translation(["[#1]", "[#2]", "[#3]"], output, locked)
        self.assertIsInstance(qa, BatchQAResult)
        self.assertEqual(qa.missing_ids, ["[#3]"])
        self.assertEqual(len(qa.cjk_leaks), 1)
        self.assertIn("[#1]", qa.cjk_leaks[0])
        self.assertEqual(len(qa.glossary_mismatches), 1)
        self.assertIn("江浩", qa.glossary_mismatches[0])
        self.assertIn("เจียงฮ่าว", qa.glossary_mismatches[0])

    def test_validate_batch_translation_allows_preserved_glossary_cjk(self) -> None:
        locked = [
            GlossaryEntry(source="雷霆", thai="雷霆", category="ชื่อคน", status="ล็อกแล้ว", note=""),
        ]
        output = (
            "ส่วนที่ 1 คำแปล\n"
            "[#1] 雷霆来了\n"
            "[#1] 雷霆 มาแล้ว\n\n"
            "ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\nไม่มี\n\n"
            "ส่วนที่ 3 บันทึกข้อสงสัย\nไม่มี"
        )
        qa = validate_batch_translation(["[#1]"], output, locked)
        self.assertEqual(qa.missing_ids, [])
        self.assertEqual(qa.cjk_leaks, [])
        self.assertEqual(qa.glossary_mismatches, [])

    def test_retry_only_failed_batch_with_missing_id_reminder(self) -> None:
        engine = _make_engine()
        b1_ok = _make_translated_block([1, 2])
        b2_missing = _make_translated_block([3])
        b2_fixed = _make_translated_block([3, 4])
        engine._generate.side_effect = [b1_ok, b2_missing, b2_fixed]

        out = engine.translate_chapter(
            source_text=_make_source_balloons(4),
            chapter_num="11",
            glossary=_make_glossary(),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
            batch_size=2,
            batch_max_retries=2,
        )

        self.assertEqual(engine._generate.call_count, 3)
        retry_prompt = engine._generate.call_args_list[2].kwargs["contents"]
        self.assertIn("[#4]", retry_prompt)
        self.assertIn("[#3] สวัสดี3", out)
        self.assertIn("[#4] สวัสดี4", out)
        self.assertNotIn("QA", out)

    def test_exhausted_retries_appends_warnings_to_part3(self) -> None:
        engine = _make_engine()
        locked = [("江浩", "เจียงฮ่าว", "ชื่อคน")]
        bad = (
            "ส่วนที่ 1 คำแปล\n"
            "[#1] 江浩你好\n"
            "[#1] อาฮ่าว 你好\n\n"
            "ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\nไม่มี\n\n"
            "ส่วนที่ 3 บันทึกข้อสงสัย\nไม่มี"
        )
        engine._generate.side_effect = [bad, bad, bad]

        out = engine.translate_chapter(
            source_text="[#1] 江浩你好\n\n[#2] 再见",
            chapter_num="12",
            glossary=_make_glossary(locked=locked),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
            batch_size=10,
            batch_max_retries=2,
        )

        self.assertEqual(engine._generate.call_count, 3)
        self.assertIn("ส่วนที่ 1 คำแปล", out)
        self.assertIn("ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้", out)
        part3 = out.split("ส่วนที่ 3 บันทึกข้อสงสัย", 1)[1]
        self.assertIn("[#2]", part3)
        self.assertIn("CJK", part3)
        self.assertIn("江浩", part3)


class TestPass2PolishAndTemperature(unittest.TestCase):
    def test_pass2_polish_runs_and_uses_per_pass_temperatures(self) -> None:
        engine = _make_engine()
        pass1 = _make_translated_block([1, 2], th_prefix="รอบหนึ่ง_")
        pass2 = (
            "ส่วนที่ 1 คำแปล\n"
            "[#1] 你好1\n"
            "[#1] ขัดเกลา_1\n\n"
            "[#2] 你好2\n"
            "[#2] ขัดเกลา_2"
        )
        engine._generate.side_effect = [pass1, pass2]

        out = engine.translate_chapter(
            source_text=_make_source_balloons(2),
            chapter_num="20",
            glossary=_make_glossary(locked=[("你好", "สวัสดี", "ศัพท์")]),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
            characters_profile="| ตัวเอก | ชาย | ผม | ครับ | พูดสั้นกระชับ |",
            passes=2,
            translate_temperature=0.25,
            polish_temperature=0.45,
        )

        self.assertEqual(engine._generate.call_count, 2)
        self.assertEqual(engine._generate.call_args_list[0].kwargs["temperature"], 0.25)
        self.assertEqual(engine._generate.call_args_list[1].kwargs["temperature"], 0.45)
        polish_prompt = engine._generate.call_args_list[1].kwargs["contents"]
        self.assertIn("ตัวเอก", polish_prompt)
        self.assertIn("你好 => สวัสดี", polish_prompt)
        self.assertIn("[#1] ขัดเกลา_1", out)
        self.assertIn("[#2] ขัดเกลา_2", out)
        self.assertIn("ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้", out)
        self.assertIn("ส่วนที่ 3 บันทึกข้อสงสัย", out)

    def test_pass2_fallback_to_pass1_when_ids_dropped(self) -> None:
        engine = _make_engine()
        pass1 = _make_translated_block([1, 2], th_prefix="รอบหนึ่ง_")
        pass2_broken = "ส่วนที่ 1 คำแปล\n[#1] 你好1\n[#1] ขัดเกลา_1"
        engine._generate.side_effect = [pass1, pass2_broken]

        out = engine.translate_chapter(
            source_text=_make_source_balloons(2),
            chapter_num="21",
            glossary=_make_glossary(),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
            passes=2,
        )

        self.assertIn("[#1] รอบหนึ่ง_1", out)
        self.assertIn("[#2] รอบหนึ่ง_2", out)
        self.assertNotIn("ขัดเกลา_1", out)
        self.assertIn("[#2]", out.split("ส่วนที่ 3 บันทึกข้อสงสัย", 1)[1])

    def test_antigravity_cli_never_receives_temperature_flag(self) -> None:
        engine = GeminiTranslatorEngine.__new__(GeminiTranslatorEngine)
        engine.provider = "antigravity"
        engine.model = "fake-agy-model"
        engine.effort = None
        engine.retry_delay_step_seconds = 0.0
        engine.max_retries = 0
        engine.sleep_fn = lambda _: None
        engine.client = None

        ndjson_stdout = json.dumps(
            {"event": "result", "result": {"status": "SUCCESS", "response": "ok"}}
        ) + "\n"
        fake_proc = subprocess.CompletedProcess(
            args=["agy"], returncode=0, stdout=ndjson_stdout, stderr=""
        )
        with (
            patch("tools.translator.engine.shutil.which", return_value="agy"),
            patch("tools.translator.engine.subprocess.run", return_value=fake_proc) as mock_run,
        ):
            result = engine._generate(
                contents="hello",
                system_instruction="sys",
                temperature=0.4,
            )

        self.assertEqual(result, "ok")
        cmd = mock_run.call_args.args[0]
        self.assertFalse(any("--temperature" in part for part in cmd))
        self.assertNotIn("--dangerously-skip-permissions", cmd)

    def test_antigravity_stream_json_stdin_large_prompt_no_tempfile(self) -> None:
        engine = _make_engine(provider="antigravity")
        large_contents = "ก" * 20000
        ndjson_stdout = "\n".join(
            [
                json.dumps({"event": "init", "session_id": "s1"}),
                json.dumps({"event": "step_update", "step": 1}),
                json.dumps({"event": "result", "result": {"status": "SUCCESS", "response": "แปลเสร็จ"}}),
            ]
        ) + "\n"
        fake_proc = subprocess.CompletedProcess(
            args=["agy"], returncode=0, stdout=ndjson_stdout, stderr=""
        )
        with (
            patch("tools.translator.engine.shutil.which", return_value="agy"),
            patch("tools.translator.engine.subprocess.run", return_value=fake_proc) as mock_run,
        ):
            result = engine._generate_via_antigravity(
                contents=large_contents,
                system_instruction="sys-rule",
            )

        self.assertEqual(result, "แปลเสร็จ")
        cmd = mock_run.call_args.args[0]
        self.assertEqual(cmd[1], "--no-server")
        self.assertNotIn("--server", cmd)
        self.assertEqual(cmd[cmd.index("--input-format") + 1], "stream-json")
        self.assertEqual(cmd[cmd.index("--output-format") + 1], "stream-json")
        self.assertEqual(cmd[-2:], ["--print", ""])
        self.assertNotIn("--dangerously-skip-permissions", cmd)
        self.assertFalse(any("--temperature" in part for part in cmd))

        stdin_payload = mock_run.call_args.kwargs["input"]
        self.assertTrue(stdin_payload.endswith("\n"))
        parsed_in = json.loads(stdin_payload.strip())
        self.assertEqual(parsed_in["event"], "user")
        self.assertIn("sys-rule", parsed_in["message"]["content"])
        self.assertIn(large_contents, parsed_in["message"]["content"])

    def test_antigravity_stream_json_parses_json_response_after_events(self) -> None:
        engine = _make_engine(provider="antigravity")
        ndjson_stdout = "\n".join(
            [
                json.dumps({"event": "init"}),
                json.dumps({"event": "step_update", "text": "thinking"}),
                json.dumps(
                    {
                        "event": "result",
                        "result": {"status": "SUCCESS", "response": '```json\n[{"source": "A", "thai": "ก"}]\n```'},
                    }
                ),
            ]
        ) + "\n"
        fake_proc = subprocess.CompletedProcess(
            args=["agy"], returncode=0, stdout=ndjson_stdout, stderr=""
        )
        with (
            patch("tools.translator.engine.shutil.which", return_value="agy"),
            patch("tools.translator.engine.subprocess.run", return_value=fake_proc),
        ):
            result = engine._generate_via_antigravity(
                contents="extract",
                system_instruction="sys",
                response_mime_type="application/json",
            )

        self.assertIn('"source": "A"', result)

    def test_antigravity_stream_json_retries_on_error_status_and_missing_result(self) -> None:
        sleeps: list[float] = []
        engine = GeminiTranslatorEngine.__new__(GeminiTranslatorEngine)
        engine.provider = "antigravity"
        engine.model = "fake-agy-model"
        engine.effort = None
        engine.retry_delay_step_seconds = 10.0
        engine.max_retries = 3
        engine.sleep_fn = sleeps.append
        engine.client = None

        err_stdout = json.dumps({"event": "result", "result": {"status": "ERROR", "error": "boom"}}) + "\n"
        missing_stdout = json.dumps({"event": "init"}) + "\n"
        ok_stdout = json.dumps({"event": "result", "result": {"status": "SUCCESS", "response": "recovered"}}) + "\n"

        responses = [
            subprocess.CompletedProcess(["agy"], returncode=0, stdout=err_stdout, stderr=""),
            subprocess.CompletedProcess(["agy"], returncode=0, stdout=missing_stdout, stderr=""),
            subprocess.CompletedProcess(["agy"], returncode=0, stdout=ok_stdout, stderr=""),
        ]
        with (
            patch("tools.translator.engine.shutil.which", return_value="agy"),
            patch("tools.translator.engine.subprocess.run", side_effect=responses),
        ):
            result = engine._generate_via_antigravity(contents="hi", system_instruction="sys")

        self.assertEqual(result, "recovered")
        self.assertEqual(sleeps, [10.0, 20.0])

    def test_antigravity_stream_json_hardens_malformed_result_non_str_response_and_errors_replace(self) -> None:
        sleeps: list[float] = []
        engine = GeminiTranslatorEngine.__new__(GeminiTranslatorEngine)
        engine.provider = "antigravity"
        engine.model = "fake-agy-model"
        engine.effort = None
        engine.retry_delay_step_seconds = 5.0
        engine.max_retries = 3
        engine.sleep_fn = sleeps.append
        engine.client = None

        non_dict_result = json.dumps({"event": "result", "result": "not-a-dict"}) + "\n"
        non_str_response = json.dumps({"event": "result", "result": {"status": "SUCCESS", "response": {"ok": True}}}) + "\n"
        ok_stdout = json.dumps({"event": "result", "result": {"status": "SUCCESS", "response": "clean"}}) + "\n"

        responses = [
            subprocess.CompletedProcess(["agy"], returncode=0, stdout=non_dict_result, stderr=""),
            subprocess.CompletedProcess(["agy"], returncode=0, stdout=non_str_response, stderr=""),
            subprocess.CompletedProcess(["agy"], returncode=0, stdout=ok_stdout, stderr=""),
        ]
        with (
            patch("tools.translator.engine.shutil.which", return_value="agy"),
            patch("tools.translator.engine.subprocess.run", side_effect=responses) as mock_run,
        ):
            result = engine._generate_via_antigravity(contents="hi\ud800", system_instruction="sys")

        self.assertEqual(result, "clean")
        self.assertEqual(sleeps, [5.0, 10.0])
        for call in mock_run.call_args_list:
            self.assertEqual(call.kwargs["errors"], "replace")

    def test_extraction_methods_keep_fixed_temperatures(self) -> None:
        engine = _make_engine()
        engine._generate.return_value = "[]"
        engine.extract_glossary_from_references({"ตอน 1": "text"})
        self.assertEqual(engine._generate.call_args.kwargs["temperature"], 0.1)


class TestCliFlagsForwarding(unittest.TestCase):
    def test_cli_forwards_batch_size_passes_and_temperatures(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            src_file = tmp / "55.txt"
            src_file.write_text("[#1] 原文\n", encoding="utf-8")
            out_dir = tmp / "out"

            gws = MagicMock()
            gws.read_glossary.return_value = _make_glossary(locked=[("a", "ก", "ศัพท์")])
            gws.read_reference_tabs.return_value = {}

            engine = _make_engine()
            setattr(engine, "translate_chapter", MagicMock(return_value=_make_translated_block([1])))
            setattr(engine, "update_rolling_summary", MagicMock(return_value="สรุป"))

            with (
                patch.object(cli, "GoogleWorkspaceClient", return_value=gws),
                patch.object(cli, "GeminiTranslatorEngine", return_value=engine),
                patch.object(cli, "load_context", return_value=RollingContext(doc_id="doc1")),
                patch.object(cli, "save_context", return_value=tmp / "state.json"),
            ):
                rc = cli.main(
                    [
                        "--doc-url",
                        "doc1",
                        "--input",
                        str(src_file),
                        "--chapter-num",
                        "55",
                        "--mode",
                        "modern",
                        "--batch-size",
                        "40",
                        "--passes",
                        "2",
                        "--translate-temp",
                        "0.15",
                        "--polish-temp",
                        "0.5",
                        "--output-dir",
                        str(out_dir),
                        "--no-upload",
                    ]
                )

        self.assertEqual(rc, 0)
        kwargs = engine.translate_chapter.call_args.kwargs
        self.assertEqual(kwargs["batch_size"], 40)
        self.assertEqual(kwargs["passes"], 2)
        self.assertEqual(kwargs["translate_temperature"], 0.15)
        self.assertEqual(kwargs["polish_temperature"], 0.5)


class TestRound1ReviewRegressions(unittest.TestCase):
    def test_retry_keeps_best_attempt(self) -> None:
        engine = _make_engine()
        b1_ok = _make_translated_block([1, 2, 3], th_prefix="หนึ่ง_")
        b2_partial = _make_translated_block([4, 5], th_prefix="สอง_")
        b2_worse = _make_translated_block([4], th_prefix="แย่_")
        b2_empty = ""
        engine._generate.side_effect = [b1_ok, b2_partial, b2_worse, b2_empty]

        out = engine.translate_chapter(
            source_text=_make_source_balloons(6),
            chapter_num="30",
            glossary=_make_glossary(),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
            batch_size=3,
            tail_size=2,
            batch_max_retries=2,
        )

        self.assertIn("[#4] สอง_4", out)
        self.assertIn("[#5] สอง_5", out)
        self.assertNotIn("แย่_4", out)

    def test_three_batches_preserve_previous_non_empty_rolling_tail(self) -> None:
        engine = _make_engine()
        b1_ok = _make_translated_block([1, 2], th_prefix="หนึ่ง_")
        b2_empty = "ส่วนที่ 1 คำแปล\n\nส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\nไม่มี\n\nส่วนที่ 3 บันทึกข้อสงสัย\nไม่มี"
        b3_ok = _make_translated_block([5], th_prefix="สาม_")
        engine._generate.side_effect = [b1_ok, b2_empty, b2_empty, b2_empty, b3_ok]

        engine.translate_chapter(
            source_text=_make_source_balloons(5),
            chapter_num="31",
            glossary=_make_glossary(),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
            batch_size=2,
            tail_size=2,
            batch_max_retries=2,
        )

        batch3_prompt = engine._generate.call_args_list[-1].kwargs["contents"]
        self.assertIn("[#1] หนึ่ง_1", batch3_prompt)
        self.assertIn("[#2] หนึ่ง_2", batch3_prompt)

    def test_pass2_empty_fallback_on_no_id_chapter(self) -> None:
        engine = _make_engine()
        engine._generate.side_effect = ["แปลแล้วนะ", "   "]

        out = engine.translate_chapter(
            source_text="plain text without ids",
            chapter_num="32",
            glossary=_make_glossary(),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
            passes=2,
        )

        self.assertIn("แปลแล้วนะ", out)
        self.assertIn("empty output", out)

    def test_pass2_repairs_single_line_output_with_pass1_sources(self) -> None:
        engine = _make_engine()
        pass1 = _make_translated_block([1, 2], th_prefix="รอบหนึ่ง_")
        pass2_single_line = "ส่วนที่ 1 คำแปล\n[#1] อาฮ่าวสวัสดี\n\n[#2] บ๊ายบาย"
        engine._generate.side_effect = [pass1, pass2_single_line]

        out = engine.translate_chapter(
            source_text=_make_source_balloons(2),
            chapter_num="33",
            glossary=_make_glossary(),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
            passes=2,
        )

        self.assertIn("[#1] 你好1\n[#1] อาฮ่าวสวัสดี", out)
        self.assertIn("[#2] 你好2\n[#2] บ๊ายบาย", out)
        self.assertEqual(parse_paired_balloons(out), [("你好1", "อาฮ่าวสวัสดี"), ("你好2", "บ๊ายบาย")])
        self.assertNotIn("lost paired source line", out.split("ส่วนที่ 3 บันทึกข้อสงสัย", 1)[1])

    def test_pass2_falls_back_when_thai_line_drops_id_prefix(self) -> None:
        engine = _make_engine()
        pass1 = _make_translated_block([1, 2], src_prefix="江浩", th_prefix="รอบหนึ่ง_")
        pass2_unprefixed = (
            "ส่วนที่ 1 คำแปล\n"
            "[#1] 江浩1\n"
            "เจียงฮ่าวหนึ่ง\n\n"
            "[#2] เจียงฮ่าวสอง\n"
            "ยินดีที่ได้รู้จัก"
        )
        engine._generate.side_effect = [pass1, pass2_unprefixed]

        out = engine.translate_chapter(
            source_text=_make_source_balloons(2, text_prefix="江浩"),
            chapter_num="36",
            glossary=_make_glossary(),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
            passes=2,
        )

        self.assertIn("[#1] รอบหนึ่ง_1", out)
        self.assertIn("[#2] รอบหนึ่ง_2", out)
        self.assertEqual(len(parse_paired_balloons(out)), 2)
        self.assertIn("lost paired source line", out.split("ส่วนที่ 3 บันทึกข้อสงสัย", 1)[1])

    def test_pass2_strips_stale_pass1_qa_warnings_when_fixed(self) -> None:
        engine = _make_engine()
        pass1 = (
            "ส่วนที่ 1 คำแปล\n"
            "[#1] 你好\n"
            "[#1] สวัสดี 你好\n\n"
            "ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\nไม่มี\n\n"
            "ส่วนที่ 3 บันทึกข้อสงสัย\n- [#1] หมายเหตุจากผู้แปล"
        )
        pass2 = (
            "ส่วนที่ 1 คำแปล\n"
            "[#1] 你好\n"
            "[#1] สวัสดี"
        )
        engine._generate.side_effect = [pass1, pass2]

        out = engine.translate_chapter(
            source_text="[#1] 你好",
            chapter_num="34",
            glossary=_make_glossary(),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
            passes=2,
        )

        part3 = out.split("ส่วนที่ 3 บันทึกข้อสงสัย", 1)[1]
        self.assertIn("หมายเหตุจากผู้แปล", part3)
        self.assertNotIn("[QA]", part3)
        self.assertNotIn("CJK leak", part3)

    def test_validate_glossary_variants_case_thai_mn_and_scoped_cjk(self) -> None:
        locked = [
            GlossaryEntry(source="江浩/阿浩", thai="เจียงฮ่าว/อาฮ่าว", category="ชื่อคน", status="ล็อกแล้ว", note=""),
            GlossaryEntry(source="老大", thai="ลูกพี่/หัวหน้า", category="คำเรียก", status="ล็อกแล้ว", note=""),
            GlossaryEntry(source="Shadow", thai="เงา", category="สกิล", status="ล็อกแล้ว", note=""),
            GlossaryEntry(source="太", thai="ไท", category="ชื่อคน", status="ล็อกแล้ว", note=""),
            GlossaryEntry(source="雷霆", thai="ท่าน雷霆", category="ชื่อคน", status="ล็อกแล้ว", note=""),
            GlossaryEntry(source="神", thai="神", category="ศัพท์", status="ล็อกแล้ว", note=""),
        ]
        output = (
            "ส่วนที่ 1 คำแปล\n"
            "[#1] 江浩你好\n"
            "[#1] สวัสดีคนแปลกหน้า\n\n"
            "[#2] 老大来了\n"
            "[#2] ลูกพี่ มาแล้ว\n\n"
            "[#3] shadow comes\n"
            "[#3] เขามาแล้ว\n\n"
            "[#4] 太\n"
            "[#4] ไท่\n\n"
            "[#5] 雷霆来了\n"
            "[#5] ท่าน雷霆 มาแล้ว\n\n"
            "[#6] 普通人\n"
            "[#6] คนธรรมดา 神\n\n"
            "[#7] 你好\n"
            "[#7] สวัสดี。\n\n"
            "[#8] 人\n"
            "[#8] คน 𠮷"
        )
        qa = validate_batch_translation(
            [f"[#{i}]" for i in range(1, 9)],
            output,
            locked,
        )
        self.assertEqual(qa.missing_ids, [])
        mismatch_text = "\n".join(qa.glossary_mismatches)
        self.assertIn("[#1]: '江浩/阿浩'", mismatch_text)
        self.assertNotIn("[#2]:", mismatch_text)
        self.assertIn("[#3]: 'Shadow'", mismatch_text)
        self.assertIn("[#4]: '太'", mismatch_text)
        self.assertNotIn("[#5]:", mismatch_text)

        cjk_text = "\n".join(qa.cjk_leaks)
        self.assertNotIn("[#5]:", cjk_text)
        self.assertIn("[#6]: 神", cjk_text)
        self.assertIn("[#7]: 。", cjk_text)
        self.assertIn("[#8]: 𠮷", cjk_text)

    def test_validate_duplicate_ids_counted_via_counter(self) -> None:
        output = "ส่วนที่ 1 คำแปล\n[#1] 你好\n[#1] สวัสดี"
        qa = validate_batch_translation(["[#1]", "[#1]"], output, [])
        self.assertEqual(qa.missing_ids, ["[#1]"])

    def test_non_numeric_indented_ids_multiline_source_and_continuation_lines(self) -> None:
        balloons = parse_source_balloons("[#1a] 你好\n\n[#2-1] 世界")
        self.assertEqual(
            balloons,
            [("[#1a]", "[#1a] 你好"), ("[#2-1]", "[#2-1] 世界")],
        )

        locked = [GlossaryEntry(source="江浩", thai="เจียงฮ่าว", category="ชื่อคน", status="ล็อกแล้ว", note="")]
        output = (
            "ส่วนที่ 1 คำแปล\n"
            "[#1] 江浩你好\n"
            "[#1] สวัสดี\n"
            "โลก 你好\n\n"
            "[#2] 你好\n"
            "[#2] 世界\n"
            "[#2] สวัสดีโลก\n\n"
            "  [#3] 江浩\n"
            "  [#3] เจียงฮ่าว"
        )
        qa = validate_batch_translation(["[#1]", "[#2]", "[#3]"], output, locked)
        self.assertEqual(qa.missing_ids, [])
        self.assertEqual(qa.cjk_leaks, ["[#1]: 你好"])
        self.assertEqual(qa.glossary_mismatches, ["[#1]: '江浩' should be 'เจียงฮ่าว'"])

    def test_batching_preserves_preamble_and_inter_balloon_markers(self) -> None:
        engine = _make_engine()
        engine._generate.side_effect = [
            _make_translated_block([1, 2]),
            _make_translated_block([3]),
        ]
        src = "=== Page 1 ===\n\n[#1] 一\n\n--- Page 2 ---\n\n[#2] 二\n\n[#3] 三"
        engine.translate_chapter(
            source_text=src,
            chapter_num="35",
            glossary=_make_glossary(),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
            batch_size=2,
        )
        batch1_prompt = engine._generate.call_args_list[0].kwargs["contents"]
        self.assertIn("=== Page 1 ===", batch1_prompt)
        self.assertIn("--- Page 2 ---", batch1_prompt)

    def test_split_output_parts_handles_reordered_part3_and_anchored_part1_and_case_insensitive_dedup(self) -> None:
        swapped = (
            "[#1] a\nส่วนที่ 1 คือบทแรก\n\n"
            "ส่วนที่ 3 บันทึกข้อสงสัย\n- important note\n\n"
            "ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\n"
            "| Alpha | อัลฟา | ศัพท์ | 1-#1 | สูง | - |"
        )
        p1, p2, p3 = _split_output_parts(swapped)
        self.assertIn("ส่วนที่ 1 คือบทแรก", p1)
        self.assertIn("Alpha", p2)
        self.assertIn("important note", p3)

        merged = _merge_batch_outputs([
            _make_translated_block([1], part2_rows=["| Alpha | อัลฟา | ศัพท์ | 1-#1 | สูง | - |"]),
            _make_translated_block([2], part2_rows=["| alpha | อัลฟา | ศัพท์ | 1-#2 | สูง | - |"]),
        ])
        self.assertEqual(merged.lower().count("| alpha |"), 1)


class TestTranslatorInfoLogging(unittest.TestCase):
    def test_configure_translator_logging_sets_info_without_duplicate_handlers(self) -> None:
        pkg_logger = logging.getLogger("tools.translator")
        orig_handlers = list(pkg_logger.handlers)
        orig_level = pkg_logger.level
        orig_propagate = pkg_logger.propagate
        orig_stdout = cli.sys.stdout
        try:
            pkg_logger.handlers.clear()
            buf1 = io.StringIO()
            buf2 = io.StringIO()
            cli.sys.stdout = buf1
            cli.configure_translator_logging()
            first_count = len(pkg_logger.handlers)
            cli.sys.stdout = buf2
            cli.configure_translator_logging()

            self.assertEqual(pkg_logger.level, logging.INFO)
            self.assertFalse(pkg_logger.propagate)
            self.assertEqual(first_count, 1)
            self.assertEqual(len(pkg_logger.handlers), 1)
            self.assertEqual(pkg_logger.handlers[0].formatter._fmt, "%(message)s")
            logging.getLogger("tools.translator.engine").info("redirected-ok")
            self.assertEqual(buf1.getvalue(), "")
            self.assertEqual(buf2.getvalue(), "redirected-ok\n")
        finally:
            cli.sys.stdout = orig_stdout
            pkg_logger.handlers[:] = orig_handlers
            pkg_logger.setLevel(orig_level)
            pkg_logger.propagate = orig_propagate

    def test_translate_chapter_logs_batch_progress_qa_and_pass2_info(self) -> None:
        engine = _make_engine()
        b1_ok = _make_translated_block([1, 2], th_prefix="หนึ่ง_")
        b2_warn = (
            "ส่วนที่ 1 คำแปล\n"
            "[#3] 你好3\n"
            "[#3] สวัสดี 你好\n\n"
            "ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\nไม่มี\n\n"
            "ส่วนที่ 3 บันทึกข้อสงสัย\nไม่มี"
        )
        pass2_ok = (
            "ส่วนที่ 1 คำแปล\n"
            "[#1] 你好1\n"
            "[#1] ขัดเกลา_1\n\n"
            "[#2] 你好2\n"
            "[#2] ขัดเกลา_2\n\n"
            "[#3] 你好3\n"
            "[#3] ขัดเกลา_3"
        )
        engine._generate.side_effect = [b1_ok, b2_warn, pass2_ok]

        with self.assertLogs("tools.translator.engine", level="INFO") as cm:
            engine.translate_chapter(
                source_text=_make_source_balloons(3),
                chapter_num="40",
                glossary=_make_glossary(),
                reference_tabs={},
                rolling_context=RollingContext(doc_id="d1"),
                mode="modern",
                batch_size=2,
                tail_size=1,
                passes=2,
            )

        output = "\n".join(cm.output)
        self.assertIn("Adaptive batching: 3 balloons -> 2 batch(es) (batch_size=2, tail=1)", output)
        self.assertIn("[Batch 1/2] Translating 2 balloon(s) ([#1]..[#2])...", output)
        self.assertIn("[Batch 1/2] QA passed", output)
        self.assertIn("[Batch 2/2] Translating 1 balloon(s) ([#3]..[#3])...", output)
        self.assertIn("[Batch 2/2] QA completed with warnings", output)
        self.assertIn("[Pass 2] Running whole-chapter polish...", output)
        self.assertIn("[Pass 2] Polish complete", output)

    def test_translate_chapter_logs_single_shot_info_with_and_without_ids(self) -> None:
        engine = _make_engine()
        engine._generate.side_effect = [
            _make_translated_block([1, 2]),
            _make_translated_block([1, 2]),
            "แปลแล้ว",
        ]

        with self.assertLogs("tools.translator.engine", level="INFO") as cm_ids:
            engine.translate_chapter(
                source_text=_make_source_balloons(2),
                chapter_num="41",
                glossary=_make_glossary(),
                reference_tabs={},
                rolling_context=RollingContext(doc_id="d1"),
                mode="modern",
                batch_size=5,
            )
        self.assertIn("Single-shot translation: 2 balloon(s) (<= 5)", "\n".join(cm_ids.output))

        with self.assertLogs("tools.translator.engine", level="INFO") as cm_disabled:
            engine.translate_chapter(
                source_text=_make_source_balloons(2),
                chapter_num="41",
                glossary=_make_glossary(),
                reference_tabs={},
                rolling_context=RollingContext(doc_id="d1"),
                mode="modern",
                batch_size=0,
            )
        self.assertIn(
            "Single-shot translation: 2 balloon(s) (batching disabled)",
            "\n".join(cm_disabled.output),
        )

        with self.assertLogs("tools.translator.engine", level="INFO") as cm_no_ids:
            engine.translate_chapter(
                source_text="ไม่มีเลขบอลลูนเลย",
                chapter_num="42",
                glossary=_make_glossary(),
                reference_tabs={},
                rolling_context=RollingContext(doc_id="d1"),
                mode="modern",
                batch_size=5,
            )
        self.assertIn("Single-shot translation (no [#id] markers)", "\n".join(cm_no_ids.output))


    def test_antigravity_uses_no_server_and_never_server_flag(self) -> None:
        engine = _make_engine(provider="antigravity")
        ok_stdout = json.dumps(
            {"event": "result", "result": {"status": "SUCCESS", "response": "ok"}}
        ) + "\n"
        fake_proc = subprocess.CompletedProcess(
            args=["agy"], returncode=0, stdout=ok_stdout, stderr=""
        )
        with (
            patch("tools.translator.engine.shutil.which", return_value="agy"),
            patch("tools.translator.engine.subprocess.run", return_value=fake_proc) as mock_run,
        ):
            res = engine._generate_via_antigravity(contents="hi", system_instruction="sys")

        self.assertEqual(res, "ok")
        self.assertEqual(mock_run.call_count, 1)
        cmd = mock_run.call_args.args[0]
        self.assertEqual(cmd[:2], ["agy", "--no-server"])
        self.assertNotIn("--server", cmd)
        self.assertEqual(cmd[cmd.index("--input-format") + 1], "stream-json")
        self.assertEqual(cmd[cmd.index("--output-format") + 1], "stream-json")
        self.assertEqual(cmd[-2:], ["--print", ""])


class TestSingleLineRepairAndEnOcrWiring(unittest.TestCase):
    def test_repair_single_line_output_pairs_single_line_and_keeps_paired_unchanged(self) -> None:
        balloons = [("[#1]", "[#1] 江浩你好"), ("[#2]", "[#2] 第一行\n第二行")]
        single_line = (
            "ส่วนที่ 1 คำแปล\n"
            "[#1] เจียงฮ่าวสวัสดี\n\n"
            "[#2] บรรทัดหนึ่งสอง\n\n"
            "ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\nไม่มี\n\n"
            "ส่วนที่ 3 บันทึกข้อสงสัย\nไม่มี"
        )
        repaired = _repair_single_line_output(single_line, balloons)
        self.assertIn("[#1] 江浩你好\n[#1] เจียงฮ่าวสวัสดี", repaired)
        self.assertIn("[#2] 第一行 第二行\n[#2] บรรทัดหนึ่งสอง", repaired)
        self.assertEqual(
            parse_paired_balloons(repaired),
            [("江浩你好", "เจียงฮ่าวสวัสดี"), ("第一行 第二行", "บรรทัดหนึ่งสอง")],
        )

        already_paired = _make_translated_block([1, 2])
        self.assertEqual(
            _repair_single_line_output(already_paired, [("[#1]", "[#1] 你好1"), ("[#2]", "[#2] 你好2")]),
            already_paired,
        )

    def test_translate_chapter_repairs_single_line_before_qa_and_glossary_check(self) -> None:
        engine = _make_engine()
        locked = [("江浩", "เจียงฮ่าว", "ชื่อคน")]
        single_line_out = (
            "ส่วนที่ 1 คำแปล\n"
            "[#1] อาฮ่าวสวัสดี\n\n"
            "[#2] ลาก่อน\n\n"
            "ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\nไม่มี\n\n"
            "ส่วนที่ 3 บันทึกข้อสงสัย\nไม่มี"
        )
        engine._generate.return_value = single_line_out

        out = engine.translate_chapter(
            source_text="[#1] 江浩你好\n\n[#2] 再见",
            chapter_num="50",
            glossary=_make_glossary(locked=locked),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="modern",
        )

        self.assertIn("[#1] 江浩你好\n[#1] อาฮ่าวสวัสดี", out)
        self.assertIn("[#2] 再见\n[#2] ลาก่อน", out)
        part3 = out.split("ส่วนที่ 3 บันทึกข้อสงสัย", 1)[1]
        self.assertIn("Glossary mismatch", part3)
        self.assertIn("江浩", part3)

    def test_translate_chapter_runs_en_ocr_cleaner_with_glossary_md_and_can_disable(self) -> None:
        engine = _make_engine()
        engine._generate.return_value = (
            "ส่วนที่ 1 คำแปล\n"
            "[#2] โซวอลพูดกับข้า\n\n"
            "ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\nไม่มี\n\n"
            "ส่วนที่ 3 บันทึกข้อสงสัย\nไม่มี"
        )
        en_source = "[#1] ASURASCANS.COM\n\n[#2] SOWOL SPOKE TOMY HEART IN THISFOUL-SMELLINGMARTIALWORLD."
        glossary_md = "| Source | Thai |\n| --- | --- |\n| SOWOL | โซวอล |\n"

        out = engine.translate_chapter(
            source_text=en_source,
            chapter_num="51",
            glossary=_make_glossary(),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="wuxia",
            glossary_md=glossary_md,
        )

        sent_prompt = engine._generate.call_args.kwargs["contents"]
        self.assertNotIn("ASURASCANS.COM", sent_prompt)
        self.assertIn("SOWOL SPOKE TO MY HEART IN THIS FOUL-SMELLING MARTIAL WORLD.", sent_prompt)
        self.assertIn("[#2] SOWOL SPOKE TO MY HEART IN THIS FOUL-SMELLING MARTIAL WORLD.\n[#2] โซวอลพูดกับข้า", out)

        engine._generate.reset_mock()
        engine._generate.return_value = (
            "ส่วนที่ 1 คำแปล\n"
            "[#1] ลายน้ำ\n\n"
            "[#2] โซวอลพูดกับข้า\n\n"
            "ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\nไม่มี\n\n"
            "ส่วนที่ 3 บันทึกข้อสงสัย\nไม่มี"
        )
        engine.translate_chapter(
            source_text=en_source,
            chapter_num="51",
            glossary=_make_glossary(),
            reference_tabs={},
            rolling_context=RollingContext(doc_id="d1"),
            mode="wuxia",
            clean_en_ocr=False,
        )
        raw_prompt = engine._generate.call_args.kwargs["contents"]
        self.assertIn("ASURASCANS.COM", raw_prompt)
        self.assertIn("THISFOUL-SMELLINGMARTIALWORLD", raw_prompt)

    def test_repair_single_line_handles_wrapped_lines_and_preamble_header(self) -> None:
        balloons = [("[#1]", "[#1] 你好1"), ("[#2]", "[#2] 你好2")]
        wrapped_with_preamble = (
            "โอเคครับ แปลให้แล้ว\n"
            "ส่วนที่ 1 คำแปล\n"
            "[#1] สวัสดีชาวโลก\n"
            "บรรทัดที่สอง\n\n"
            "[#2] ลาก่อน\n\n"
            "ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\nไม่มี\n\n"
            "ส่วนที่ 3 บันทึกข้อสงสัย\nไม่มี"
        )
        repaired = _repair_single_line_output(wrapped_with_preamble, balloons)
        self.assertTrue(repaired.startswith("ส่วนที่ 1 คำแปล\n"))
        self.assertIn("[#1] 你好1\n[#1] สวัสดีชาวโลก\nบรรทัดที่สอง", repaired)
        self.assertIn("[#2] 你好2\n[#2] ลาก่อน", repaired)

    def test_validate_batch_skips_glossary_mismatch_for_unreadable_balloon(self) -> None:
        locked = [GlossaryEntry(source="SOWOL", thai="โซวอล", category="ชื่อคน", status="ล็อกแล้ว", note="")]
        repaired = _repair_single_line_output(
            "ส่วนที่ 1 คำแปล\n[#1] ดึงคำไม่สำเร็จ ให้ตรวจทานด้วยตนเอง\n\nส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\nไม่มี\n\nส่วนที่ 3 บันทึกข้อสงสัย\nไม่มี",
            [("[#1]", "[#1] SOWOL Hello")],
        )
        qa = validate_batch_translation(["[#1]"], repaired, locked)
        self.assertEqual(qa.missing_ids, [])
        self.assertEqual(qa.glossary_mismatches, [])
        self.assertEqual(qa.cjk_leaks, [])


if __name__ == "__main__":
    unittest.main()
