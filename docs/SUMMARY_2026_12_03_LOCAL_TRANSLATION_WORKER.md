# Summary: Auto-OCR 4-Status Flow & Local Antigravity Translation Worker (2026-12-03)

> Ticket: [0017-auto-ocr-and-local-translation-worker.md](../tickets/0017-auto-ocr-and-local-translation-worker.md)

## 1. Problem Encountered
- `.github/workflows/gdrive_ocr.yml` previously chained into Cloud translation requiring `GEMINI_API_KEY`, whereas the team's primary translator uses `--provider antigravity` (`agy` CLI), which requires local interactive OAuth login and cannot run unattended on GitHub-hosted runners.
- The `extractstatus` (คอลัมน์ดึงคำ) column only had 3 statuses (`รอเริ่ม`, `กำลังทำ`, `เสร็จแล้ว`) with no intermediate `รอแปล` handoff state between Cloud OCR and Local Translation.

## 2. Solution / How It Was Fixed
1. **Slice 1 — Cloud OCR Handoff (`97bb404`):**
   - Added `update_gas_extract_status()` in `tools/gdrive_ocr_job.py` calling GAS `UPDATE_QUEUE_STEP` (`step="extract"`, `status="รอแปล"`) right after `COMPLETE_MANGA_OCR` whenever `doc_url` is present.
   - Removed `--defer-gas-notify`, `Auto-Translate OCR .TXT`, and `GEMINI_API_KEY` from `.github/workflows/gdrive_ocr.yml`.
2. **Slice 2 — Frontend 4-Status UI (`b392f3b`):**
   - Updated `frontend/src/lib/utils.ts` (`isActivelyPending`), `QueueView.tsx` (`renderStatusBadge`, `isExtractActive`, `hasInProgress`), and `QueueModals.tsx` dropdowns to support `กำลังดึง` (cyan) and `รอแปล` (violet).
3. **Slice 3 — Local Boot Worker & Startup Installer:**
   - Added `tools/translator/local_worker.py` to poll GAS `GET_DASHBOARD_DATA` for `extractstatus == "รอแปล"`, run `python -u -m tools.translator.cli --provider antigravity --mode auto --session-slug manga-<id>`, mark `extractstatus = "เสร็จแล้ว"` on success, and sleep `600s` between chapters (with `--once`, `--dry-run`, and optional `--lock-status` for multi-machine setups).
   - Added `tools/translator/install_worker_startup.ps1` to register/unregister `MangaHub-LocalTranslationWorker` in Windows Task Scheduler (`AtLogon`).

## 3. Data / Evidence Used to Solve It
- Verified `backend/Code.js` already exposes `UPDATE_QUEUE_STEP` (`step: "extract"`, `status`) so no GAS redeploy was needed.
- Verified Slice 1 & Slice 3 with Python `unittest.mock` tests (GAS payload assertions, lock/revert flow, YAML validation).
- Verified Slice 2 with `npm --prefix frontend run build` (`tsc -b && vite build`, 0 errors).
- Verified `install_worker_startup.ps1` with PowerShell AST parser (`PS1 SYNTAX OK`).

---

## Follow-up Fix (Ticket `0018` — 2026-12-03)
- **Problem Encountered:** Live GAS `GET_DASHBOARD_DATA` uses the key `translationdocurl` (not `docurl`) on `manga` objects, so `extract_doc_url()` skipped all 14 legacy chapters.
- **Solution:** Added `translationdocurl` as the primary key in `extract_doc_url()` and added `--legacy-pending` mode (with `processed_ids` deduplication) to `tools/translator/local_worker.py`.
- **Evidence:** `python -u -m tools.translator.local_worker --legacy-pending --dry-run` matched all 14/14 chapters (`ocr/extract = เสร็จแล้ว`, `translatestatus = รอเริ่ม`).

---

## Follow-up Enhancement (Ticket `0019` — 2026-12-03)
- **Problem Encountered:** Chapters that already had a translated `.txt` file (`(ชั่วคราว ห้ามใช้ลงคำ).txt` / `ห้ามลงคำ`) in their Drive folder could be re-translated unnecessarily.
- **Solution:** Added `is_translated_output_filename()` and `find_existing_translated_file()` in `tools/translator/local_worker.py` to check the Drive folder before invoking `tools.translator.cli` and skip already-translated chapters.
- **Evidence:** Unit tests verified `.txt` pattern matching (excluding `.mtp` and `_ocr.txt`) and confirmed `subprocess.run` is skipped on match.

---

## Follow-up Enhancement (Ticket `0020` — 2026-12-03)
- **Problem Encountered:** Skipping an already-translated chapter still triggered the 600s (`--delay-seconds`) cooldown before checking the next chapter.
- **Solution:** Returned `skipped` boolean from `process_one_item()` in `tools/translator/local_worker.py` and bypassed `time.sleep(args.delay_seconds)` when `skipped=True`.
- **Evidence:** Unit test verified `skipped=True` (no delay) vs `skipped=False` (normal 600s delay).

---

## Follow-up Fix (Ticket `0021` — 2026-12-03)
- **Problem Encountered:** `agy` CLI rejected fallback model `gemini-3.8-flash` (`not recognized`), causing Chapter 34 (`manga-101`) to fail when `gemini-4-neon-low` exited 1.
- **Solution:** Updated `DEFAULT_AGY_FALLBACK_MODEL` to `"gemini-4-hydrogen-low"` and logged the first line of `last_err` when falling back in `tools/translator/engine.py`.
- **Evidence:** `agy models` confirmed `gemini-4-hydrogen-low` is available on this machine.

---

## Follow-up Update (Ticket `0022` — 2026-12-03)
- **Problem Encountered:** `extractstatus` (QC ดึงคำ) is deprecated/auto-`skip`; the active Auto-OCR column is `ocrstatus` (ดึงคำออโต้).
- **Solution:** Switched `gdrive_ocr_job.py`, `local_worker.py`, and `QueueModals.tsx` so Cloud OCR sets `ocrstatus = "รอแปล"` (`step="ocr"`) and `local_worker.py` polls/updates `ocrstatus` (`รอแปล` -> `เสร็จแล้ว`).
- **Evidence:** Python unit tests + `npm --prefix frontend run build` (0 errors).
