# 0025: Match WorkQueue Items by `chaptertitle` Instead of Numeric Chapter Only

- **Status:** done
- **Blocked by:** none

## Goal
Use normalized `chaptertitle` (stored in `WorkQueue` from Ticket 0024) as the primary key when checking whether a raw chapter is already queued in `getRawTrackerPendingChapters` and when deduplicating/updating existing `WorkQueue` items on raw upload, falling back to numeric `chapter` only for legacy queue rows that lack `chaptertitle`.

## Scope & Objective
- Add `normalizeChapterTitleKey_(title)` helper in `backend/Code.js`.
- In `getRawTrackerPendingChapters(targetTrackerId)`:
  - Build `queuedTitlesByManga` alongside `queuedChaptersByManga` (recording numeric `chapter` only for legacy rows without `chaptertitle`).
  - Check `isAlreadyQueued` using `queuedTitlesByManga` (primary) and legacy `queuedChaptersByManga` (fallback) across both KuaiKan and Tencent loops.
- In both raw-upload auto-queue handlers (`backend/Code.js` lines ~7076 & ~7275):
  - Match `existingItem` by normalized `chaptertitle` first, falling back to `cleanChapter` only when the existing row has no `chaptertitle`.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Add `normalizeChapterTitleKey_` and update `getRawTrackerPendingChapters` + both raw-upload auto-queue handlers in `backend/Code.js`.
  - Verify -> `/scrutinize` -> ship -> commit

## Acceptance Criteria
1. If a `WorkQueue` row has `chaptertitle`, matching is performed by normalized `chaptertitle` (so drifted numeric chapters like `375` vs `374` do not falsely block or overwrite each other).
2. Legacy `WorkQueue` rows without `chaptertitle` still fall back to numeric `chapter` matching so old chapters are not re-downloaded.
3. `node --check backend/Code.js` passes with exit 0.

## Resolution / Notes
- Added `normalizeChapterTitleKey_` in `backend/Code.js` and updated `getRawTrackerPendingChapters` (KuaiKan tail/normal + Tencent) and both raw-upload auto-queue handlers to match by `chaptertitle` first, with numeric `chapter` fallback only for legacy rows without `chaptertitle`.
- Verified with `node --check backend/Code.js` (exit 0).
