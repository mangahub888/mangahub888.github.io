# Ticket 0054: Skip Already-Translated Chapters & Failure Cooldown Sleep in Local Worker

- **Status:** Done
- **Created:** 2026-12-20
- **Owner:** @coordinator
- **Blocked by:** none
- **Goal:** Prevent `local_worker.py` from picking up chapters whose `translatestatus` (or downstream `typesetstatus`/`publishstatus`/`poststatus`) is already done (`เสร็จแล้ว`/`done`) even when `ocrstatus` is stale at `รอแปล`, and skip the 600s `delay_seconds` inter-chapter sleep when a translation fails so one broken item cannot stall the queue.
- **Scope & Objective:**
  - In `tools/translator/local_worker.py`:
    - Add helper `_is_done_status(val: Any) -> bool` matching `เสร็จแล้ว` or `done` (case-insensitive, trimmed).
    - In `fetch_pending_jobs()` (non-legacy and legacy paths), skip any translate candidate where `translatestatus`, `typesetstatus`, `publishstatus`, or `poststatus` is already done (`_is_done_status`).
    - In `main()`, only sleep `delay_seconds` when `ok and not skipped` (do NOT sleep 600s after a failed translation).
  - Add unit tests in `tests/test_glossary_queue_worker.py` covering both fixes.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Update `tools/translator/local_worker.py` and add unit tests in `tests/test_glossary_queue_worker.py`.
- [x] **Slice 2:** Verify (`unittest`), `@verifier-t54` `scrutinize` (`ship`), commit, push, and restart `MangaHub-LocalTranslationWorker`.

## Acceptance Criteria
1. [x] A queue item with `ocrstatus='รอแปล'` and `translatestatus='เสร็จแล้ว'` (or done `typesetstatus`/`publishstatus`/`poststatus`) is NOT returned in `pending_translate`.
2. [x] When `process_one_item` returns `(False, rc, False)`, `main()` does NOT sleep `delay_seconds` before moving to the next eligible queue item.
3. [x] `python -m unittest discover -s tests -p "test_*.py" -v` exits `0`.

## Resolution / Notes
- **Solution:** Added `_is_done_status()` and gated `translate_ready` in `fetch_pending_jobs()` on `!already_translated_or_done` across `translatestatus`, `typesetstatus`, `publishstatus`, and `poststatus` (leaving `glossary_ready` unaffected); updated `main()` to skip `delay_seconds` sleep when `skipped or not ok`. Added unit tests in `tests/test_glossary_queue_worker.py`.
- **Verification Evidence:**
  - `python -m unittest discover -s tests -p "test_*.py" -v` -> Exit `0` (`Ran 52 tests in 0.506s — OK`)
  - `@verifier-t54` `scrutinize` -> `verdict: ship`
