# 0034: Support Brand-New Empty Google Docs in Translator CLI + Re-queue Manga 103 Ch.1–8

- **Status:** `done`
- **Blocked by:** None

## Goal
Allow `tools/translator/cli.py` to translate brand-new manga titles whose Google Doc has no Glossary table and no reference chapter tabs yet, automatically creating the Tab 1 Glossary table from Part 2 new terms after translation. Then re-queue completed OCR chapters (Ch.1–8) of `The Illegitimate Son Became a Monster Summoner` (`mangaId: 103`) to `รอแปล` and restart `MangaHub-LocalTranslationWorker`.

## Scope & Objective
1. Update `tools/translator/cli.py` so `glossary.is_bootstrap_needed and not ref_tabs` logs an info message and proceeds to translate with an empty glossary instead of exiting with code `2`.
2. When `new_terms` is non-empty and `not glossary.has_table`, call `gws.write_glossary_table(doc_id, new_terms)` instead of `gws.append_glossary_rows(...)` so Tab 1 receives a proper 5-column Glossary table for subsequent chapters.
3. Re-queue all `ocrstatus == "เสร็จแล้ว"` items for `mangaId: 103` to `รอแปล` via GAS `UPDATE_QUEUE_STEP`, restart `MangaHub-LocalTranslationWorker`, and verify with `--dry-run --once`.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Support brand-new empty Google Docs in `tools/translator/cli.py` (`Verify -> /scrutinize -> ship -> commit`)
- [x] **Slice 2:** Re-queue `mangaId: 103` Ch.1–8 to `รอแปล`, restart `MangaHub-LocalTranslationWorker`, and verify `--dry-run --once` (`Verify -> /scrutinize -> ship`)
- [x] **Step 6:** Write `docs/SUMMARY_2026_12_03_EMPTY_DOC_TRANSLATOR_BOOTSTRAP.md`, update `Resolution / Notes`, mark `Status: done`, commit, and push to `origin main`.

## Acceptance Criteria
1. `python -m py_compile tools/translator/cli.py` passes cleanly.
2. End-to-end trace confirms both empty Doc (no table, no ref tabs) and normal Doc (existing table or ref tabs) behave correctly.
3. All `ocrstatus == "เสร็จแล้ว"` chapters for `mangaId: 103` are updated to `รอแปล`.
4. `MangaHub-LocalTranslationWorker` is restarted and confirmed `Running`, and `python -u -m tools.translator.local_worker --dry-run --once` detects the queued chapters.

## Resolution / Notes
- **Slice 1 (`5739e46`):** Updated `tools/translator/cli.py` to fall through with an empty glossary when `glossary.is_bootstrap_needed and not ref_tabs`, and to call `gws.write_glossary_table(doc_id, new_terms)` when `new_terms` is non-empty and `not glossary.has_table`. Verified with `py_compile`, import check, and end-to-end `/scrutinize` trace.
- **Slice 2:** Updated `mangaId: 103` Ch.1–8 (`1796297635598`..`1796300425088`) to `รอแปล` via GAS `UPDATE_QUEUE_STEP` (all `success`), restarted `MangaHub-LocalTranslationWorker` (`State: Running`), and confirmed `python -u -m tools.translator.local_worker --dry-run --once` detects all 11 queued chapters (`Ch.1`–`Ch.11`, `slug=manga-103`).
- **Step 6:** Recorded knowledge summary in [docs/SUMMARY_2026_12_03_EMPTY_DOC_TRANSLATOR_BOOTSTRAP.md](../docs/SUMMARY_2026_12_03_EMPTY_DOC_TRANSLATOR_BOOTSTRAP.md).
