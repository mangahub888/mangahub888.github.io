# Ticket 0050: WorkQueue Sort Modes (By Series 1-2-3 vs Timeline FIFO) & 1-Click Urgent Toggle

- **Status:** Done
- **Created:** 2026-12-20
- **Owner:** @coordinator
- **Blocked by:** none
- **Goal:** Add a WorkQueue display/sort mode switcher in `frontend/src/components/views/QueueView.tsx` between `by_series` (default: group by manga name Thai/A-Z, sorted by chapter number `1, 2, 3...`) and `timeline` (FIFO oldest `createdat` first), persisted in `localStorage`, and replace the urgent `<select>` dropdown with a 1-click urgent toggle button (`🔥 เฉพาะงานด่วน (N)`).
- **Scope & Objective:**
  - Create pure sorting helper `frontend/src/lib/queueSort.ts` + unit tests `frontend/test_queue_sort_modes.mjs` wired into `frontend/package.json` (`scripts.test`).
  - Update `frontend/src/components/views/QueueView.tsx` with `sortMode` state + `localStorage` persistence, segmented mode toggle buttons, and 1-click urgent toggle button replacing the urgent `<select>`.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Pure sorting helper (`frontend/src/lib/queueSort.ts`, `frontend/test_queue_sort_modes.mjs`, `frontend/package.json`).
- [x] **Slice 2:** QueueView UI toggle & 1-click urgent button (`frontend/src/components/views/QueueView.tsx`).
- [x] **Slice 3:** Verification (`npm test`, `npm run build`), `@verifier-ui` `scrutinize` (`ship`), and commit.

## Acceptance Criteria
1. [x] Default sort mode is `by_series` (Thai/A-Z series name ascending, chapter number ascending `1, 2, 3, 10, 10.5, 11-12`) and persisted in `localStorage` under `mangahub_queue_sort_mode`.
2. [x] `timeline` mode sorts by `createdat` oldest first (FIFO), pushing missing/unparseable dates to the bottom.
3. [x] Existing `pushPublishPostBottom` behavior (`stepFilter === "all" && showPublishPost`) is preserved in both modes.
4. [x] Urgent `<select>` is replaced by a 1-click toggle button `เฉพาะงานด่วน (N)` that toggles `urgentFilter` between `"urgent"` and `"all"`.
5. [x] `npm test` and `npm run build` in `d:\manga_backend\frontend` exit `0`.

## Resolution / Notes
- **Solution:** Added `frontend/src/lib/queueSort.ts` (`QueueSortMode`, `QUEUE_SORT_MODE_STORAGE_KEY`, `normalizeQueueSortMode`, `parseChapterSortValue`, `sortQueueItems`), added 5 unit test groups in `frontend/test_queue_sort_modes.mjs` wired into `frontend/package.json`, and updated `frontend/src/components/views/QueueView.tsx` with `localStorage`-persisted segmented sort mode pills (`ตามเรื่อง (1, 2, 3)` vs `Timeline (มาก่อนทำก่อน)`) and a 1-click `เฉพาะงานด่วน (N)` toggle button replacing the urgent `<select>`.
- **Verification Evidence:**
  - `npm run build` (`tsc -b && vite build`) -> Exit `0` (`✓ 1745 modules transformed`, `✓ built in 4.19s`)
  - `npm test` -> Exit `0` (all 6 test suites passed including `test_queue_sort_modes.mjs` 5/5)
  - `@verifier-ui` `/scrutinize` review -> `verdict: ship`
