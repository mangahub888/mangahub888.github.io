# 0039: Prioritize manga.lockedtranslator on Queue Creation

- **Status:** `done`
- **Blocked by:** None

## Goal
Ensure `manga.lockedtranslator` always takes precedence over `queueData.translatorname` when creating a new `WorkQueue` item in `backend/Code.js`, and fix `ข้าคือจอมวายร้ายผู้ยิ่งใหญ่` Ch.374 (`queueid: 1796287639296`).

## Scope & Objective
1. `backend/Code.js` (`addWorkQueue`, lines 1846-1854): Check `manga.lockedtranslator` before `queueData.translatorname` when resolving `translatorname`.
2. Deploy updated GAS web app via `clasp`.
3. Update `queueid: 1796287639296` to `translatorname = 'Pratchaya'` and `psdstatus = 'skip'`.

## Task Slices & Micro-Commit Checklist
- [ ] **Slice 1:** Prioritize `manga.lockedtranslator` in `backend/Code.js`, deploy GAS, and fix Ch.374 (`queueid: 1796287639296`) -> Verify -> `/scrutinize` -> ship -> commit + Knowledge `.md`

## Acceptance Criteria
1. `addWorkQueue` uses `manga.lockedtranslator` first whenever configured, even if `queueData.translatorname` was passed (e.g. `'เร'`).
2. `queueid: 1796287639296` has `translatorname = 'Pratchaya'` and `psdstatus = 'skip'`.

## Resolution / Notes
- **Slice 1:** Updated `addWorkQueue` in `backend/Code.js` (lines 1823, 1846-1854) to prioritize `manga.lockedtranslator` before `queueData.translatorname`; deployed GAS `@162`; updated `queueid: 1796287639296` to `Pratchaya` + `psdstatus = 'skip'`.
- **Knowledge Summary:** `docs/SUMMARY_2026_12_04_PRIORITIZE_LOCKEDTRANSLATOR.md`
