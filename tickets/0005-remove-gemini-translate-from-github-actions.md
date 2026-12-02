# 0005: Remove Gemini Auto-Translate from GitHub Actions Workflows

**Goal:** Remove Gemini auto-translation from all GitHub Actions workflows so the OCR pipeline completes reliably and notifies GAS immediately without failing on Free Tier quota/503 errors.
**Scope & Objective:** Remove the chained Gemini translate / deferred GAS notify / rolling-context commit steps from `.github/workflows/gdrive_ocr.yml` and remove the standalone `.github/workflows/gemini_translate.yml` workflow, while keeping `tools/translator/` intact for future use.
**Blocked by:** None (can start immediately)
**Status:** ready-for-agent

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Remove chained Gemini translate, deferred GAS notify, and rolling-context commit steps from `.github/workflows/gdrive_ocr.yml` so OCR notifies GAS directly upon completion (Verify -> `/scrutinize` -> `ship` -> commit)
- [ ] Slice 2: Delete standalone `.github/workflows/gemini_translate.yml` workflow (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [ ] `.github/workflows/gdrive_ocr.yml` runs OCR and notifies GAS directly (no `--defer-gas-notify`, no `tools.translator.cli`, no `GEMINI_API_KEY`)
- [ ] `.github/workflows/gemini_translate.yml` is removed from `.github/workflows/`
- [ ] No workflow under `.github/workflows/` references `tools.translator.cli` or `GEMINI_API_KEY`
- [ ] Every task slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

{Populated upon completion}
