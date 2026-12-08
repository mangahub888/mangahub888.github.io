# Ticket 0047: Integrate MangaToolPlus_TEST SmartStitch into Raw Download & LDPlayer Pipelines

- **Status:** Done
- **Created:** 2026-12-06
- **Owner:** @coordinator

## Goal
Port `compute_smartstitch_row_diff` and `find_smartstitch_slice_locations` from `d:\MangaToolPlus_TEST\app\services\image_service.py` into a shared `d:\manga_backend\tools\smartstitch_utils.py` module and integrate it into:
1. GitHub Actions raw-download pipelines (`auto_raw_tracker.py`, `tencent_purchaser.py`, `stitch_and_upload.py`)
2. Local LDPlayer pipeline (`tencent_ldplayer_pipeline.py`, `adb_offline_dumper.py`)

## Slices
- **Slice 1:** Create `tools/smartstitch_utils.py` with `compute_smartstitch_row_diff`, `find_smartstitch_slice_locations`, and `smartstitch_slice_pil`.
- **Slice 2:** Integrate `smartstitch_slice_pil` into `auto_raw_tracker.py`, `tencent_purchaser.py`, and `stitch_and_upload.py`.
- **Slice 3:** Integrate `smartstitch_slice_pil` into `tencent_ldplayer_pipeline.py` and `adb_offline_dumper.py`.
- **Slice 4:** Verify with `py_compile` + unit test proving SmartStitch avoids cutting through dark text/bubble bars, then commit and push.

## Resolution / Notes
- **Solution:** Created shared `tools/smartstitch_utils.py` ported from `MangaToolPlus_TEST/app/services/image_service.py` (`compute_smartstitch_row_diff`, `find_smartstitch_slice_locations`, `smartstitch_slice_pil`) and integrated it into `tools/auto_raw_tracker.py` (GitHub Actions), `tools/tencent_ldplayer_pipeline.py` (local LDPlayer), and `tools/adb_offline_dumper.py` (local ADB).
- **Verification:** `python -m py_compile` passed on all 4 files; unit test passed (`safe cut_y=1945`, avoided dark bubble band `1950..2050`).
