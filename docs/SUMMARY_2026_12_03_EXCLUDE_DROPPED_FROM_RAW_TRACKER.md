# Summary: Exclude Dropped Projects from Raw Tracker (Ticket 0035)

- **Date:** 2026-12-03
- **Ticket:** `tickets/0035-exclude-dropped-projects-from-raw-tracker.md`

## 1. Problem Encountered
- Manga projects with status **Dropped** (`drop`, `dropped`, `เลิกทำแล้ว`) were already skipped in `getRawTrackerList()`, `checkAllRawTrackers()`, and `getRawTrackerPendingChapters()`, but still leaked into Raw Tracker workflows in three places:
  1. **Backend (`backend/Code.js`):** `importTrackersFromMangaList()` still imported dropped manga into the `RawTracker` sheet and did not clean up existing rows for dropped manga; `addRawTracker()` and `syncSingleRawTrackerWithManga()` did not reject dropped projects.
  2. **Frontend (`frontend/src/components/views/RawTrackerView.tsx`):** `activeTrackers` only checked whether a manga existed in `mangaList` without calling `isMangaDropped(m)`, and `mangaOptions` in the Add Tracker modal still listed dropped projects.
  3. **Tools (`tools/thunderscans_purchaser.py`):** Did not defensively filter out dropped manga when cross-referencing `GET_MANGA_LIST` with `GET_RAW_TRACKER_LIST`.

## 2. Solution / How It Was Fixed
- **Backend (`backend/Code.js`):**
  - Added `isMangaDroppedStatus_(status)` matching `['drop', 'dropped', 'เลิกทำแล้ว']` (trimmed, lowercased) and routed `isMangaDropped_(manga)` through it.
  - Updated `importTrackersFromMangaList()` to delete existing `RawTracker` rows linked to dropped manga and skip dropped manga when importing new rows.
  - Updated `addRawTracker()` and `syncSingleRawTrackerWithManga()` to reject dropped projects with a clear error message.
  - Pushed and deployed GAS Web App (`AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw @159`).
- **Frontend (`frontend/src/components/views/RawTrackerView.tsx`):**
  - Imported `isMangaDropped` from `@/lib/utils`.
  - Updated `activeTrackers` to exclude any tracker whose linked manga satisfies `isMangaDropped(m)` (which automatically excludes dropped projects from displayed lists, counts, duplicate detection, and check-all actions).
  - Filtered dropped projects out of `mangaOptions` in the Add Tracker modal.
- **Tools (`tools/thunderscans_purchaser.py`):**
  - Added a defensive status check (`drop`, `dropped`, `เลิกทำแล้ว`) when iterating ThunderScans trackers against `m_map`.

## 3. Data / Evidence Used to Solve It
- `node --check d:\manga_backend\backend\Code.js` — exit code 0.
- `clasp push --force` & `clasp deploy -i AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw` — deployed `@159`.
- `npm run build` (`tsc -b && vite build`) in `d:\manga_backend\frontend` — built cleanly in 5.42s.
- `python -m py_compile d:\manga_backend\tools\thunderscans_purchaser.py` — exit code 0.
