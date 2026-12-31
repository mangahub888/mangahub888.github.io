# 0072 — Translator INFO Console Logging

- **Status:** `done`
- **Owner:** `@worker-logging`
- **Created:** 2026-12-31
- **Branch:** `swarm-worker-logging-20d1dca4`
- **Goal:** Enable clean `logging.INFO` console output for `tools.translator` in `cli.py` and emit concise progress logs in `engine.py` for adaptive batching, QA gate results, and Pass 2 polish.
- **Scope & Objective:** Add `configure_translator_logging()` in `tools/translator/cli.py`, add concise `logger.info(...)` progress messages in `tools/translator/engine.py`, add unit tests in `tests/test_translator_batching_qa.py`, and record Ticket 0072 in `tickets/` and `wiki/log.md`.
- **Blocked by:** None

## Task Slices & Micro-Commit Checklist

- [x] Add `configure_translator_logging(level: int = logging.INFO) -> None` in `tools/translator/cli.py` and call it at the start of `main()`.
- [x] Emit concise `logger.info(...)` progress messages in `tools/translator/engine.py` `translate_chapter()` and `_run_pass2_polish()`.
- [x] Add unit tests in `tests/test_translator_batching_qa.py` covering `configure_translator_logging()` idempotency and `INFO` log emission for batching, QA pass/warnings, single-shot modes, and Pass 2 polish.
- [x] Append 4-line entry to `wiki/log.md`.

## Acceptance Criteria

- `configure_translator_logging()` configures `tools.translator` (not root/third-party loggers) to `INFO` on `sys.stdout` with format `%(message)s`, sets `propagate = False`, and does not add duplicate handlers on repeated calls.
- `translate_chapter()` emits `INFO` logs for adaptive batching / single-shot (with and without `[#id]` markers), per-batch range, QA pass/warnings, and Pass 2 polish start/completion (only when Pass 2 succeeds).
- Unit tests and CLI help smoke check pass.

## Resolution / Notes

- `test_translator_batching_qa.py`: `30/30 OK` (exit `0`)
- `test_translator_glossary_wiring.py`: `6/6 OK` (exit `0`)
- `python -m tools.translator.cli --help`: exit `0`
- `PYTHONUTF8=0; PYTHONIOENCODING=cp1252` probe: prints emoji/Thai/CJK cleanly (exit `0`)
- Round 1 fixes applied: UTF-8 `sys.stdout.reconfigure` guard, `handler.setStream(sys.stdout)` on repeat calls, and `(batching disabled)` message when `batch_size <= 0`.
