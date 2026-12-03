# 0023: Standardize Export PSD Default Font Family to "TF Lanna"

- **Status:** done
- **Blocked by:** none

## Goal
Standardize the default `font_family` in the GitHub Actions PSD/MTP export pipeline from `"TF LANNA Bold"` (which embeds the style in the family name) to `"TF Lanna"` (matching the actual TTF family name, since `textLayersData` already sets `"weight": "bold"`).

## Scope & Objective
- Update default `font_family` in `.github/workflows/export_psd.yml` from `'TF LANNA Bold'` to `'TF Lanna'`.
- Update default `--font` and fallback `font_family` in `tools/export_psd_job.py` from `"TF LANNA Bold"` to `"TF Lanna"`.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Update default font family to `"TF Lanna"` in `.github/workflows/export_psd.yml` and `tools/export_psd_job.py`.
  - Verify -> `/scrutinize` -> ship -> commit

## Acceptance Criteria
1. `.github/workflows/export_psd.yml` uses `'TF Lanna'` as the default `font_family`.
2. `tools/export_psd_job.py` uses `"TF Lanna"` as the default `--font` and `font_family` fallback while keeping `"weight": "bold"` on `textLayersData`.
3. `python -m py_compile tools/export_psd_job.py` passes with exit 0.

## Resolution / Notes
- Updated default `font_family` from `"TF LANNA Bold"` to `"TF Lanna"` in `.github/workflows/export_psd.yml` and `tools/export_psd_job.py` (`textLayersData` already sets `"weight": "bold"`).
- Verified with `python -m py_compile tools/export_psd_job.py` (exit 0).
