# 0022: Move `รอแปล` Handoff Status from `extractstatus` (QC ดึงคำ) to `ocrstatus` (ดึงคำออโต้)

**Goal:** Since `extractstatus` (QC ดึงคำ) is no longer used (auto-set to `skip`), move the Cloud OCR -> Local Worker `รอแปล` -> `เสร็จแล้ว` handoff to `ocrstatus` (ดึงคำออโต้, `step="ocr"`).

**Scope & Objective:**
- Slice 1: Update `tools/gdrive_ocr_job.py` (`step="ocr"`), `tools/translator/local_worker.py` (poll `ocrstatus` & update `step="ocr"`), and `frontend/src/components/modals/QueueModals.tsx` (show `กำลังดึง`/`รอแปล` for `step === "ocr"`). Verify with unit tests & frontend build, commit & push.

**Blocked by:** 0021
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Switch `รอแปล` handoff to `ocrstatus` (`step="ocr"`) across `gdrive_ocr_job.py`, `local_worker.py`, and `QueueModals.tsx` (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] `tools/gdrive_ocr_job.py` sets `ocrstatus = "รอแปล"` (`step="ocr"`) after `COMPLETE_MANGA_OCR` when `doc_url` is present
- [x] `tools/translator/local_worker.py` polls `ocrstatus == "รอแปล"` and updates `step="ocr"` to `"เสร็จแล้ว"` upon completion/skip
- [x] `QueueModals.tsx` exposes `กำลังดึง` and `รอแปล` for `step === "ocr"` and `npm --prefix frontend run build` passes
- [x] Verified, scrutinized, committed, pushed, and knowledge `.md` updated

## Resolution / Notes

- **Problem Encountered:** `extractstatus` (QC ดึงคำ) is no longer used and is auto-set to `skip`; the active column is `ocrstatus` (ดึงคำออโต้).
- **Solution:** Moved the `รอแปล` -> `เสร็จแล้ว` handoff to `ocrstatus` (`step="ocr"`) in `tools/gdrive_ocr_job.py`, `tools/translator/local_worker.py`, and `frontend/src/components/modals/QueueModals.tsx`.
- **Evidence:** Python unit tests verified `step="ocr"` payloads and `ocrstatus == "รอแปล"` polling; `npm --prefix frontend run build` passed with 0 errors.
