# 0016: Persist Locked Mode.md (>=5 Ref Chapters) & Chain gdrive_ocr.yml to Translate -> GAS Notify

**Goal:** Lock detected translation style (`modern`/`wuxia`) into per-title `Mode.md` on Drive once >=5 reference chapters exist, and chain `.github/workflows/gdrive_ocr.yml` so OCR defers GAS completion until translation finishes.
**Scope & Objective:**
- Slice 1: Add `Mode.md` to `SESSION_FILES` in `tools/translator/session.py` with `read_locked_mode` / `write_locked_mode`, and wire into `tools/translator/cli.py` so `Mode.md` is read directly when present or saved automatically when `>= 5` reference chapters are scanned.
- Slice 2: Re-chain `.github/workflows/gdrive_ocr.yml` (`--defer-gas-notify` -> `Auto-Translate` with `--mode auto` & `--session-slug` -> `Notify GAS Completion After Translate`).
**Blocked by:** 0015
**Status:** ready-for-agent

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Add `Mode.md` persistence (`>= 5` ref chapters) in `tools/translator/session.py` and `tools/translator/cli.py`, verified with unit tests (Verify -> `/scrutinize` -> `ship` -> commit)
- [ ] Slice 2: Re-chain `.github/workflows/gdrive_ocr.yml` (OCR `--defer-gas-notify` -> Translate -> GAS Notify), validate YAML (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [ ] `Mode.md` is in `SESSION_FILES`; if present in `session_dir`, `cli.py` uses its mode directly without guessing
- [ ] If `Mode.md` is absent and `>= 5` reference chapters exist, `cli.py` writes `Mode.md` and `push_and_clean_session` uploads it to Drive
- [ ] `.github/workflows/gdrive_ocr.yml` defers GAS notify when `doc_url` is set, runs `tools.translator.cli` with `--mode auto` and `--session-slug`, and notifies GAS only after translation succeeds
- [ ] Every slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

{Populated upon completion}
