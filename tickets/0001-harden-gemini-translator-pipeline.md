# 0001: Harden Gemini Translator Pipeline (Case ก Table Reuse, Docs Auth Fallback, Autostash & Docs)

- **Status:** `done`
- **Blocked by:** None

## Goal
Fix the 4 audit findings discovered during end-to-end review of the Gemini API Auto-Translation Pipeline (`tools/translator/` + `.github/workflows/gdrive_ocr.yml`) so it runs reliably in headless GitHub Actions without duplicate Glossary tables, Docs 401/403 auth dead-ends, or rebase failures.

## Scope & Objective
1. Prevent duplicate Glossary table creation in Tab 1 when a header-only table already exists (Case ก).
2. Automatically fall back from `GOOGLE_ACCESS_TOKEN` to `GDRIVE_SERVICE_ACCOUNT_KEY` if Google Docs API returns 401/403.
3. Harden `git pull --rebase` in `.github/workflows/gdrive_ocr.yml` with `--autostash`.
4. Update `docs/SUMMARY_2026_12_02_GEMINI_TRANSLATOR.md` with the OCR chaining integration and all 3 fixes.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Reuse existing header-only Glossary table in Case ก (`write_glossary_table` delegates to appending rows into the existing table when `has_table == True`) — `Verify -> /scrutinize -> ship -> commit` (`cf652cf`)
- [x] **Slice 2:** Add automatic Service Account fallback on Google Docs API 401/403 when using `GOOGLE_ACCESS_TOKEN` — `Verify -> /scrutinize -> ship -> commit` (`b40a92c`)
- [x] **Slice 3:** Use `git pull --rebase --autostash` in `.github/workflows/gdrive_ocr.yml` — `Verify -> /scrutinize -> ship -> commit`
- [x] **Slice 4:** Update `docs/SUMMARY_2026_12_02_GEMINI_TRANSLATOR.md` & Ticket `Resolution / Notes` (Step 6 Knowledge Capture) — `Verify -> /scrutinize -> ship -> commit`

## Acceptance Criteria
- `write_glossary_table` does not call `insertTable` when `glossary.has_table` is already `True`; it inserts rows into the existing table preserving each entry's `status` (`ล็อกแล้ว` / `รอยืนยัน`).
- `GoogleWorkspaceClient` automatically falls back to `GDRIVE_SERVICE_ACCOUNT_KEY` for Docs API if `GOOGLE_ACCESS_TOKEN` raises HTTP 401/403.
- `.github/workflows/gdrive_ocr.yml` uses `git pull --rebase --autostash`.
- `docs/SUMMARY_2026_12_02_GEMINI_TRANSLATOR.md` records Problem Encountered, Solution / How It Was Fixed, and Data / Evidence Used to Solve It for all changes.
- All verification checks pass before each micro-commit.

## Resolution / Notes
- **Problem Encountered:** End-to-end `/scrutinize` audit of the Gemini translation pipeline found 4 gaps: (1) Case ก inserted a duplicate table when Tab 1 already had a header-only table, (2) Docs API 401/403 on `GOOGLE_ACCESS_TOKEN` did not fall back to `GDRIVE_SERVICE_ACCOUNT_KEY`, (3) `git pull --rebase` in `gdrive_ocr.yml` lacked `--autostash`, and (4) `docs/SUMMARY_2026_12_02_GEMINI_TRANSLATOR.md` needed updating for OCR chaining + hardening fixes.
- **Solution / How It Was Fixed:** Completed Slices 1–4 with micro-commits. During `/scrutinize` of Slice 2, also caught and fixed an env-var precedence bug by extracting `_load_service_account_credentials()` so fallback never re-reads `GOOGLE_ACCESS_TOKEN`.
- **Data / Evidence Used:** Python unit verification for Slice 1 (`SLICE 1 VERIFIED`) and Slice 2 (`SLICE 2 VERIFIED`), plus `docs/SUMMARY_2026_12_02_GEMINI_TRANSLATOR.md`.
