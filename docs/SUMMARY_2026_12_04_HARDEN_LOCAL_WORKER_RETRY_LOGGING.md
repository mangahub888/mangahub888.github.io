# Summary: Harden Local Translation Worker with Crash Guard, Retry, and File Logging

- **Date:** 2026-12-04
- **Ticket:** [0038-harden-local-worker-retry-and-file-logging.md](../tickets/0038-harden-local-worker-retry-and-file-logging.md)

## 1. Problem Encountered
The Windows Scheduled Task `MangaHub-LocalTranslationWorker` stopped with `LastTaskResult: 1` (unhandled Python exception) after translating up to Ch.28. `process_one_item()` in `tools/translator/local_worker.py` was not wrapped in `try/except`, `update_extract_status()` had no retry on transient GAS HTTP/timeout errors, and stdout/stderr were not persisted to a log file.

## 2. Solution / How It Was Fixed
Updated `tools/translator/local_worker.py`:
1. **UTF-8 File Logging**: Added `_TeeStream` and `_setup_file_logging()` with `--log-file` (default `logs/local_worker.log`) to mirror all stdout/stderr output and tracebacks to disk with immediate flush.
2. **GAS Update Retry**: Added retry loop (`retries=3`, linear backoff `5s * attempt`) inside `update_extract_status()` to survive transient GAS network/HTTP failures.
3. **Loop Crash Guard**: Wrapped `process_one_item()` in `main()` with `try ... except Exception:` that logs the full traceback, discards the failed `queue_id` from `processed_ids` so it retries on the next poll, and sleeps `poll_interval` instead of terminating.
4. **Restarted Worker**: Started `MangaHub-LocalTranslationWorker` (`State: Running`).

## 3. Data / Evidence Used to Solve It
- `Get-ScheduledTaskInfo -TaskName 'MangaHub-LocalTranslationWorker'` showed `LastTaskResult: 1`.
- Unit test confirmed `update_extract_status()` retried 3 times on simulated transient errors and returned `True` on attempt 3.
- `--dry-run --once` confirmed `logs/local_worker.log` is created and written cleanly.
- `MangaHub-LocalTranslationWorker` restarted (`State: Running`).
