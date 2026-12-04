# 0036: Preserve Pending Translate Status and Surface Missing doc_url

- **Status:** `done`
- **Blocked by:** None

## Goal
Ensure OCR-completed chapters stay in `รอแปล` until actually translated, and make missing `doc_url` configurations fail loudly in `local_worker.py` instead of being silently skipped or left as `เสร็จแล้ว`.

## Scope & Objective
1. `backend/Code.js` (`syncOcrStatusFromDrive`): Do not overwrite `ocrstatus` to `'เสร็จแล้ว'` when the current value is `'รอแปล'` or `'กำลังแปล'`. Deploy updated GAS web app.
2. `tools/gdrive_ocr_job.py` (`notify_gas_ocr_completed`): Always update `ocrstatus` to `'รอแปล'` after OCR completes, even when `doc_url` is empty.
3. `tools/translator/local_worker.py` (`fetch_pending_translate_items`, `process_one_item`): Do not silently drop `'รอแปล'` items that are missing `doc_url`; include them and log/return an explicit error in the runner so the operator notices and adds `doc_url`.
4. Data recovery: Reset untranslated `WorkQueue` items after `The Illegitimate Son Became a Monster Summoner` Ch.12 (currently `ocrstatus == 'เสร็จแล้ว'` with no `(ชั่วคราว ห้ามใช้ลงคำ).txt` in Drive) back to `'รอแปล'` and restart `MangaHub-LocalTranslationWorker`.

## Task Slices & Micro-Commit Checklist
- [ ] **Slice 1:** Fix `syncOcrStatusFromDrive()` in `backend/Code.js` to skip `'รอแปล'` and `'กำลังแปล'`, deploy GAS -> Verify -> `/scrutinize` -> ship -> commit
- [ ] **Slice 2:** Always set `'รอแปล'` in `tools/gdrive_ocr_job.py` and surface missing `doc_url` as an explicit error in `tools/translator/local_worker.py` -> Verify -> `/scrutinize` -> ship -> commit
- [ ] **Slice 3:** Reset untranslated queue items after Ch.12 back to `'รอแปล'` and restart `MangaHub-LocalTranslationWorker` -> Verify -> `/scrutinize` -> ship -> commit (if any) + Knowledge `.md`

## Acceptance Criteria
1. `syncOcrStatusFromDrive()` leaves rows with `ocrstatus` in `['เสร็จแล้ว', 'skip', 'รอแปล', 'กำลังแปล']` untouched.
2. `gdrive_ocr_job.py` calls `update_gas_extract_status(..., status="รอแปล")` whenever `resolved_queue_id` is present, regardless of `doc_url`.
3. `local_worker.py` surfaces an explicit error when a `'รอแปล'` queue item has no `doc_url` instead of silently omitting it.
4. All untranslated queue items after Ch.12 are reset to `'รอแปล'` and visible to `local_worker --dry-run --once` and the live `MangaHub-LocalTranslationWorker`.

## Resolution / Notes
- **Slice 1 (`aefe60c`):** Updated `syncOcrStatusFromDrive()` in `backend/Code.js` to skip `'รอแปล'` and `'กำลังแปล'`; deployed GAS `@160`.
- **Slice 2 (`0616734`):** Updated `tools/gdrive_ocr_job.py` to always set `'รอแปล'` after OCR, and `tools/translator/local_worker.py` to surface an explicit error when `doc_url` is missing.
- **Slice 3:** Reset 42 untranslated queue items after `queueid=1796302025939` back to `'รอแปล'` (skipped 1 already-translated item) and restarted `MangaHub-LocalTranslationWorker`.
- **Knowledge Summary:** `docs/SUMMARY_2026_12_04_PRESERVE_PENDING_TRANSLATE_STATUS.md`
