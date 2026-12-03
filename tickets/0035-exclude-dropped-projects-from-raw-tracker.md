# 0035: Exclude Dropped Projects from Raw Tracker

- **Status:** `ready-for-agent`
- **Blocked by:** None

## Goal
Ensure that any manga project whose status is **Dropped** (`drop` / `dropped` / `เลิกทำแล้ว`) is excluded from **Raw Tracker** conditions everywhere across Backend (GAS), Frontend (`RawTrackerView`), and Python tools.

## Scope & Objective
1. **Backend (`backend/Code.js`):**
   - Add helper `isMangaDroppedStatus_(status)` matching `['drop', 'dropped', 'เลิกทำแล้ว']` (case-insensitive, trimmed).
   - Exclude dropped manga from `getRawTrackerList()`, `importRawTrackersFromMangaList()`, `checkAllRawTrackers()`, `getRawTrackerPendingChapters()`, and `hourlyRawTrackerJob()` (via `checkAllRawTrackers`) so dropped projects are never returned, imported, auto-checked, or queued by Raw Tracker.
   - Push & deploy updated GAS Web App via `clasp push --force` and `clasp deploy`.
2. **Frontend (`frontend/src/components/views/RawTrackerView.tsx`):**
   - Use `isMangaDropped` from `src/lib/utils.ts` to filter out dropped projects from the Raw Tracker list, counts, and check-all actions.
   - Verify with `npm run build`.
3. **Tools (`d:\manga_backend\tools\`):**
   - Audit active RawTracker consumers (including `thunderscans_purchaser.py` if present) and exclude dropped manga if any consumer reads `mangas` / `rawTrackers` directly.

## Task Slices & Micro-Commit Checklist
- [ ] **Slice 1:** Backend `backend/Code.js` — add `isMangaDroppedStatus_`, filter dropped manga out of Raw Tracker functions, deploy GAS (`clasp push --force` + `clasp deploy`), Verify -> `/scrutinize` -> ship -> commit.
- [ ] **Slice 2:** Frontend `frontend/src/components/views/RawTrackerView.tsx` (+ any `tools/` consumer if applicable) — exclude dropped manga using `isMangaDropped`, Verify (`npm run build` + `py_compile` if Python edited) -> `/scrutinize` -> ship -> commit.

## Acceptance Criteria
1. `isMangaDroppedStatus_(status)` in `backend/Code.js` matches `drop`, `dropped`, and `เลิกทำแล้ว` (case-insensitive).
2. `getRawTrackerList`, `importRawTrackersFromMangaList`, `checkAllRawTrackers`, and `getRawTrackerPendingChapters` skip any tracker whose linked manga has a dropped status.
3. GAS Web App is pushed and deployed with the updated code.
4. `RawTrackerView.tsx` excludes dropped projects from displayed list, counts, and check-all actions; `npm run build` passes cleanly.
5. No unrelated modified JSON files in `d:\manga_backend` are staged or committed.

## Resolution / Notes
_(Pending)_
