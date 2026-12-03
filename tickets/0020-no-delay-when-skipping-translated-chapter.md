# 0020: Skip 10-Minute Delay When Chapter Is Already Translated

**Goal:** Avoid waiting `--delay-seconds` (600s) when `local_worker.py` skips a chapter that already has a translated `.txt` file in Google Drive; only apply the 10-minute delay after an actual translation run.

**Scope & Objective:**
- Slice 1: Return `skipped` flag from `process_one_item()` in `tools/translator/local_worker.py` and bypass the post-chapter sleep in `main()` when `skipped` is `True`. Unit-test, commit & push, and restart live worker.

**Blocked by:** 0019
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Bypass `--delay-seconds` sleep when a chapter is skipped in `tools/translator/local_worker.py` (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] `process_one_item()` indicates when a chapter was skipped due to an existing translated Drive file
- [x] `main()` immediately advances to the next chapter without sleeping `delay_seconds` when `skipped` is `True`
- [x] Verified with unit test, passed `/scrutinize` -> `ship`, committed & pushed, and live worker restarted

## Resolution / Notes

- **Problem Encountered:** Skipping an already-translated chapter still waited 600s (`--delay-seconds`) before checking the next chapter.
- **Solution:** Updated `process_one_item()` in `tools/translator/local_worker.py` to return `(ok, rc, skipped)` and bypassed `time.sleep(args.delay_seconds)` in `main()` when `skipped=True`.
- **Evidence:** Unit test verified `skipped=True` vs `skipped=False` return values; live worker restarted with the updated code.
