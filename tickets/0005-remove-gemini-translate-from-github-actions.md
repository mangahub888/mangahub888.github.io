# 0005: Remove Gemini Auto-Translate from GitHub Actions Workflows

**Goal:** Remove Gemini auto-translation from all GitHub Actions workflows so the OCR pipeline completes reliably and notifies GAS immediately without failing on Free Tier quota/503 errors.
**Scope & Objective:** Remove the chained Gemini translate / deferred GAS notify / rolling-context commit steps from `.github/workflows/gdrive_ocr.yml` and remove the standalone `.github/workflows/gemini_translate.yml` workflow, while keeping `tools/translator/` intact for future use.
**Blocked by:** None (can start immediately)
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Remove chained Gemini translate, deferred GAS notify, and rolling-context commit steps from `.github/workflows/gdrive_ocr.yml` so OCR notifies GAS directly upon completion (Verify -> `/scrutinize` -> `ship` -> commit)
- [x] Slice 2: Delete standalone `.github/workflows/gemini_translate.yml` workflow (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] `.github/workflows/gdrive_ocr.yml` runs OCR and notifies GAS directly (no `--defer-gas-notify`, no `tools.translator.cli`, no `GEMINI_API_KEY`)
- [x] `.github/workflows/gemini_translate.yml` is removed from `.github/workflows/`
- [x] No workflow under `.github/workflows/` references `tools.translator.cli` or `GEMINI_API_KEY`
- [x] Every task slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

- **Problem Encountered:** Gemini auto-translate in GitHub Actions (`gdrive_ocr.yml`) failed with `429 RESOURCE_EXHAUSTED` (Free Tier `limit: 0` on `gemini-4-neon`, Run `46858076737`) and `503 UNAVAILABLE` (high demand on `gemini-3.8-flash`, Run `46872301416`). Because GAS notification was deferred until after translation, failures left the UI queue stuck at `กำลังทำ`.
- **Solution:** Removed Gemini auto-translate, `--defer-gas-notify`, deferred GAS notify, and rolling-context commit steps from `.github/workflows/gdrive_ocr.yml` (Slice 1, commit `dc74ac4`) and deleted `.github/workflows/gemini_translate.yml` (Slice 2). `tools/translator/` is kept intact in the repo for future use if paid API billing is enabled.
- **Evidence:** GitHub Actions runs `46858076737`, `46869045896`, `46872301416`; `Select-String` across `.github/workflows/*` confirmed zero remaining references to `translator|gemini_translate|GEMINI_API_KEY|defer-gas-notify`.
