# 0019: Skip Already-Translated Chapters by Checking Drive Folder Pattern

**Goal:** Before invoking `tools.translator.cli`, inspect the chapter's Google Drive folder and skip any chapter that already has a translated `.txt` file matching the `(ชั่วคราว ... ห้าม...ลงคำ)` pattern (e.g., `(ชั่วคราว ห้ามใช้ลงคำ).txt`).

**Scope & Objective:**
- Slice 1: Add `is_translated_output_filename()` and Drive folder check in `tools/translator/local_worker.py` (gracefully degrades if Drive client is unavailable), unit-test, commit & push.

**Blocked by:** 0018
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Add Drive folder already-translated check in `tools/translator/local_worker.py` with unit tests (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] `is_translated_output_filename()` matches `.txt` files containing `ชั่วคราว` and `ห้าม` (e.g. `12 (ชั่วคราว ห้ามใช้ลงคำ).txt`, `12 (ชั่วคราว ห้ามลงคำ).txt`) and ignores `.mtp` or raw OCR `.txt` files
- [x] `local_worker.py` skips translating any chapter whose Drive folder already contains a matching translated file (and logs the matched filename)
- [x] Verified with unit tests, passed `/scrutinize` -> `ship`, committed, and knowledge `.md` updated

## Resolution / Notes

- **Problem Encountered:** Legacy or retried chapters that already had a translated `.txt` file (`(ชั่วคราว ห้ามใช้ลงคำ).txt`) in their Drive folder could be re-translated unnecessarily.
- **Solution:** Added `is_translated_output_filename()` and `find_existing_translated_file()` in `tools/translator/local_worker.py`; when a matching `.txt` file is found in the chapter's Drive folder, `process_one_item()` skips translation and marks `extractstatus = "เสร็จแล้ว"`.
- **Evidence:** Unit test verified pattern matching (`.txt` with `ชั่วคราว` + `ห้าม`, ignoring `.mtp` and `_ocr.txt`) and confirmed `subprocess.run` is skipped when a match exists.
