# 0074 — Use Embedded `--no-server` for `agy` Print Mode

- **Status:** `done`
- **Owner:** `@worker-agy-server`
- **Created:** 2026-12-31
- **Branch:** `swarm-worker-agy-server-bed4e728`
- **Goal:** Prevent `agy` CLI cold-start/shared-server race conditions (`invalid model selection: model gemini-4-neon-low is not recognized`) when multiple `agy` calls run back-to-back in `tools/translator/engine.py`.
- **Root Cause (live-verified on `agy 1.6.7`):**
  - `--server` is rejected in non-interactive `--print` mode (`Error: --server is only supported for interactive local sessions`).
  - `agy server start` timed out (>15s) and hit stale `cli-server.lock` / `cli-server.json` PID mismatch races across back-to-back calls.
  - Passing `--no-server` runs an embedded language server per call and succeeded 2/2 back-to-back live calls (`RC=0`, `STATUS=SUCCESS`, `ERR=''`).
- **Scope & Objective:**
  - Add `"--no-server"` immediately after `agy_bin` in `_generate_via_antigravity()`'s command list in `tools/translator/engine.py`, keeping `--input-format stream-json --output-format stream-json --disable-slash-commands --print-timeout 540s [--model ...] [--effort ...] --print ""` and `stdin_payload` unchanged.
  - Add a unit test verifying `--no-server` is passed and `--server` is never passed.
  - Remove the earlier `agy server start` / `--server` warmup code and patches from `engine.py` and test files.
- **Blocked by:** None

## Task Slices & Micro-Commit Checklist

- [x] Replace warmup helper and `--server` logic with `--no-server` in `tools/translator/engine.py`.
- [x] Update `tests/test_translator_batching_qa.py` to remove warmup tests/patches and assert `--no-server` (and never `--server`).
- [x] Remove `_ensure_agy_server_started` patches from `tests/test_glossary_queue_worker.py` (restored clean vs `HEAD`).
- [x] Update `wiki/log.md` entry for Ticket 0074 with the live-verified `--no-server` root cause and fix.

## Acceptance Criteria

- `_generate_via_antigravity()` invokes `[agy_bin, "--no-server", "--input-format", "stream-json", ...]`, never passes `--server`, and preserves the `stream-json` stdin payload and `DEFAULT_MAX_REF_CHAPTERS = 2`.
- All 4 translator/gdocs/glossary test suites and `python -m tools.translator.cli --help` pass.
- `tools/translator/rules.py` and `run_agy_translate.bat` remain untouched/unstaged.

## Resolution / Notes

- Pivoted from `agy server start` + `--server` to `--no-server` after `@interrogator-srv` (#58) and coordinator (#59) live-verified on `agy 1.6.7` that `--server` is rejected in `--print` mode while `--no-server` succeeds back-to-back.
- Verification:
  - `test_translator_batching_qa.py`: `37/37 OK` (exit `0`)
  - `test_translator_glossary_wiring.py`: `6/6 OK` (exit `0`)
  - `test_gdocs*.py`: `27/27 OK` (exit `0`)
  - `test_glossary*.py`: `40/40 OK` (exit `0`)
  - `python -m tools.translator.cli --help`: exit `0`
