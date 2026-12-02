# 0010: Support Large Prompts in Antigravity CLI via Temp File Handoff (Fix WinError 206)

**Goal:** Prevent Windows `CreateProcess` `[WinError 206] The filename or extension is too long` when translating full manga chapters with large glossaries/reference tabs via `agy --print`.
**Scope & Objective:** Update `GeminiTranslatorEngine._generate_via_antigravity` in `tools/translator/engine.py` to write prompts longer than 12,000 chars to a temporary UTF-8 file and instruct `agy --print` to read and follow it, cleaning up the temp file in `finally:`.
**Blocked by:** 0009
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Add temp-file prompt handoff for large prompts (>12,000 chars) in `tools/translator/engine.py` and verify end-to-end on Chapter 9 (`manga-82`) (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] Prompts <= 12,000 chars still pass inline via `--print=<prompt>`
- [x] Prompts > 12,000 chars are written to a temp UTF-8 file (avoiding `WinError 206`) and deleted in `finally:`
- [x] End-to-end Chapter 9 (`manga-82`) translation succeeds via `--provider antigravity --session-slug manga-82`
- [x] Slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

- **Problem Encountered:** Translating full chapters with 69+ glossary terms exceeded Windows `CreateProcess` 32KB command-line limit (`FileNotFoundError: [WinError 206] The filename or extension is too long`).
- **Solution:** Added temp-file handoff for prompts >12,000 chars in `GeminiTranslatorEngine._generate_via_antigravity` (`tools/translator/engine.py`) with `--dangerously-skip-permissions` and `finally:` cleanup. Also added `credentials.json` and `token.json` to `.gitignore`.
- **Evidence:** End-to-end Chapter 9 (`manga-82`) run succeeded (`exit code 0`): uploaded `9(ชั่วคราว ห้ามใช้ลงคำ).txt` (`id=1cBSXs1eCth7V3NI7ufYmC9PSleVQeIUw`), appended 11 pending terms to Google Docs Tab 1, pushed `memory.md` to Memory Drive folder `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ`, and cleaned `workspace/_session/manga-82`.
