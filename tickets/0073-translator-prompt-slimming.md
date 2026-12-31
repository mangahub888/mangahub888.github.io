# 0073 — Translator Reference Chapters Default 10 -> 2 & agy stream-json Single-Turn Stdin

- **Status:** `done`
- **Owner:** `@worker-slim`
- **Created:** 2026-12-31
- **Branch:** `swarm-worker-slim-2a510698`
- **Goal:** (a) Reduce default `max_ref_chapters` in `tools/translator/engine.py` from `10` to `2` for `ตอนอ้างอิง` prompt injection while preserving 10-chapter `detect_style_mode()` scanning and safe `max_ref_chapters <= 0` handling; (b) switch `_generate_via_antigravity()` to `agy` `stream-json` stdin transport so prompts run in a single turn with no temp file or `read_file` loop.
- **Scope & Objective:**
  - `DEFAULT_MAX_REF_CHAPTERS = 2`, slice up to 10 tabs separately for `detect_style_mode(..., max_chapters=10)`, and return `{}` for `recent_ref_tabs` when `max_ref_chapters <= 0`. Do NOT change `[:6000]` per-tab slicing, `glossary_md` injection, session `.md` caps, or prompt wording.
  - Replace temp-file + `--output-format text` + `--dangerously-skip-permissions` in `_generate_via_antigravity()` with `--input-format stream-json --output-format stream-json --print ""` and NDJSON stdin `{"event": "user", "message": {"content": full_prompt}}`; parse the last `event == "result"` line and retry on non-`SUCCESS` status or missing `result`.
- **Blocked by:** None

## Task Slices & Micro-Commit Checklist

- [x] Update `DEFAULT_MAX_REF_CHAPTERS = 2` in `tools/translator/engine.py`.
- [x] Keep `detect_style_mode()` scanning up to latest 10 tabs from `reference_tabs` (`max_chapters=10`) when `mode="auto"` or unset.
- [x] Ensure `max_ref_chapters <= 0` injects 0 reference tabs into the prompt (`{}`).
- [x] Switch `_generate_via_antigravity()` to `stream-json` stdin transport (removed unused `pathlib`/`tempfile` imports, temp file, and `--dangerously-skip-permissions`).
- [x] Update `tests/test_translator_batching_qa.py` for `max_ref_chapters=2`/`0`/`-1`/`auto` and `stream-json` stdin/parsing/retry tests.
- [x] Update existing `subprocess.run` mocks in `tests/test_glossary_queue_worker.py` for `input=` and NDJSON `stream-json` stdout.
- [x] Update `wiki/log.md` entry for Ticket 0073.

## Acceptance Criteria

- `translate_chapter()` injects at most the latest 2 reference tabs by default (`DEFAULT_MAX_REF_CHAPTERS = 2`), while `max_ref_chapters=5` override continues to work and `max_ref_chapters <= 0` injects 0 tabs.
- `mode="auto"` still passes up to the latest 10 reference tabs into `detect_style_mode(..., max_chapters=10)`.
- No changes made to per-tab `[:6000]` slice, `glossary_md` inclusion, session `.md` caps (`synopsis_md[:4000]`, `characters_profile[:6000]`, `glossary_md[:6000]`, `memory_md[-6000:]`), or prompt text/wording.
- `_generate_via_antigravity()` sends the full prompt via NDJSON `stream-json` stdin with `--input-format stream-json --output-format stream-json --print ""`, creates no temp file, passes no `--dangerously-skip-permissions` or `--temperature`, parses the last `result` event, and retries on `status != "SUCCESS"` or missing `result`.
- All translator, gdocs, glossary unit tests and CLI `--help` smoke check pass.

## Resolution / Notes

- Heavy synthetic prompt measurement (10 ref tabs x 6000 Thai chars + 6000-char session `.md` files + 70 locked + 35 pending glossary + 80 balloons):
  - Before (`max_ref_chapters=10`): `sys=15458` + `prompt=263026` = `278484` bytes (`272.0 KiB`)
  - After (`max_ref_chapters=2`): `sys=15458` + `prompt=118522` = `133980` bytes (`130.8 KiB`) — delta `-144504` bytes (`-51.9%`)
- Verification:
  - `test_translator_batching_qa.py`: `35/35 OK` (exit `0`)
  - `test_translator_glossary_wiring.py`: `6/6 OK` (exit `0`)
  - `test_gdocs*.py`: `27/27 OK` (exit `0`)
  - `test_glossary*.py`: `40/40 OK` (exit `0`)
  - `python -m tools.translator.cli --help`: exit `0`
