# 0024: Store Downloaded Raw Chapter Title in WorkQueue Across All Raw Trackers

- **Status:** done
- **Blocked by:** none

## Goal
Persist the original downloaded `chapterTitle` (e.g. `第374话 叙旧`, `Chapter 242`) on every `WorkQueue` item created or updated by any raw tracker/purchaser, and display it in the WorkQueue edit modal so editors and operators never lose track of which raw chapter was downloaded.

## Scope & Objective
- **Backend (`backend/Code.js`):**
  - Add `ChapterTitle` (`chaptertitle`) column to `WorkQueue` schema in `ensureSheetHeaders`.
  - Persist `chaptertitle` in `addQueue` and ensure `updateFullQueueItem` supports updating it.
  - Pass `chaptertitle: String(payload.chapterTitle || payload.chaptertitle || chapter || '').trim()` in both raw-upload auto-queue handlers (lines ~7054 and ~7254) used by all raw trackers (`auto_raw_tracker.py`, `comix_purchaser.py`, `kuaikan_playwright_purchaser.py`, `tencent_purchaser.py`, `thunderscans_purchaser.py`).
- **Frontend (`frontend/src/components/modals/QueueModals.tsx`):**
  - Display and allow editing `chaptertitle` ("ชื่อตอนต้นฉบับ") in the "แก้ไขรายละเอียดงาน" modal.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Add `ChapterTitle` column and persist `chaptertitle` in `backend/Code.js` (`ensureSheetHeaders`, `addQueue`, both raw-upload auto-queue handlers).
  - Verify -> `/scrutinize` -> ship -> commit
- [x] **Slice 2:** Add `chaptertitle` field to the WorkQueue edit modal in `frontend/src/components/modals/QueueModals.tsx`.
  - Verify -> `/scrutinize` -> ship -> commit

## Acceptance Criteria
1. `WorkQueue` sheet automatically adds `ChapterTitle` header if missing.
2. Both `addQueue` and `updateFullQueueItem` persist `chaptertitle` when provided by any raw tracker upload.
3. Both raw-upload auto-queue handlers in `backend/Code.js` pass the raw `chapter` title as `chaptertitle`.
4. The WorkQueue edit modal displays `chaptertitle` and saves edits back via `UPDATE_FULL_QUEUE_ITEM`.
5. `node --check backend/Code.js` and `npm run build` (in `frontend/`) pass cleanly.

## Resolution / Notes
- Slice 1 (`ed986a9`): Added `ChapterTitle` (`chaptertitle`) to `WorkQueue` schema in `backend/Code.js`, persisted it in `addQueue`, and passed `rawChapterTitle` in both raw-upload auto-queue handlers used by all raw trackers. Verified with `node --check backend/Code.js`.
- Slice 2: Added "ชื่อตอนต้นฉบับ (Raw Chapter Title)" input to `QueueModals.tsx` (`UpdateQueueModal` + `AddQueueModal`) and wired it to `UPDATE_FULL_QUEUE_ITEM`. Verified with `npm run build` (`tsc -b && vite build`, 8.71s).
