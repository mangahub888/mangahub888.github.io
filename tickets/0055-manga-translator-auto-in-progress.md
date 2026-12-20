# Ticket 0055: Manga Translator & Auto Translate In-Progress Setting

- **Status:** done
- **Owner:** @coordinator
- **Created:** 2026-12-20
- **Blocked by:** none

**Goal:** Add a per-manga setting (`AutoTranslateInProgress`) alongside `LockedTranslator` so each series can be configured in `MangaModal` to automatically set `TranslateStatus = 'กำลังทำ'` whenever a queue of that series is uploaded/created (or remain `'รอเริ่ม'` normally), with Badges displayed in `MangaSettingsView`.

**Scope & Objective:**
- Workspace: `d:\manga_backend`
- Backend (`backend/Code.js`): Persist `AutoTranslateInProgress` on the `Mangas` sheet and enforce auto-setting `TranslateStatus = 'กำลังทำ'` on queue creation (`addQueue`) and when `uploadstatus` transitions from non-done to `'เสร็จแล้ว'` (`updateQueueStep`, `bulkUpdateQueueStep`, `updateFullQueueItem`), without overwriting `'เสร็จแล้ว'`/`'skip'` or retroactively mutating existing queues.
- Frontend (`frontend/src/...`): Add domain helpers in `src/lib/utils.ts`, update `MangaModal.tsx` to configure `LockedTranslator` + `AutoTranslateInProgress`, show Badges in `MangaSettingsView.tsx`, align `AddQueueModal` in `QueueModals.tsx`, and add automated test `frontend/test_manga_auto_translate_status.mjs`.

## Task Slices & Micro-Commit Checklist
- [x] `slice-backend` (`@coder-be`): `d:\manga_backend\backend\Code.js` — add `AutoTranslateInProgress` column & domain helpers, wire into `addManga`, `updateManga`, `getMangaList`, `addQueue`, `updateQueueStep`, `bulkUpdateQueueStep`, `updateFullQueueItem` (with `!isDoneStatusValue_(oldStatus)` / `!isDoneStatusValue_(oldUploadStatus)` transition guards).
- [x] `slice-frontend` (`@coder-fe`): `d:\manga_backend\frontend\src\lib\utils.ts`, `MangaModal.tsx`, `MangaSettingsView.tsx`, `QueueModals.tsx`, `test_manga_auto_translate_status.mjs`, `package.json`.
- [x] `verify` (`@verifier`): ran `node --check backend/Code.js`, `npm test`, `npm run build`, and `scrutinize` -> `verdict: ship`.

## Acceptance Criteria
1. `MangaModal` loads and saves both `LockedTranslator` and `AutoTranslateInProgress` for new and existing manga.
2. `MangaSettingsView` displays clear Badges for locked translator and active `AutoTranslateInProgress` (no extra inline edit columns).
3. `Code.js` persists `AutoTranslateInProgress` and sets `TranslateStatus = 'กำลังทำ'` when a queue is created or `uploadstatus` transitions to `'เสร็จแล้ว'`, only if `translatestatus` is empty or `'รอเริ่ม'` (never overwriting `'เสร็จแล้ว'` or `'skip'`, and never mutating historical queues).
4. `cd d:\manga_backend\frontend && npm test` and `npm run build` both exit `0`.

## Resolution / Notes
- Implemented via `auto-swarm` (`@coder-be`, `@coder-fe`, `@verifier`).
- `@verifier` caught a missing `!isDoneStatusValue_(oldUploadStatus)` / `!isDoneStatusValue_(oldStatus)` transition guard in `Code.js` on round 1; `@coder-be` fixed it immediately and round 2 `scrutinize` passed with `verdict: ship`.
- Verified: `node --check backend/Code.js` (exit 0), `npm test` (9/9 suites, exit 0), `npm run build` (exit 0).
- Note: Live Google Sheets / GAS Web App requires deploying updated `backend/Code.js` (e.g., `clasp push`).
