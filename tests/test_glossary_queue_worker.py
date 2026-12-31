"""Unit tests for AGY linear retry, --glossary-only CLI, and hardened local_worker."""

from __future__ import annotations

import json
import logging
import subprocess
import tempfile
import threading
import unittest
import urllib.error
from logging.handlers import RotatingFileHandler
from pathlib import Path
from unittest.mock import MagicMock, patch

from tools.translator import cli, engine as engine_mod, local_worker
from tools.translator.engine import DEFAULT_AGY_MODEL, GeminiTranslatorEngine
from tools.translator.gdocs_client import GlossaryData, GlossaryEntry


def _make_agy_engine(
    model: str | None = None,
    effort: str | None = None,
    retry_delay_step_seconds: float = 30.0,
    max_retries: int | None = 3,
    sleep_fn=None,
) -> GeminiTranslatorEngine:
    return GeminiTranslatorEngine(
        provider="antigravity",
        model=model,
        effort=effort,
        retry_delay_step_seconds=retry_delay_step_seconds,
        max_retries=max_retries,
        sleep_fn=sleep_fn or (lambda _s: None),
    )


class TestExtractGlossaryFromReferences(unittest.TestCase):
    def test_no_name_error_and_caps_at_10_latest_tabs(self) -> None:
        eng = _make_agy_engine()
        captured_contents: list[str] = []

        def fake_generate(contents, system_instruction, response_mime_type=None, temperature=0.3):
            captured_contents.append(contents)
            return json.dumps(
                [
                    {
                        "source": "星辰剑",
                        "thai": "กระบี่ดารา",
                        "category": "อาวุธ",
                        "status": "รอยืนยัน",
                        "note": "ตอน 12",
                    }
                ]
            )

        setattr(eng, "_generate", fake_generate)
        tabs = {f"ตอน {i}": f"content-{i}" for i in range(1, 16)}

        entries = eng.extract_glossary_from_references(tabs)

        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0].source, "星辰剑")
        self.assertEqual(entries[0].thai, "กระบี่ดารา")
        prompt = captured_contents[0]
        # Chapters 1..5 dropped; chapters 6..15 kept in order.
        self.assertNotIn("=== ตอน 5 ===", prompt)
        self.assertIn("=== ตอน 6 ===", prompt)
        self.assertIn("=== ตอน 15 ===", prompt)
        self.assertLess(prompt.index("=== ตอน 6 ==="), prompt.index("=== ตอน 15 ==="))

    def test_empty_reference_tabs_returns_empty_without_llm_call(self) -> None:
        eng = _make_agy_engine()
        mock_gen = MagicMock()
        setattr(eng, "_generate", mock_gen)
        self.assertEqual(eng.extract_glossary_from_references({}), [])
        mock_gen.assert_not_called()


class TestAgyGenerateNoFallbackLinearRetry(unittest.TestCase):
    def test_missing_agy_binary_fails_fast(self) -> None:
        sleeps: list[float] = []
        eng = _make_agy_engine(max_retries=3, sleep_fn=sleeps.append)
        with patch("tools.translator.engine.shutil.which", return_value=None):
            with self.assertRaises(RuntimeError) as ctx:
                eng._generate_via_antigravity("hi", "sys")
        self.assertIn("not found", str(ctx.exception))
        self.assertEqual(sleeps, [])

    def test_no_fallback_model_and_linear_backoff_on_nonzero_exit(self) -> None:
        sleeps: list[float] = []
        seen_cmds: list[list[str]] = []
        eng = _make_agy_engine(effort="high", max_retries=3, sleep_fn=sleeps.append)

        def fake_run(cmd, input=None, text=True, capture_output=True, encoding="utf-8", errors="replace", timeout=None):
            seen_cmds.append(list(cmd))
            self.assertEqual(timeout, 600)
            return subprocess.CompletedProcess(cmd, returncode=1, stdout="", stderr="rate limited")

        with (
            patch("tools.translator.engine.shutil.which", return_value="/usr/bin/agy"),
            patch("tools.translator.engine.subprocess.run", side_effect=fake_run),
        ):
            with self.assertRaises(RuntimeError):
                eng._generate_via_antigravity("hello", "system")

        # 1 initial attempt + 3 retries = 4 total calls; sleeps = [30, 60, 90]
        self.assertEqual(len(seen_cmds), 4)
        self.assertEqual(sleeps, [30.0, 60.0, 90.0])
        for cmd in seen_cmds:
            model_idx = cmd.index("--model")
            self.assertEqual(cmd[model_idx + 1], DEFAULT_AGY_MODEL)
            self.assertIn("--print-timeout", cmd)
            self.assertEqual(cmd[cmd.index("--print-timeout") + 1], "540s")
            self.assertIn("--effort", cmd)
            self.assertEqual(cmd[cmd.index("--effort") + 1], "high")
            self.assertNotIn("gemini-4-hydrogen-low", cmd)

    def test_retries_on_timeout_empty_and_invalid_json_then_succeeds(self) -> None:
        sleeps: list[float] = []
        eng = _make_agy_engine(max_retries=5, sleep_fn=sleeps.append)
        responses = [
            subprocess.TimeoutExpired(cmd="agy", timeout=600),
            subprocess.CompletedProcess(
                ["agy"],
                returncode=0,
                stdout='{"event": "result", "result": {"status": "SUCCESS", "response": "   \\n  "}}\n',
                stderr="",
            ),
            subprocess.CompletedProcess(
                ["agy"],
                returncode=0,
                stdout='{"event": "result", "result": {"status": "SUCCESS", "response": "not-json"}}\n',
                stderr="",
            ),
            subprocess.CompletedProcess(
                ["agy"],
                returncode=0,
                stdout='{"event": "result", "result": {"status": "SUCCESS", "response": "```json\\n{\\"ok\\": true}\\n```"}}\n',
                stderr="",
            ),
        ]

        with (
            patch("tools.translator.engine.shutil.which", return_value="/usr/bin/agy"),
            patch("tools.translator.engine.subprocess.run", side_effect=responses),
        ):
            out = eng._generate_via_antigravity("hello", "system", response_mime_type="application/json")

        self.assertEqual(sleeps, [30.0, 60.0, 90.0])
        self.assertIn('"ok": true', out)

    def test_default_max_retries_is_none_and_step_is_30(self) -> None:
        eng = GeminiTranslatorEngine(provider="antigravity")
        self.assertIsNone(eng.max_retries)
        self.assertEqual(eng.retry_delay_step_seconds, 30.0)
        self.assertEqual(eng.model, DEFAULT_AGY_MODEL)
        self.assertFalse(hasattr(engine_mod, "DEFAULT_AGY_FALLBACK_MODEL"))


class TestSelectGlossaryTargetTabs(unittest.TestCase):
    def test_keeps_submitted_older_chapter_and_caps_at_10(self) -> None:
        tabs = {f"ตอน {i}": f"txt-{i}" for i in range(1, 16)}
        selected = cli.select_glossary_target_tabs(tabs, chapter_num="3", max_chapters=10)
        self.assertEqual(len(selected), 10)
        self.assertIn("ตอน 3", selected)
        # Latest 9 tabs: 7..15
        self.assertIn("ตอน 7", selected)
        self.assertNotIn("ตอน 6", selected)
        self.assertIn("ตอน 15", selected)
        keys = list(selected.keys())
        self.assertEqual(keys[0], "ตอน 3")
        self.assertEqual(keys[-1], "ตอน 15")

    def test_latest_10_returned_when_submitted_chapter_already_in_window(self) -> None:
        tabs = {f"ตอน {i}": f"txt-{i}" for i in range(1, 16)}
        selected = cli.select_glossary_target_tabs(tabs, chapter_num="14", max_chapters=10)
        self.assertEqual(list(selected.keys()), [f"ตอน {i}" for i in range(6, 16)])


class TestCliGlossaryOnly(unittest.TestCase):
    def test_glossary_only_requires_only_doc_url_and_passes_effort(self) -> None:
        gws = MagicMock()
        gws.read_glossary.return_value = GlossaryData(
            tab_id="t0", has_table=False, table_start_index=0, table_end_index=0, row_count=0, entries=[]
        )
        gws.read_reference_tabs.return_value = {}
        eng = MagicMock()

        with (
            patch.object(cli, "GoogleWorkspaceClient", return_value=gws),
            patch.object(cli, "GeminiTranslatorEngine", return_value=eng) as eng_cls,
        ):
            rc = cli.main(
                [
                    "--glossary-only",
                    "--doc-url",
                    "doc-xyz",
                    "--provider",
                    "antigravity",
                    "--effort",
                    "medium",
                ]
            )

        self.assertEqual(rc, 0)
        eng_cls.assert_called_once_with(model=None, provider="antigravity", effort="medium")
        eng.extract_glossary_from_references.assert_not_called()

    def test_glossary_only_extracts_reconciles_appends_and_syncs_md(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            session_dir = Path(tmpdir) / "session"
            session_dir.mkdir(parents=True, exist_ok=True)

            existing_pending = GlossaryEntry(
                source="魔力回音",
                thai="เสียงสะท้อนเวท",
                category="สกิล",
                status="รอยืนยัน",
                note="10-#1",
                row_index=1,
            )
            initial = GlossaryData(
                tab_id="t0",
                has_table=True,
                table_start_index=2,
                table_end_index=20,
                row_count=2,
                entries=[existing_pending],
            )
            after_entry = GlossaryEntry(
                source="星界门",
                thai="ประตูแดนดารา",
                category="สถานที่",
                status="รอยืนยัน",
                note="ตอน 12",
                row_index=2,
            )
            updated = GlossaryData(
                tab_id="t0",
                has_table=True,
                table_start_index=2,
                table_end_index=30,
                row_count=3,
                entries=[existing_pending, after_entry],
            )
            ref_tabs = {f"ตอน {i}": f"[#1] 普通\n[#1] ทั่วไป\n" for i in range(1, 13)}

            gws = MagicMock()
            gws.drive = MagicMock()
            gws.read_glossary.side_effect = [initial, updated]
            gws.read_reference_tabs.return_value = ref_tabs
            gws.update_glossary_rows.return_value = 0
            gws.append_glossary_rows.return_value = 1

            eng = MagicMock()
            eng.extract_glossary_from_references.return_value = [
                GlossaryEntry(
                    source="星界门",
                    thai="ประตูแดนดารา",
                    category="สถานที่",
                    status="รอยืนยัน",
                    note="ตอน 12",
                )
            ]
            eng.extract_reviewed_thai_terms.return_value = {}

            with (
                patch.object(cli, "GoogleWorkspaceClient", return_value=gws),
                patch.object(cli, "GeminiTranslatorEngine", return_value=eng),
                patch.object(cli, "pull_session", return_value=session_dir) as mock_pull,
                patch.object(cli, "push_and_clean_session", return_value=["glossary.md"]) as mock_push,
            ):
                rc = cli.main(
                    [
                        "--glossary-only",
                        "--doc-url",
                        "doc123",
                        "--chapter-num",
                        "2",
                        "--session-slug",
                        "manga-42",
                    ]
                )

            self.assertEqual(rc, 0)
            selected_arg = eng.extract_glossary_from_references.call_args.args[0]
            self.assertEqual(len(selected_arg), 10)
            self.assertIn("ตอน 2", selected_arg)
            gws.append_glossary_rows.assert_called_once()
            appended = gws.append_glossary_rows.call_args.args[1]
            self.assertEqual([e.source for e in appended], ["星界门"])
            self.assertEqual(gws.read_glossary.call_count, 2)
            mock_pull.assert_called_once()
            mock_push.assert_called_once()
            glossary_md = (session_dir / "glossary.md").read_text(encoding="utf-8")
            self.assertIn("星界门", glossary_md)


class TestLocalWorkerHelpers(unittest.TestCase):
    def test_fetch_data_version_top_level_nested_and_failure(self) -> None:
        with patch.object(local_worker, "post_gas", return_value={"status": "success", "version": "42"}):
            self.assertEqual(local_worker.fetch_data_version(), "42")
        with patch.object(local_worker, "post_gas", return_value={"status": "success", "data": {"version": 77}}):
            self.assertEqual(local_worker.fetch_data_version(), "77")
        with patch.object(local_worker, "post_gas", return_value={"status": "error"}):
            self.assertIsNone(local_worker.fetch_data_version())
        with patch.object(local_worker, "post_gas", side_effect=RuntimeError("network down")):
            self.assertIsNone(local_worker.fetch_data_version())

    def test_fetch_pending_jobs_single_call_parses_glossary_and_translate(self) -> None:
        payload = {
            "status": "success",
            "data": {
                "manga": [
                    {
                        "mangaid": "M1",
                        "manganame": "Test Manga",
                        "translationdocurl": "https://docs.google.com/document/d/DOC123456789/edit",
                    },
                    {
                        "mangaid": "M2",
                        "manganame": "No Doc Manga",
                        "translationdocurl": "",
                    },
                ],
                "queue": [
                    {
                        "queueid": "Q1",
                        "mangaid": "M1",
                        "chapter": "ตอน 12",
                        "glossarystatus": "รออัปเดต",
                        "ocrstatus": "เสร็จแล้ว",
                        "worklink": "",
                    },
                    {
                        # Ignored for glossary because doc_url is missing
                        "queueid": "Q2",
                        "mangaid": "M2",
                        "chapter": "5",
                        "glossarystatus": "รออัปเดต",
                        "ocrstatus": "รอแปล",
                        "worklink": "https://drive.google.com/drive/folders/FOLDER123456789",
                    },
                ],
            },
        }
        with patch.object(local_worker, "post_gas", return_value=payload) as mock_post:
            g_items, t_items = local_worker.fetch_pending_jobs()

        mock_post.assert_called_once()
        self.assertEqual(len(g_items), 1)
        self.assertEqual(g_items[0]["queue_id"], "Q1")
        self.assertEqual(g_items[0]["chapter"], "12")
        self.assertEqual(g_items[0]["session_slug"], "manga-M1")

        self.assertEqual(len(t_items), 1)
        self.assertEqual(t_items[0]["queue_id"], "Q2")
        self.assertEqual(t_items[0]["folder_id"], "FOLDER123456789")

    def test_fetch_pending_jobs_skips_already_translated_or_done_for_translate_keeps_glossary(self) -> None:
        payload = {
            "status": "success",
            "data": {
                "manga": [
                    {
                        "mangaid": "M1",
                        "manganame": "Test Manga",
                        "translationdocurl": "https://docs.google.com/document/d/DOC123456789/edit",
                    },
                ],
                "queue": [
                    {
                        "queueid": "Q1",
                        "mangaid": "M1",
                        "chapter": "1",
                        "glossarystatus": "รออัปเดต",
                        "ocrstatus": "รอแปล",
                        "translatestatus": "เสร็จแล้ว",
                        "worklink": "https://drive.google.com/drive/folders/FOLDER111111111",
                    },
                    {
                        "queueid": "Q2",
                        "mangaid": "M1",
                        "chapter": "2",
                        "glossarystatus": "รออัปเดต",
                        "ocrstatus": "รอแปล",
                        "poststatus": "เสร็จแล้ว",
                        "worklink": "https://drive.google.com/drive/folders/FOLDER222222222",
                    },
                    {
                        "queueid": "Q3",
                        "mangaid": "M1",
                        "chapter": "3",
                        "ocrstatus": "รอแปล",
                        "typesetstatus": "DONE",
                        "worklink": "https://drive.google.com/drive/folders/FOLDER333333333",
                    },
                    {
                        "queueid": "Q4",
                        "mangaid": "M1",
                        "chapter": "4",
                        "ocrstatus": "รอแปล",
                        "publishstatus": " Done ",
                        "worklink": "https://drive.google.com/drive/folders/FOLDER444444444",
                    },
                    {
                        "queueid": "Q5",
                        "mangaid": "M1",
                        "chapter": "5",
                        "ocrstatus": "รอแปล",
                        "translatestatus": "รอเริ่ม",
                        "worklink": "https://drive.google.com/drive/folders/FOLDER555555555",
                    },
                ],
            },
        }
        with patch.object(local_worker, "post_gas", return_value=payload):
            g_items, t_items = local_worker.fetch_pending_jobs()

        self.assertEqual([it["queue_id"] for it in g_items], ["Q1", "Q2"])
        self.assertEqual([it["queue_id"] for it in t_items], ["Q5"])

        # Legacy pending mode also excludes items with downstream done statuses.
        legacy_payload = {
            "status": "success",
            "data": {
                "manga": payload["data"]["manga"],
                "queue": [
                    {
                        "queueid": "QL1",
                        "mangaid": "M1",
                        "chapter": "6",
                        "ocrstatus": "เสร็จแล้ว",
                        "translatestatus": "รอเริ่ม",
                        "poststatus": "done",
                        "worklink": "https://drive.google.com/drive/folders/FOLDER666666666",
                    },
                    {
                        "queueid": "QL2",
                        "mangaid": "M1",
                        "chapter": "7",
                        "ocrstatus": "เสร็จแล้ว",
                        "translatestatus": "รอเริ่ม",
                        "worklink": "https://drive.google.com/drive/folders/FOLDER777777777",
                    },
                ],
            },
        }
        with patch.object(local_worker, "post_gas", return_value=legacy_payload):
            _, legacy_t_items = local_worker.fetch_pending_jobs(legacy_pending=True)

        self.assertEqual([it["queue_id"] for it in legacy_t_items], ["QL2"])

    def test_process_one_glossary_item_success_and_failure_revert(self) -> None:
        item = {
            "queue_id": "Q9",
            "manga_id": "M1",
            "manga_name": "Hero",
            "chapter": "88",
            "doc_url": "https://docs.google.com/document/d/DOC999/edit",
            "session_slug": "manga-M1",
        }
        status_calls: list[tuple[str, str, str]] = []

        def fake_update(qid, status, gas_url=None, passcode=None, step="ocr"):
            status_calls.append((qid, step, status))
            return True

        with (
            patch.object(local_worker, "update_extract_status", side_effect=fake_update),
            patch.object(local_worker.subprocess, "run", return_value=subprocess.CompletedProcess([], 0)) as mock_run,
        ):
            ok, rc = local_worker.process_one_glossary_item(item, provider="antigravity")

        self.assertTrue(ok)
        self.assertEqual(rc, 0)
        self.assertEqual(status_calls, [("Q9", "glossary", "กำลังอัปเดต"), ("Q9", "glossary", "เสร็จแล้ว")])
        cmd = mock_run.call_args.args[0]
        self.assertIn("--glossary-only", cmd)
        self.assertIn("--doc-url", cmd)
        self.assertIn("--chapter-num", cmd)
        self.assertIn("--session-slug", cmd)

        status_calls.clear()
        with (
            patch.object(local_worker, "update_extract_status", side_effect=fake_update),
            patch.object(local_worker.subprocess, "run", return_value=subprocess.CompletedProcess([], 2)),
        ):
            ok, rc = local_worker.process_one_glossary_item(item, provider="antigravity")

        self.assertFalse(ok)
        self.assertEqual(rc, 2)
        self.assertEqual(status_calls, [("Q9", "glossary", "กำลังอัปเดต"), ("Q9", "glossary", "รออัปเดต")])

    def test_retry_tracker_cooldown_exhaustion_and_reset(self) -> None:
        now = [1000.0]
        tracker = local_worker.RetryTracker(cooldowns=(300, 900, 1800), max_retries=3, clock=lambda: now[0])

        self.assertTrue(tracker.can_attempt("glossary", "Q1"))
        # Failure 1 -> 300s
        self.assertEqual(tracker.record_failure("glossary", "Q1"), (1, 300.0))
        self.assertFalse(tracker.can_attempt("glossary", "Q1"))
        now[0] += 299.0
        self.assertFalse(tracker.can_attempt("glossary", "Q1"))
        now[0] += 1.0
        self.assertTrue(tracker.can_attempt("glossary", "Q1"))
        # Failure 2 -> 900s
        self.assertEqual(tracker.record_failure("glossary", "Q1"), (2, 900.0))
        now[0] += 900.0
        self.assertTrue(tracker.can_attempt("glossary", "Q1"))
        # Failure 3 -> 1800s
        self.assertEqual(tracker.record_failure("glossary", "Q1"), (3, 1800.0))
        now[0] += 1800.0
        self.assertTrue(tracker.can_attempt("glossary", "Q1"))
        # Failure 4 -> exhausted
        self.assertEqual(tracker.record_failure("glossary", "Q1"), (4, None))
        now[0] += 99999.0
        self.assertFalse(tracker.can_attempt("glossary", "Q1"))
        # Independent key unaffected
        self.assertTrue(tracker.can_attempt("translate", "Q1"))
        # Reset on success
        tracker.record_success("glossary", "Q1")
        self.assertTrue(tracker.can_attempt("glossary", "Q1"))

    def test_lease_heartbeat_renews_and_stops_on_lease_loss_or_stop(self) -> None:
        calls: list[str] = []
        done = threading.Event()

        def fake_claim(worker_id, ttl_seconds, gas_url, passcode):
            calls.append(worker_id)
            if len(calls) >= 2:
                done.set()
                return False, "other-worker", "2099-01-01T00:00:00Z", 500
            return True, worker_id, "2099-01-01T00:00:00Z", ttl_seconds

        hb = local_worker.LeaseHeartbeat(
            worker_id="w1",
            lease_ttl=900,
            interval_seconds=0.02,
            claim_fn=fake_claim,
        )
        hb.start()
        self.assertTrue(done.wait(timeout=2.0))
        hb.stop(timeout=2.0)
        self.assertTrue(hb.is_lease_lost)
        self.assertGreaterEqual(len(calls), 2)
        self.assertFalse(hb.is_running())

    def test_setup_logging_attaches_rotating_file_handler(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            log_path = Path(tmpdir) / "logs" / "local_worker.log"
            saved_handlers = list(local_worker.logger.handlers)
            local_worker.logger.handlers.clear()
            try:
                log = local_worker.setup_logging(log_path)
                log.info("hello rotating log")
                rotating = [h for h in log.handlers if isinstance(h, RotatingFileHandler)]
                self.assertEqual(len(rotating), 1)
                self.assertEqual(rotating[0].maxBytes, 5 * 1024 * 1024)
                self.assertEqual(rotating[0].backupCount, 3)
                rotating[0].flush()
                self.assertIn("hello rotating log", log_path.read_text(encoding="utf-8"))
                # Calling twice does not duplicate handler
                local_worker.setup_logging(log_path)
                rotating2 = [h for h in log.handlers if isinstance(h, RotatingFileHandler)]
                self.assertEqual(len(rotating2), 1)
            finally:
                for h in list(local_worker.logger.handlers):
                    if isinstance(h, RotatingFileHandler):
                        h.close()
                local_worker.logger.handlers = saved_handlers


class TestLocalWorkerMainLoop(unittest.TestCase):
    def test_glossary_priority_before_translate_and_no_delay_sleep(self) -> None:
        glossary_item = {
            "queue_id": "G1",
            "manga_id": "M1",
            "manga_name": "Alpha",
            "chapter": "10",
            "folder_id": "",
            "doc_url": "https://docs.google.com/document/d/D1/edit",
            "session_slug": "manga-M1",
        }
        translate_item = {
            "queue_id": "T1",
            "manga_id": "M2",
            "manga_name": "Beta",
            "chapter": "11",
            "folder_id": "F1234567890",
            "doc_url": "https://docs.google.com/document/d/D2/edit",
            "session_slug": "manga-M2",
        }
        sleep_calls: list[float] = []
        fetch_count = [0]

        def fake_fetch(**_kwargs):
            fetch_count[0] += 1
            if fetch_count[0] == 1:
                return [glossary_item], [translate_item]
            raise KeyboardInterrupt

        with (
            patch.object(local_worker, "setup_logging"),
            patch.object(local_worker, "fetch_data_version", return_value="1"),
            patch.object(local_worker, "fetch_pending_jobs", side_effect=fake_fetch),
            patch.object(local_worker, "process_one_glossary_item", return_value=(True, 0)) as mock_g,
            patch.object(local_worker, "process_one_item", return_value=(True, 0, False)) as mock_t,
            patch.object(local_worker.time, "sleep", side_effect=sleep_calls.append),
            patch("sys.argv", ["local_worker", "--no-lease", "--delay-seconds", "600"]),
        ):
            local_worker.main()

        mock_g.assert_called_once()
        mock_t.assert_not_called()
        self.assertNotIn(600, sleep_calls)

    def test_translate_failure_skips_delay_sleep(self) -> None:
        translate_item = {
            "queue_id": "T_FAIL",
            "manga_id": "M2",
            "manga_name": "Beta",
            "chapter": "11",
            "folder_id": "F1234567890",
            "doc_url": "https://docs.google.com/document/d/D2/edit",
            "session_slug": "manga-M2",
        }
        sleep_calls: list[float] = []
        fetch_count = [0]

        def fake_fetch(**_kwargs):
            fetch_count[0] += 1
            if fetch_count[0] == 1:
                return [], [translate_item]
            raise KeyboardInterrupt

        with (
            patch.object(local_worker, "setup_logging"),
            patch.object(local_worker, "fetch_data_version", return_value="1"),
            patch.object(local_worker, "fetch_pending_jobs", side_effect=fake_fetch),
            patch.object(local_worker, "process_one_item", return_value=(False, 1, False)) as mock_t,
            patch.object(local_worker.time, "sleep", side_effect=sleep_calls.append),
            patch("sys.argv", ["local_worker", "--no-lease", "--delay-seconds", "600"]),
        ):
            local_worker.main()

        mock_t.assert_called_once()
        self.assertNotIn(600, sleep_calls)
        self.assertEqual(sleep_calls, [])

    def test_data_version_skips_full_poll_when_unchanged_and_fetches_on_change(self) -> None:
        versions = iter(["10", "10", "11"])
        fetch_calls = [0]

        def fake_version(**_kwargs):
            return next(versions)

        def fake_fetch(**_kwargs):
            fetch_calls[0] += 1
            return [], []

        sleeps = [0]

        def fake_sleep(_s):
            sleeps[0] += 1
            if sleeps[0] >= 3:
                raise KeyboardInterrupt

        with (
            patch.object(local_worker, "setup_logging"),
            patch.object(local_worker, "fetch_data_version", side_effect=fake_version),
            patch.object(local_worker, "fetch_pending_jobs", side_effect=fake_fetch),
            patch.object(local_worker.time, "sleep", side_effect=fake_sleep),
            patch("sys.argv", ["local_worker", "--no-lease", "--poll-interval", "30"]),
        ):
            local_worker.main()

        # Call 1 (startup v10) -> full poll #1
        # Call 2 (v10 unchanged) -> skipped!
        # Call 3 (v11 changed) -> full poll #2
        self.assertEqual(fetch_calls[0], 2)

    def test_dry_run_prints_both_glossary_and_translate_items(self) -> None:
        glossary_item = {
            "queue_id": "G1",
            "manga_id": "M1",
            "manga_name": "Alpha",
            "chapter": "10",
            "folder_id": "",
            "doc_url": "doc1",
            "session_slug": "manga-M1",
        }
        translate_item = {
            "queue_id": "T1",
            "manga_id": "M2",
            "manga_name": "Beta",
            "chapter": "11",
            "folder_id": "F1234567890",
            "doc_url": "doc2",
            "session_slug": "manga-M2",
        }
        logged: list[str] = []

        with (
            patch.object(local_worker, "setup_logging"),
            patch.object(local_worker, "_log", side_effect=lambda msg, level=logging.INFO: logged.append(msg)),
            patch.object(local_worker, "fetch_pending_jobs", return_value=([glossary_item], [translate_item])),
            patch("sys.argv", ["local_worker", "--dry-run"]),
        ):
            local_worker.main()

        combined = "\n".join(logged)
        self.assertIn("[GLOSSARY] Queue G1", combined)
        self.assertIn("[TRANSLATE] Queue T1", combined)


class TestAdaptiveDelayAndCooldown(unittest.TestCase):
    @staticmethod
    def _make_item(qid: str, kind: str = "translate") -> dict:
        return {
            "queue_id": qid,
            "manga_id": "M1",
            "manga_name": f"Manga-{qid}",
            "chapter": "1",
            "folder_id": "" if kind == "glossary" else f"F{qid}123456789",
            "doc_url": f"https://docs.google.com/document/d/D{qid}/edit",
            "session_slug": "manga-M1",
        }

    def test_compute_adaptive_delay_seconds_tiers_and_flags(self) -> None:
        # Default base_delay=30, adaptive=True
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(10), 30)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(5), 30)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(4), 30)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(2), 30)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(1), 30)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(0), 30)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(-1), 30)

        # Explicit base_delay=300, adaptive=True
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(10, base_delay_seconds=300), 60)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(5, base_delay_seconds=300), 60)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(4, base_delay_seconds=300), 180)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(2, base_delay_seconds=300), 180)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(1, base_delay_seconds=300), 300)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(0, base_delay_seconds=300), 300)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(-1, base_delay_seconds=300), 300)

        # Custom base_delay=120 caps tiers appropriately
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(5, base_delay_seconds=120), 60)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(3, base_delay_seconds=120), 120)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(1, base_delay_seconds=120), 120)

        # Custom base_delay=45 caps all tiers at 45
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(10, base_delay_seconds=45), 45)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(3, base_delay_seconds=45), 45)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(0, base_delay_seconds=45), 45)

        # base_delay <= 0 always returns 0
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(10, base_delay_seconds=0), 0)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(0, base_delay_seconds=0), 0)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(1, base_delay_seconds=-10), 0)

        # adaptive=False always returns full base_delay_seconds
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(10, base_delay_seconds=300, adaptive=False), 300)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(3, base_delay_seconds=300, adaptive=False), 300)
        self.assertEqual(local_worker.compute_adaptive_delay_seconds(0, base_delay_seconds=300, adaptive=False), 300)

    def test_startup_log_defaults_and_no_adaptive_flag(self) -> None:
        logged: list[str] = []
        with (
            patch.object(local_worker, "setup_logging"),
            patch.object(local_worker, "_log", side_effect=lambda msg, level=logging.INFO: logged.append(msg)),
            patch.object(local_worker, "fetch_pending_jobs", return_value=([], [])),
            patch("sys.argv", ["local_worker", "--dry-run"]),
        ):
            local_worker.main()
        self.assertIn("delay=30s", logged[0])
        self.assertIn("adaptive=ON", logged[0])

        logged.clear()
        with (
            patch.object(local_worker, "setup_logging"),
            patch.object(local_worker, "_log", side_effect=lambda msg, level=logging.INFO: logged.append(msg)),
            patch.object(local_worker, "fetch_pending_jobs", return_value=([], [])),
            patch("sys.argv", ["local_worker", "--dry-run", "--no-adaptive-delay"]),
        ):
            local_worker.main()
        self.assertIn("delay=30s", logged[0])
        self.assertIn("adaptive=OFF", logged[0])

    def test_glossary_runs_immediately_during_active_translate_cooldown(self) -> None:
        t1 = self._make_item("T1")
        t2 = self._make_item("T2")
        g1 = self._make_item("G1", kind="glossary")

        now = [1000.0]
        sleep_calls: list[float] = []
        events: list[str] = []
        fetch_step = [0]

        def fake_fetch(**_kwargs):
            fetch_step[0] += 1
            if fetch_step[0] == 1:
                return [], [t1, t2]
            if fetch_step[0] == 2:
                return [g1], [t2]
            if fetch_step[0] == 3:
                return [], [t2]
            raise KeyboardInterrupt

        def fake_sleep(secs: float) -> None:
            sleep_calls.append(secs)
            now[0] += secs
            if len(sleep_calls) >= 1:
                raise KeyboardInterrupt

        def fake_translate(item, **_kwargs):
            events.append(f"translate:{item['queue_id']}")
            return True, 0, False

        def fake_glossary(item, **_kwargs):
            events.append(f"glossary:{item['queue_id']}")
            return True, 0

        with (
            patch.object(local_worker, "setup_logging"),
            patch.object(local_worker, "fetch_data_version", return_value="1"),
            patch.object(local_worker, "fetch_pending_jobs", side_effect=fake_fetch),
            patch.object(local_worker, "process_one_item", side_effect=fake_translate),
            patch.object(local_worker, "process_one_glossary_item", side_effect=fake_glossary),
            patch.object(local_worker.time, "monotonic", side_effect=lambda: now[0]),
            patch.object(local_worker.time, "sleep", side_effect=fake_sleep),
            patch("sys.argv", ["local_worker", "--no-lease", "--delay-seconds", "300", "--poll-interval", "30"]),
        ):
            local_worker.main()

        self.assertEqual(events, ["translate:T1", "glossary:G1"])
        self.assertEqual(sleep_calls, [30.0])

    def test_cooldown_dynamically_shortens_when_queue_grows_to_five_plus(self) -> None:
        items = [self._make_item(f"T{i}") for i in range(1, 7)]  # T1..T6
        now = [1000.0]
        sleep_calls: list[float] = []
        translated: list[str] = []
        fetch_step = [0]

        def fake_version(**_kwargs):
            # Bump version after step 2 so the worker detects newly queued chapters.
            return "2" if fetch_step[0] >= 2 else "1"

        def fake_fetch(**_kwargs):
            fetch_step[0] += 1
            if fetch_step[0] == 1:
                # remaining_after = 1 -> initial cooldown = 300s (deadline = 1300)
                return [], items[:2]
            if fetch_step[0] == 2:
                # queue still depth 1 at t=1010 -> waits chunk 30s (t -> 1040)
                now[0] = 1010.0
                return [], [items[1]]
            if fetch_step[0] == 3:
                # queue grew to 5 items at t=1040 (version bumped to "2") ->
                # shortened to 60s (deadline = 1060), sleeps 20s (t -> 1060)
                return [], items[1:]
            if fetch_step[0] == 4:
                # GET_DATA_VERSION unchanged ("2") at t=1060, remaining_cd == 0 ->
                # falls through to full poll, clears cooldown, translates T2!
                return [], items[1:]
            raise KeyboardInterrupt

        def fake_sleep(secs: float) -> None:
            sleep_calls.append(secs)
            now[0] += secs

        def fake_translate(item, **_kwargs):
            translated.append(item["queue_id"])
            return True, 0, False

        with (
            patch.object(local_worker, "setup_logging"),
            patch.object(local_worker, "fetch_data_version", side_effect=fake_version),
            patch.object(local_worker, "fetch_pending_jobs", side_effect=fake_fetch),
            patch.object(local_worker, "process_one_item", side_effect=fake_translate),
            patch.object(local_worker.time, "monotonic", side_effect=lambda: now[0]),
            patch.object(local_worker.time, "sleep", side_effect=fake_sleep),
            patch("sys.argv", ["local_worker", "--no-lease", "--delay-seconds", "300", "--poll-interval", "30"]),
        ):
            local_worker.main()

        self.assertEqual(translated, ["T1", "T2"])
        self.assertEqual(sleep_calls, [30.0, 20.0])

    def test_data_version_fast_probe_clamps_sleep_to_cooldown_deadline(self) -> None:
        t1 = self._make_item("T1")
        t2 = self._make_item("T2")
        now = [1000.0]
        sleep_calls: list[float] = []
        translated: list[str] = []
        fetch_step = [0]

        def fake_fetch(**_kwargs):
            fetch_step[0] += 1
            if fetch_step[0] == 1:
                return [], [t1, t2]
            if fetch_step[0] == 2:
                return [], [t2]
            if fetch_step[0] == 3:
                return [], [t2]
            raise KeyboardInterrupt

        def fake_sleep(secs: float) -> None:
            sleep_calls.append(secs)
            now[0] += secs

        def fake_translate(item, **_kwargs):
            translated.append(item["queue_id"])
            return True, 0, False

        with (
            patch.object(local_worker, "setup_logging"),
            patch.object(local_worker, "fetch_data_version", return_value="99"),
            patch.object(local_worker, "fetch_pending_jobs", side_effect=fake_fetch),
            patch.object(local_worker, "process_one_item", side_effect=fake_translate),
            patch.object(local_worker.time, "monotonic", side_effect=lambda: now[0]),
            patch.object(local_worker.time, "sleep", side_effect=fake_sleep),
            patch("sys.argv", ["local_worker", "--no-lease", "--delay-seconds", "45", "--poll-interval", "30"]),
        ):
            local_worker.main()

        # Poll 1: translate T1 (deadline=1045). Poll 2: sleep 30 (t->1030).
        # Fast-probe tick: version unchanged, remaining_cd=15 -> sleep clamped to 15 (t->1045).
        # Next tick: version unchanged, remaining_cd=0 -> falls through, Poll 3 translates T2.
        self.assertEqual(translated, ["T1", "T2"])
        self.assertEqual(sleep_calls, [30.0, 15.0])

    def test_install_worker_startup_defaults_to_fixed_30s(self) -> None:
        script_path = Path(__file__).resolve().parent.parent / "tools" / "translator" / "install_worker_startup.ps1"
        content = script_path.read_text(encoding="utf-8")
        self.assertIn("[int]$DelaySeconds = 30", content)
        self.assertIn("[int]$PollInterval = 30", content)
        self.assertIn("[switch]$AdaptiveDelay", content)
        self.assertIn('if (-not $AdaptiveDelay)', content)
        self.assertIn("--no-adaptive-delay", content)


class _FakeResponse:
    def __init__(self, body: dict) -> None:
        self._raw = json.dumps(body).encode("utf-8")

    def read(self) -> bytes:
        return self._raw

    def __enter__(self) -> "_FakeResponse":
        return self

    def __exit__(self, _exc_type, _exc, _tb) -> bool:
        return False


class TestPostGasRetryAndWorkerGuards(unittest.TestCase):
    def test_post_gas_retries_winerror_10054_and_succeeds_with_backoff(self) -> None:
        sleeps: list[float] = []
        seen_requests: list[urllib.request.Request] = []
        reset_err = urllib.error.URLError(ConnectionResetError(10054, "An existing connection was forcibly closed"))
        outcomes = [reset_err, TimeoutError("timed out"), _FakeResponse({"status": "success"})]

        def fake_urlopen(req, timeout=45):
            seen_requests.append(req)
            self.assertFalse(hasattr(req, "redirect_dict"))
            outcome = outcomes.pop(0)
            if isinstance(outcome, BaseException):
                req.redirect_dict = {"https://script.googleusercontent.com/macros/echo": 1}
                raise outcome
            return outcome

        with patch.object(local_worker.urllib.request, "urlopen", side_effect=fake_urlopen) as mock_open:
            res = local_worker.post_gas(
                "UPDATE_QUEUE_STEP",
                {"queueId": "Q1"},
                max_retries=3,
                backoff_base=1.0,
                sleep_fn=sleeps.append,
            )

        self.assertEqual(res, {"status": "success"})
        self.assertEqual(mock_open.call_count, 3)
        self.assertEqual(len({id(r) for r in seen_requests}), 3)
        self.assertEqual(sleeps, [1.0, 2.0])

    def test_post_gas_retries_http_429_and_5xx_only(self) -> None:
        sleeps: list[float] = []
        err_429 = urllib.error.HTTPError("https://example.com", 429, "Too Many Requests", {}, None)
        err_502 = urllib.error.HTTPError("https://example.com", 502, "Bad Gateway", {}, None)
        with patch.object(
            local_worker.urllib.request,
            "urlopen",
            side_effect=[err_429, err_502, _FakeResponse({"status": "success"})],
        ) as mock_open:
            res = local_worker.post_gas(
                "UPDATE_QUEUE_STEP",
                {"queueId": "Q1"},
                max_retries=3,
                backoff_base=0.5,
                sleep_fn=sleeps.append,
            )

        self.assertEqual(res, {"status": "success"})
        self.assertEqual(mock_open.call_count, 3)
        self.assertEqual(sleeps, [0.5, 1.0])

        for code in (400, 401, 403, 404):
            sleeps.clear()
            err = urllib.error.HTTPError("https://example.com", code, "Client Error", {}, None)
            with patch.object(local_worker.urllib.request, "urlopen", side_effect=err) as mock_open:
                with self.assertRaises(urllib.error.HTTPError) as ctx:
                    local_worker.post_gas(
                        "UPDATE_QUEUE_STEP",
                        {"queueId": "Q1"},
                        max_retries=3,
                        backoff_base=1.0,
                        sleep_fn=sleeps.append,
                    )
            self.assertEqual(ctx.exception.code, code)
            self.assertEqual(mock_open.call_count, 1)
            self.assertEqual(sleeps, [])

    def test_post_gas_raises_after_exhausting_retries(self) -> None:
        sleeps: list[float] = []
        reset_err = urllib.error.URLError(ConnectionResetError(10054, "reset"))
        with patch.object(local_worker.urllib.request, "urlopen", side_effect=reset_err) as mock_open:
            with self.assertRaises(urllib.error.URLError):
                local_worker.post_gas(
                    "UPDATE_QUEUE_STEP",
                    {"queueId": "Q1"},
                    max_retries=2,
                    backoff_base=1.0,
                    sleep_fn=sleeps.append,
                )

        self.assertEqual(mock_open.call_count, 3)
        self.assertEqual(sleeps, [1.0, 2.0])

    def test_process_one_item_catches_update_status_error_on_success_and_skip(self) -> None:
        item = {
            "queue_id": "Q10",
            "manga_id": "M1",
            "manga_name": "Test",
            "chapter": "5",
            "folder_id": "F1234567890",
            "doc_url": "https://docs.google.com/document/d/D10/edit",
            "session_slug": "manga-M1",
        }
        reset_err = urllib.error.URLError(ConnectionResetError(10054, "reset"))
        logged: list[tuple[str, int]] = []

        with (
            patch.object(local_worker, "find_existing_translated_file", return_value=""),
            patch.object(local_worker.subprocess, "run", return_value=subprocess.CompletedProcess([], 0)),
            patch.object(local_worker, "update_extract_status", side_effect=reset_err),
            patch.object(local_worker, "_log", side_effect=lambda msg, level=logging.INFO: logged.append((msg, level))),
        ):
            ok, rc, skipped = local_worker.process_one_item(item)

        self.assertEqual((ok, rc, skipped), (False, 0, False))
        self.assertTrue(any(lvl == logging.WARNING and "10054" in msg for msg, lvl in logged))

        logged.clear()
        with (
            patch.object(local_worker, "find_existing_translated_file", return_value="5 (ชั่วคราว ห้ามใช้ลงคำ).txt"),
            patch.object(local_worker, "update_extract_status", side_effect=reset_err),
            patch.object(local_worker, "_log", side_effect=lambda msg, level=logging.INFO: logged.append((msg, level))),
        ):
            ok, rc, skipped = local_worker.process_one_item(item)

        self.assertEqual((ok, rc, skipped), (False, 0, True))
        self.assertTrue(any(lvl == logging.WARNING and "10054" in msg for msg, lvl in logged))

    def test_process_one_glossary_item_catches_update_status_error_on_success(self) -> None:
        item = {
            "queue_id": "QG1",
            "manga_id": "M1",
            "manga_name": "Test",
            "chapter": "5",
            "doc_url": "https://docs.google.com/document/d/D10/edit",
            "session_slug": "manga-M1",
        }
        reset_err = urllib.error.URLError(ConnectionResetError(10054, "reset"))
        logged: list[tuple[str, int]] = []

        with (
            patch.object(local_worker.subprocess, "run", return_value=subprocess.CompletedProcess([], 0)),
            patch.object(local_worker, "update_extract_status", side_effect=[True, reset_err]),
            patch.object(local_worker, "_log", side_effect=lambda msg, level=logging.INFO: logged.append((msg, level))),
        ):
            ok, rc = local_worker.process_one_glossary_item(item)

        self.assertEqual((ok, rc), (False, 0))
        self.assertTrue(any(lvl == logging.WARNING and "10054" in msg for msg, lvl in logged))

    def test_main_survives_unexpected_worker_exceptions_and_backs_off(self) -> None:
        glossary_item = {
            "queue_id": "G_ERR",
            "manga_id": "M1",
            "manga_name": "Alpha",
            "chapter": "1",
            "folder_id": "",
            "doc_url": "https://docs.google.com/document/d/D1/edit",
            "session_slug": "manga-M1",
        }
        translate_item = {
            "queue_id": "T_ERR",
            "manga_id": "M2",
            "manga_name": "Beta",
            "chapter": "2",
            "folder_id": "F1234567890",
            "doc_url": "https://docs.google.com/document/d/D2/edit",
            "session_slug": "manga-M2",
        }
        now = [1000.0]
        fetch_step = [0]
        sleep_calls: list[float] = []

        def fake_fetch(**_kwargs):
            fetch_step[0] += 1
            if fetch_step[0] <= 3:
                return [glossary_item], [translate_item]
            raise KeyboardInterrupt

        def fake_sleep(secs: float) -> None:
            sleep_calls.append(secs)
            now[0] += secs

        with (
            patch.object(local_worker, "setup_logging"),
            patch.object(local_worker, "fetch_data_version", side_effect=lambda **_k: f"v{len(sleep_calls)}"),
            patch.object(local_worker, "fetch_pending_jobs", side_effect=fake_fetch),
            patch.object(local_worker, "process_one_glossary_item", side_effect=RuntimeError("boom glossary")) as mock_g,
            patch.object(local_worker, "process_one_item", side_effect=RuntimeError("boom translate")) as mock_t,
            patch.object(local_worker.time, "monotonic", side_effect=lambda: now[0]),
            patch.object(local_worker.time, "sleep", side_effect=fake_sleep),
            patch("sys.argv", ["local_worker", "--no-lease", "--delay-seconds", "30"]),
        ):
            local_worker.main()

        self.assertEqual(fetch_step[0], 4)
        self.assertEqual(sleep_calls, [30])
        self.assertEqual(mock_g.call_count, 1)
        self.assertEqual(mock_t.call_count, 1)


if __name__ == "__main__":
    unittest.main()
