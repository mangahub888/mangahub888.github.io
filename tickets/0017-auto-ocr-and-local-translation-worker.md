# 0017: Auto-OCR 4-Status Flow & Local Antigravity Translation Worker

**Goal:** Expand `extractstatus` (คอลัมน์ดึงคำ) to 4 statuses (`รอเริ่ม` → `กำลังดึง` → `รอแปล` → `เสร็จแล้ว`), decouple Cloud OCR from Cloud Gemini API translation, and add a local Windows startup worker (`local_worker.py`) that translates `รอแปล` chapters sequentially via `agy` CLI with a 10-minute delay.

**Scope & Objective:**
- Slice 1 (Cloud OCR): Update `tools/gdrive_ocr_job.py` and `.github/workflows/gdrive_ocr.yml` so OCR sets `extractstatus = "รอแปล"` on GAS upon OCR completion when `doc_url` is present, and remove Cloud `GEMINI_API_KEY` / auto-translate steps from `gdrive_ocr.yml`.
- Slice 2 (Frontend UI): Update `frontend/src/` status badges, colors, and dropdowns to support `กำลังดึง` and `รอแปล` in the `ดึงคำ` (`extractstatus`) column.
- Slice 3 (Local Worker & Startup Installer): Add `tools/translator/local_worker.py` (polls GAS for `รอแปล`, runs `tools.translator.cli --provider antigravity --mode auto --session-slug manga-<id>`, updates GAS to `เสร็จแล้ว`, waits 600s between chapters) and `tools/translator/install_worker_startup.ps1` (registers Windows Task Scheduler At Logon).

**Blocked by:** 0016
**Status:** ready-for-agent

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Cloud OCR sets `extractstatus = "รอแปล"` when `doc_url` is present & remove Cloud Translate from `.github/workflows/gdrive_ocr.yml` (Verify -> `/scrutinize` -> `ship` -> commit)
- [ ] Slice 2: Frontend UI 4-status support (`รอเริ่ม`, `กำลังดึง`, `รอแปล`, `เสร็จแล้ว`) in `frontend/src/` (Verify -> `/scrutinize` -> `ship` -> commit)
- [ ] Slice 3: Add `tools/translator/local_worker.py` + `tools/translator/install_worker_startup.ps1` with unit tests (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [ ] `tools/gdrive_ocr_job.py` supports setting `extractstatus = "รอแปล"` on GAS when OCR finishes and `doc_url` is provided (and `"เสร็จแล้ว"` when `doc_url` is empty)
- [ ] `.github/workflows/gdrive_ocr.yml` no longer depends on `GEMINI_API_KEY` or runs Cloud translation
- [ ] Frontend UI renders distinct badges/colors and dropdown options for all 4 `extractstatus` values (`รอเริ่ม`, `กำลังดึง`, `รอแปล`, `เสร็จแล้ว`) and `npm --prefix frontend run build` passes
- [ ] `tools/translator/local_worker.py` polls GAS (`GET_DASHBOARD_DATA`), filters `extractstatus == "รอแปล"` with valid `folder_id` & `doc_url`, invokes `tools.translator.cli --provider antigravity --mode auto --session-slug manga-<id>`, updates GAS to `เสร็จแล้ว` on success, and sleeps 600s between chapters (configurable via `--delay-seconds` and supports `--once` / `--dry-run`)
- [ ] `tools/translator/install_worker_startup.ps1` registers/unregisters the worker cleanly in Windows Task Scheduler
- [ ] Every slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

*(To be populated upon completion)*
