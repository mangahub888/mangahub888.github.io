# Summary: Store Raw Chapter Title in WorkQueue Across All Raw Trackers (2026-12-03)

- **Ticket:** `tickets/0024-store-raw-chapter-title-in-workqueue.md`
- **Modified Files:** `backend/Code.js`, `frontend/src/components/modals/QueueModals.tsx`

## 1. Problem Encountered
All raw trackers (`auto_raw_tracker.py`, `comix_purchaser.py`, `kuaikan_playwright_purchaser.py`, `tencent_purchaser.py`, `thunderscans_purchaser.py`) sent the raw `chapter` title when uploading pages to GAS, but `backend/Code.js` stripped it down to a numeric `cleanChapter` and discarded the original title. When Thai chapter numbering drifted from raw chapter numbering (e.g. `375` vs `第374话 叙旧`), operators could not tell which raw chapter was actually downloaded in WorkQueue.

## 2. Solution / How It Was Fixed
- **Backend (`backend/Code.js`):**
  - Added `'chaptertitle': 'ChapterTitle'` to `WorkQueue` required headers in `ensureSheetHeaders`.
  - Added `chaptertitle` persistence in `addQueue`.
  - Saved `rawChapterTitle = String(payload.chapterTitle || payload.chaptertitle || chapter || '').trim()` in both raw-upload auto-queue handlers (`updateFullQueueItem` and `addQueue`).
- **Frontend (`frontend/src/components/modals/QueueModals.tsx`):**
  - Added "ชื่อตอนต้นฉบับ (Raw Chapter Title)" input to `QueueModals.tsx` and included `chaptertitle` in `UPDATE_FULL_QUEUE_ITEM` payload.

## 3. Data / Evidence Used to Solve It
- Verified `backend/Code.js` with `node --check backend/Code.js` (exit 0).
- Verified `frontend/` with `npm run build` (`tsc -b && vite build`, exit 0 in 8.71s).
- Note: Deploy GAS (`clasp push`) and push `main` to GitHub for the new `ChapterTitle` column and frontend UI to go live.
