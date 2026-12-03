# 0030: Match Pending Raw Chapters by Scanning Last 10 `chaptertitle`s Against Raw Website

- **Status:** done
- **Blocked by:** none

## Goal
Determine pending raw chapters in `getRawTrackerPendingChapters` (`backend/Code.js`) by scanning the last 10 `chaptertitle`s recorded in `WorkQueue` against the raw website's chapter list (taking all chapters strictly after the latest matched title), instead of relying on drifted numeric chapter counts (`rawCount > currentChap`).

## Scope & Objective
- Add helper `findPendingByRecentChapterTitles_(chapterMatches, recentTitleSet, allQueuedTitleSet)` in `backend/Code.js`:
  - Scans `chapterMatches` (oldest -> newest) for the highest index matching any of the manga's last 10 `chaptertitle`s in `WorkQueue`.
  - If found (`lastMatchedIdx !== -1`), returns all chapters after `lastMatchedIdx` not already in `allQueuedTitleSet`.
  - If not found (legacy manga without `chaptertitle` rows yet), returns `null` so the caller falls back to existing numeric `chapterNum > currentChap` logic.
- In `getRawTrackerPendingChapters`:
  - Collect `recentTitlesByManga` (last 10 non-empty normalized `chaptertitle`s per manga from `WorkQueue`).
  - Allow scanning a tracker when `recentTitlesByManga[mKey]` exists (even if `rawCount <= currentChap` due to numbering drift).
  - Use `findPendingByRecentChapterTitles_` for both KuaiKan and Tencent connectors.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Add `findPendingByRecentChapterTitles_` and wire it into `getRawTrackerPendingChapters` (KuaiKan + Tencent) in `backend/Code.js`.
  - Verify -> `/scrutinize` -> ship -> commit

## Acceptance Criteria
1. When a manga has `chaptertitle` rows in `WorkQueue`, `findPendingByRecentChapterTitles_` finds the latest matching raw chapter among the last 10 titles and queues only chapters strictly after it, even when `rawCount <= currentChap`.
2. When a manga has no `chaptertitle` rows yet, it falls back cleanly to numeric `chapterNum > currentChap`.
3. `node --check backend/Code.js` and Node unit assertions pass.

## Resolution / Notes
- Added `findPendingByRecentChapterTitles_` and `recentTitlesByManga` (last 10 `chaptertitle`s per manga) in `backend/Code.js` (`getRawTrackerPendingChapters`), wired into both KuaiKan and Tencent loops with clean fallback to legacy numeric comparison when no `chaptertitle` rows exist yet.
- Verified with `node --check backend/Code.js` and Node unit assertions (`ALL_WINDOW_TITLE_ASSERTIONS_PASSED`).
