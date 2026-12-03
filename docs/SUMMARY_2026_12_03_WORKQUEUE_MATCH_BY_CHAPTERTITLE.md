# Summary: Match WorkQueue Items by `chaptertitle` (2026-12-03)

- **Ticket:** `tickets/0025-match-workqueue-by-chaptertitle.md`
- **Modified File:** `backend/Code.js`

## 1. Problem Encountered
`getRawTrackerPendingChapters` and the raw-upload auto-queue handlers in `backend/Code.js` matched existing `WorkQueue` items solely by numeric `chapter`. When Thai numbering drifted from raw numbering, new raw chapters could be skipped as "already queued" or overwrite the wrong queue row.

## 2. Solution / How It Was Fixed
- Added `normalizeChapterTitleKey_(title)` in `backend/Code.js`.
- Updated `getRawTrackerPendingChapters` to build `queuedTitlesByManga` (for rows with `chaptertitle`) and `queuedChaptersByManga` (fallback only for legacy rows without `chaptertitle`), and updated all KuaiKan and Tencent queue checks to compare `chaptertitle` first.
- Updated both raw-upload auto-queue handlers (`existingItem` lookup) to match by normalized `chaptertitle` first, falling back to `cleanChapter` only when an existing row has no `chaptertitle`.

## 3. Data / Evidence Used to Solve It
- Verified with `node --check backend/Code.js` (`EXIT=0`).
