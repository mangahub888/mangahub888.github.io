# Summary: Skip Pratchaya Locked Translator from OCR and Auto-Translate Loops

- **Date:** 2026-12-04
- **Ticket:** [0037-skip-pratchaya-locked-translator-from-ocr-and-translate.md](../tickets/0037-skip-pratchaya-locked-translator-from-ocr-and-translate.md)
- **Commits:**
  - Slice 1 (`backend/Code.js` + GAS deploy `@161`): `6f814b3`
  - Slice 2 (`tools/translator/local_worker.py`): *(see git log)*

## 1. Problem Encountered
Manga locked to translator `Pratchaya` (e.g. `ข้าคือจอมวายร้ายผู้ยิ่งใหญ่`, `lockedtranslator: 'Pratchaya'`) could still enter the GAS Cloud OCR loops when `q.translatorname` was empty on the queue row, because both `scheduledOcrTrigger` and `triggerNextPendingMangaOcr` only checked `q.translatorname` and ignored `manga.lockedtranslator`. `local_worker.py` also lacked a `pratchaya` guard.

## 2. Solution / How It Was Fixed
1. **GAS (`backend/Code.js`)**:
   - Updated both OCR trigger filters (lines 10155 and 11759) to look up `manga` in `mangaList` and check `String(q.translatorname || (manga && manga.lockedtranslator) || '').toLowerCase().includes('pratchaya')`.
   - Deployed GAS via `clasp push --force` and `clasp deploy -i AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw` (`@161`).
2. **Local Worker (`tools/translator/local_worker.py`)**:
   - Added a guard in `fetch_pending_translate_items()` to skip any queue item where `translatorname` or `manga.lockedtranslator` contains `pratchaya`.
   - Restarted `MangaHub-LocalTranslationWorker`.

## 3. Data / Evidence Used to Solve It
- `GET_DASHBOARD_DATA` identified 7 manga with `lockedtranslator: 'Pratchaya'`.
- `backend/Code.js:10155` and `11759` only inspected `q.translatorname`.
- `py_compile` passed and `MangaHub-LocalTranslationWorker` restarted (`State: Running`).
