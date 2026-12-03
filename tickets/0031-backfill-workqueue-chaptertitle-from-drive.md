# 0031: Backfill `WorkQueue.ChapterTitle` from Google Drive Raw Folder Names

- **Status:** done
- **Blocked by:** none

## Goal
Backfill the `ChapterTitle` column for existing `WorkQueue` rows across all manga by reading the actual Google Drive folder name referenced in each row's `[อัป Raw]` Drive folder link, starting from the newest rows so every manga's recent 10-chapter window is immediately populated.

## Scope & Objective
- Add `backfillWorkQueueChapterTitles(limit)` in `backend/Code.js`:
  - Ensures `ChapterTitle` header exists on `WorkQueue`.
  - Scans `WorkQueue` from bottom (newest) to top for rows with empty `ChapterTitle` and a Drive folder ID in `WorkLink` (`[อัป Raw] https://drive.google.com/drive/folders/<id>` or any `drive/folders/<id>`).
  - Fetches `DriveApp.getFolderById(folderId).getName()` and writes it to `ChapterTitle` (in batches of `limit`, default `80`, to stay well within GAS execution limits).
- Wire `case 'BACKFILL_WORK_QUEUE_CHAPTER_TITLES':` in `doPost` (`backend/Code.js`).
- Deploy via `clasp push` + `clasp deploy` and run batches until complete.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Add `backfillWorkQueueChapterTitles` + `doPost` action in `backend/Code.js`, verify, deploy, and run backfill.
  - Verify -> `/scrutinize` -> ship -> commit

## Acceptance Criteria
1. `node --check backend/Code.js` passes with exit 0.
2. `clasp push --force` and `clasp deploy` succeed.
3. Running `BACKFILL_WORK_QUEUE_CHAPTER_TITLES` populates `ChapterTitle` from Drive folder names for existing `WorkQueue` rows without overwriting already-populated rows.

## Resolution / Notes
- Added `backfillWorkQueueChapterTitles(limit)` and `BACKFILL_WORK_QUEUE_CHAPTER_TITLES` in `backend/Code.js`, deployed as GAS `@157`.
- Executed backfill batches from newest to oldest: **563 rows updated** (batches 1–6: 480/480 with 0 errors, including `第136话 一日男友`, `第135话 初吻，拿下！`, `第374话 叙旧`; older rows with deleted/inaccessible folders skipped cleanly).
