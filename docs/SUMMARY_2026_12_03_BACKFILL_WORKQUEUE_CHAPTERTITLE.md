# Summary: Backfill `WorkQueue.ChapterTitle` from Google Drive Folder Names (2026-12-03)

- **Ticket:** `tickets/0031-backfill-workqueue-chaptertitle-from-drive.md`
- **Modified File:** `backend/Code.js`

## 1. Problem Encountered
Existing `WorkQueue` rows created before GAS `@156` had an empty `ChapterTitle` column, so the new 10-chaptertitle window matching (Ticket 0030) could not match against them until new chapters were uploaded.

## 2. Solution / How It Was Fixed
- Added `backfillWorkQueueChapterTitles(limit)` and `BACKFILL_WORK_QUEUE_CHAPTER_TITLES` in `backend/Code.js`, deployed as GAS `@157`.
- Scanned `WorkQueue` from newest to oldest, extracted the `[อัป Raw]` Google Drive folder ID from `WorkLink`, fetched `DriveApp.getFolderById(folderId).getName()`, and wrote it into `ChapterTitle`.
- Ran 14 batches of 80 rows: **563 newest rows populated** (batches 1–6 succeeded 480/480 with 0 errors).

## 3. Data / Evidence Used to Solve It
- Backfill output samples: `['第136话 一日男友', '第135话 初吻，拿下！', '第374话 叙旧', '第219话', '第119话 晋升白银！']`.
- Deployed GAS `@157` via `clasp push --force` and `clasp deploy -i AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw`.
