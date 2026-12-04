# 0038: Harden Local Translation Worker with Crash Guard, Retry, and File Logging

- **Status:** `done`
- **Blocked by:** None

## Goal
Prevent `tools/translator/local_worker.py` from terminating on transient errors by wrapping `process_one_item` in `try/except`, adding retries to GAS status updates, and teeing stdout/stderr to `logs/local_worker.log`.

## Scope & Objective
1. `tools/translator/local_worker.py`:
   - Add a UTF-8 `_TeeStream` helper (enabled in `main()` via `--log-file`, default `logs/local_worker.log`) so all stdout/stderr output and tracebacks are persisted to disk.
   - Add retry with backoff (`retries=3`, `retry_delay=5.0`) to `update_extract_status()` for transient network/GAS failures.
   - Wrap `process_one_item()` in `main()` with `try ... except Exception:` that logs the full traceback, removes the failed `queue_id` from `processed_ids` so it can be retried, and sleeps `poll_interval` instead of exiting.

## Task Slices & Micro-Commit Checklist
- [ ] **Slice 1:** Add file logging, `update_extract_status` retry, and `process_one_item` crash guard in `tools/translator/local_worker.py` -> Verify -> `/scrutinize` -> ship -> commit + restart worker + Knowledge `.md`

## Acceptance Criteria
1. `update_extract_status()` retries up to 3 times on transient exceptions before failing.
2. An unhandled exception inside `process_one_item()` is caught in `main()`, logged with traceback, and does not terminate the worker loop.
3. Running `local_worker.py` writes timestamped UTF-8 logs to `logs/local_worker.log`.
4. `MangaHub-LocalTranslationWorker` is restarted and `Running`.

## Resolution / Notes
- **Slice 1:** Added `_TeeStream` file logging (`logs/local_worker.log`), 3-attempt retry in `update_extract_status()`, and `try/except` crash guard around `process_one_item()` in `tools/translator/local_worker.py`. Restarted `MangaHub-LocalTranslationWorker`.
- **Knowledge Summary:** `docs/SUMMARY_2026_12_04_HARDEN_LOCAL_WORKER_RETRY_LOGGING.md`
