# 0018: Fix `translationdocurl` Key Lookup & Add `--legacy-pending` Mode in Local Worker

**Goal:** Fix `extract_doc_url` in `tools/translator/local_worker.py` to read GAS's actual `translationdocurl` field, and add `--legacy-pending` mode so pre-0017 chapters (`ocrstatus == "เสร็จแล้ว"` and `translatestatus == "รอเริ่ม"`) can be translated directly by `local_worker.py`.

**Scope & Objective:**
- Slice 1: Add `translationdocurl` to `extract_doc_url` and add `--legacy-pending` flag in `tools/translator/local_worker.py`, verify against live GAS `--dry-run`, commit & push.

**Blocked by:** 0017
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Fix `translationdocurl` lookup + add `--legacy-pending` in `tools/translator/local_worker.py` (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] `extract_doc_url` resolves `translationdocurl` from GAS `manga` objects
- [x] `python -u -m tools.translator.local_worker --legacy-pending --dry-run` lists all matching pre-0017 chapters with valid `folder_id` and `doc_url`
- [x] Verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), committed, and knowledge `.md` updated

## Resolution / Notes

- **Problem Encountered:** Live GAS `GET_DASHBOARD_DATA` stores the manga reference doc URL under `translationdocurl`, not `docurl`, causing `extract_doc_url()` to return empty for all 14 legacy chapters.
- **Solution:** Added `translationdocurl` to `extract_doc_url()` and added `--legacy-pending` mode (with in-memory `processed_ids` deduplication) to `tools/translator/local_worker.py`.
- **Evidence:** `python -u -m tools.translator.local_worker --legacy-pending --dry-run` resolved all 14/14 pre-0017 chapters with valid `folder_id` and `translationdocurl`.
