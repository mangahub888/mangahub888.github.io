# Summary: Match Pending Raw Chapters via Last 10 `chaptertitle`s Window (2026-12-03)

- **Ticket:** `tickets/0030-windowed-chaptertitle-diff-matching.md`
- **Modified File:** `backend/Code.js`

## 1. Problem Encountered
Relying on `rawCount > currentChap` and `chap.chapterNum > currentChap` caused false skips whenever Thai chapter numbering drifted from raw website numbering (e.g. `375` vs `374` or `135` vs `136`).

## 2. Solution / How It Was Fixed
- Added `findPendingByRecentChapterTitles_(chapterMatches, recentTitleSet, allQueuedTitleSet)` in `backend/Code.js`.
- In `getRawTrackerPendingChapters`, built `recentTitlesByManga` containing the last 10 normalized `chaptertitle`s per manga from `WorkQueue`, and scanned the raw website's chapter list (KuaiKan and Tencent) for the latest matching title, queuing all chapters strictly after it regardless of numeric drift.
- Preserved clean fallback to legacy numeric comparison (`chap.chapterNum > currentChap`) for manga that do not yet have `chaptertitle` rows in `WorkQueue`.

## 3. Data / Evidence Used to Solve It
- Verified with `node --check backend/Code.js` and Node unit assertions (`ALL_WINDOW_TITLE_ASSERTIONS_PASSED`).
- Deployed via `git push origin main` and `clasp push --force`.
