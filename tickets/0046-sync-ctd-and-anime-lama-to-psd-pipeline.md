# Ticket 0046: Sync Anime-Manga LaMa & CTD Text Mask into PSD Pipeline

- **Status:** Done
- **Created:** 2026-12-06
- **Owner:** @coordinator

## Goal
Sync the updated inpainting models and Comic Text Detector (CTD) ONNX text-mask refinement from `d:\MangaToolPlus_TEST` into `d:\manga_backend\tools\export_psd_job.py` and `d:\manga_backend\models\`.

## Slices
- **Slice 1:** Copy `anime-manga-big-lama.pt` → `d:\manga_backend\models\big-lama.pt` (backing up original) and `comictextdetector.pt.onnx` → `d:\manga_backend\models\comictextdetector.pt.onnx`.
- **Slice 2:** Port `_get_ctd_mask_session` + `refine_text_mask_with_ctd` (with legacy CV fallback) into `d:\manga_backend\tools\export_psd_job.py` replacing the legacy-only CV stroke mask at lines 1566–1580.
- **Slice 3:** Run syntax check (`py_compile`) and an executable smoke test verifying CTD text mask + `StandaloneLama` on a sample bubble.

## Resolution / Notes
- **Problem:** `d:\manga_backend\tools\export_psd_job.py` still used legacy CV text-stroke mask (`diff_p > 28`) and the older `big-lama.pt` (`205,669,692` bytes) without `comictextdetector.pt.onnx`.
- **Solution:**
  1. Backed up `d:\manga_backend\models\big-lama.pt` → `big-lama-original.pt.bak` and copied `anime-manga-big-lama.pt` (`205,717,870` bytes) + `comictextdetector.pt.onnx` (`94,669,756` bytes) into `d:\manga_backend\models\`.
  2. Ported `_get_ctd_mask_session()` and `refine_text_mask_with_ctd()` into `d:\manga_backend\tools\export_psd_job.py` with legacy CV fallback.
- **Verification:** `python -m py_compile` + end-to-end smoke test (`CTD text-mask ready`, `big-lama.pt` on `cuda`, `SMOKE TEST PASSED | ctd_mask_px: 3532 | out_mean: 243.5`).
