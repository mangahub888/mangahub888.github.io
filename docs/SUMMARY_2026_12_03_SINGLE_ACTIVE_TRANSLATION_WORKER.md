# Summary: Single-Active Translator Worker Lease (Multi-Machine Election)

- **Date:** 2026-12-03
- **Ticket:** [0032-single-active-translator-worker-lease.md](../tickets/0032-single-active-translator-worker-lease.md)
- **Commits:**
  - Slice 1 (GAS lease actions): `dda387a`
  - Slice 2 (`local_worker.py` lease integration): `37d9567`

## 1. Problem Encountered
When more than one machine runs `tools/translator/local_worker.py` concurrently against the same MangaHub Google Apps Script (GAS) backend, multiple runners can poll `GET_DASHBOARD_DATA` simultaneously and attempt to translate the same `WorkQueue` chapter, causing duplicate work, Antigravity quota contention, and status race conditions.

## 2. Solution / How It Was Fixed
Implemented a lightweight, atomic leader-election lease across GAS and `local_worker.py`:

1. **GAS Fast-Path Lease Actions (`backend/Code.js`)**:
   - Added `CLAIM_TRANSLATOR_LEASE` and `RELEASE_TRANSLATOR_LEASE` fast-path handlers in `doPost` (right after passcode auth and `GET_DATA_VERSION`, before any Google Sheet reads or audit snapshots).
   - Guarded by `LockService.getScriptLock().waitLock(5000)` with `lock.releaseLock()` in `finally`.
   - Persisted in `PropertiesService.getScriptProperties()` under key `TRANSLATOR_WORKER_LEASE` with `{ workerId, claimedAt, expiresAt, expiresAtMs, updatedAt }`.
   - Uses GAS server-side `Date.now()` for expiry comparison to eliminate client clock skew; rejects non-holder release attempts unless `force: true`.
   - Deployed via `clasp push --force` and `clasp deploy -i AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw` (`@158`).

2. **Worker Integration (`tools/translator/local_worker.py`)**:
   - Added CLI flags `--worker-id` (default `socket.gethostname()`), `--lease-ttl` (default `max(900, delay_seconds + 300)`), and `--no-lease` (default `False`).
   - Added `claim_translator_lease()` and `release_translator_lease()` helpers.
   - Before each poll iteration (when not `--no-lease` and not `--dry-run`), the worker calls `CLAIM_TRANSLATOR_LEASE`.
   - If `acquired` is `False`, the worker logs a clear standby message (`Standby: another runner '<holder>' is currently active until ...`) and sleeps `poll_interval` without touching jobs.
   - Active runners renew the lease before starting a chapter and after finishing a chapter (before `delay_seconds` cooldown), and release it cleanly in a `finally` block on `KeyboardInterrupt` or `--once` exit.
   - `--dry-run` remains strictly read-only (`lease=OFF`), never claiming, stealing, or releasing the lease.
   - Restarted the live Windows Scheduled Task `MangaHub-LocalTranslationWorker` so production runs the updated worker.

## 3. Data / Evidence Used to Solve It
- **Live GAS Deployment:** `AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw` updated to `@158` via `clasp` 3.4.0.
- **Slice 1 Live GAS Verification:**
  - `CLAIM_TRANSLATOR_LEASE` by `test-worker-A` (`ttlSeconds=60`) -> `acquired: true`
  - `CLAIM_TRANSLATOR_LEASE` by `test-worker-B` while `A` active -> `acquired: false`, `workerId: test-worker-A`
  - `RELEASE_TRANSLATOR_LEASE` by `test-worker-B` -> `released: false`
  - `RELEASE_TRANSLATOR_LEASE` by `test-worker-A` -> `released: true`
  - `CLAIM_TRANSLATOR_LEASE` by `test-worker-B` -> `acquired: true`
  - `RELEASE_TRANSLATOR_LEASE` by `test-worker-B` -> `released: true`
- **Slice 2 Worker Verification:**
  - `python -m tools.translator.local_worker --dry-run --once` -> ran with `lease=OFF` and listed 3 pending items without mutating lease state.
  - Simulated two-worker election (`sim-worker-A` holding lease, `sim-worker-B --once` running) -> `sim-worker-B` logged `⏸️ Standby: another runner 'sim-worker-A' is currently active until ...` and exited without touching jobs.
- **Live Scheduled Task Verification:**
  - `Get-ScheduledTask -TaskName 'MangaHub-LocalTranslationWorker'` confirmed `State: Running` after restart.
