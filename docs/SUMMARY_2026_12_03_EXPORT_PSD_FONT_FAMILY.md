# Summary: Standardize Export PSD Default Font Family to "TF Lanna" (2026-12-03)

- **Ticket:** `tickets/0023-standardize-export-psd-font-family-tf-lanna.md`
- **Modified Files:** `.github/workflows/export_psd.yml`, `tools/export_psd_job.py`

## 1. Problem Encountered
The GitHub Actions workflow `.github/workflows/export_psd.yml` and `tools/export_psd_job.py` defaulted `font_family` to `"TF LANNA Bold"`, embedding the style in the family name even though `textLayersData` already sets `"weight": "bold"`.

## 2. Solution / How It Was Fixed
- Updated default `font_family` in `.github/workflows/export_psd.yml` (lines 33, 105) and `tools/export_psd_job.py` (lines 1035, 1907) to `"TF Lanna"`, matching the actual TTF family name (`nameID 1 = "TF Lanna"`).

## 3. Data / Evidence Used to Solve It
- Verified TTF `name` table for `TF Lanna*.ttf` (`nameID 1 = "TF Lanna"`).
- Verified `tools/export_psd_job.py` line 1739 already sets `"weight": "bold"`.
- Verified syntax via `python -m py_compile tools/export_psd_job.py` (`EXIT=0`).
