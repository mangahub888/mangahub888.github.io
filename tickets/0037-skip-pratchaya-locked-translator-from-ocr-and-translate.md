# 0037: Skip Pratchaya Locked Translator from OCR and Auto-Translate Loops

- **Status:** `done`
- **Blocked by:** None

## Goal
Ensure all manga whose `lockedtranslator` (or queue `translatorname`) is `Pratchaya` are excluded from both the GAS Cloud OCR loops and the local auto-translation worker.

## Scope & Objective
1. `backend/Code.js` (scheduled OCR trigger & `triggerNextPendingMangaOcr`): Check `manga.lockedtranslator` in addition to `q.translatorname` when computing `isPratchaya`. Deploy updated GAS web app.
2. `tools/translator/local_worker.py` (`fetch_pending_translate_items`): Skip any queue item whose `translatorname` or `manga.lockedtranslator` contains `pratchaya`.

## Task Slices & Micro-Commit Checklist
- [ ] **Slice 1:** Update both OCR loops in `backend/Code.js` to check `manga.lockedtranslator` for `pratchaya` + deploy GAS -> Verify -> `/scrutinize` -> ship -> commit
- [ ] **Slice 2:** Add `pratchaya` guard in `tools/translator/local_worker.py` -> Verify -> `/scrutinize` -> ship -> commit + Knowledge `.md`

## Acceptance Criteria
1. Both GAS OCR trigger loops exclude any manga with `lockedtranslator` containing `pratchaya` (case-insensitive), even if `q.translatorname` is blank.
2. `local_worker.py` skips any queue item with `translatorname` or `manga.lockedtranslator` containing `pratchaya`.

## Resolution / Notes
- **Slice 1 (`6f814b3`):** Updated both GAS OCR trigger loops in `backend/Code.js` to check `manga.lockedtranslator` for `pratchaya`; deployed GAS `@161`.
- **Slice 2:** Added `pratchaya` guard in `tools/translator/local_worker.py` and restarted `MangaHub-LocalTranslationWorker`.
- **Knowledge Summary:** `docs/SUMMARY_2026_12_04_SKIP_PRATCHAYA_OCR_AND_TRANSLATE.md`
