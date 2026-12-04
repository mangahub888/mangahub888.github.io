# Summary: Preserve Pending Translate Status and Surface Missing doc_url

- **Date:** 2026-12-04
- **Ticket:** [0036-preserve-pending-translate-status-and-surface-missing-doc-url.md](../tickets/0036-preserve-pending-translate-status-and-surface-missing-doc-url.md)
- **Commits:**
  - Slice 1 (`backend/Code.js` + GAS deploy `@160`): `aefe60c`
  - Slice 2 (`tools/gdrive_ocr_job.py` + `tools/translator/local_worker.py`): `0616734`

## 1. Problem Encountered
42 untranslated `WorkQueue` items created after `The Illegitimate Son Became a Monster Summoner` Ch.12 (2026-12-03 19:47 UTC+7) showed `ocrstatus = "เสร็จแล้ว"` even though no translated `(ชั่วคราว ห้ามใช้ลงคำ).txt` file existed in their Google Drive folders, causing `local_worker.py` to see 0 pending items. Additionally, OCR-completed chapters without a `doc_url` were left as `เสร็จแล้ว` and silently omitted by `local_worker.py`.

## 2. Solution / How It Was Fixed
1. **GAS (`backend/Code.js`, `syncOcrStatusFromDrive`)**:
   - Updated the guard condition from `ocr !== 'เสร็จแล้ว' && ocr !== 'skip'` to `ocr !== 'เสร็จแล้ว' && ocr !== 'skip' && ocr !== 'รอแปล' && ocr !== 'กำลังแปล'` so Drive `.mtp` syncing never overwrites pending/active translation items back to `'เสร็จแล้ว'`.
   - Deployed GAS via `clasp push --force` and `clasp deploy -i AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw` (`@160`).
2. **Cloud OCR (`tools/gdrive_ocr_job.py`, `notify_gas_ocr_completed`)**:
   - Removed the `str(doc_url or "").strip()` gate so every OCR-completed queue item transitions to `ocrstatus = "รอแปล"` even if `doc_url` is missing.
3. **Local Worker (`tools/translator/local_worker.py`)**:
   - Removed `or not doc_url` from the filter in `fetch_pending_translate_items()` so missing-`doc_url` items are not silently skipped.
   - Added an explicit error check in `process_one_item()` that logs `❌ Missing doc_url for ... — please add Google Docs URL in Manga settings!` and returns `(False, 2, False)` while leaving `ocrstatus = "รอแปล"`.
4. **Queue Recovery**:
   - Reset all 42 untranslated queue items after `queueid=1796302025939` back to `ocrstatus = "รอแปล"` (1 already-translated item skipped) and restarted `MangaHub-LocalTranslationWorker`.

## 3. Data / Evidence Used to Solve It
- `GET_DASHBOARD_DATA` + Google Drive inspection confirmed 42/43 items after `queueid=1796302025939` had `ocrstatus = "เสร็จแล้ว"` with `drive_txt = ''`.
- `backend/Code.js:11864` (`syncOcrStatusFromDrive`) was overwriting any non-`'เสร็จแล้ว'` / non-`'skip'` row with a `.mtp` file in Drive back to `'เสร็จแล้ว'`.
- `py_compile` + unit check of `process_one_item` with empty `doc_url` verified `(False, 2, False)` and explicit error log.
- `MangaHub-LocalTranslationWorker` restarted cleanly (`State: Running`).
