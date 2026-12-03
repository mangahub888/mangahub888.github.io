# 0032: Single-Active Translator Worker Lease (Multi-Machine Election)

- **Status:** `ready-for-agent`
- **Blocked by:** `None`

## Goal
Ensure that when more than one machine runs `local_worker.py` concurrently, only one active runner claims and executes translation jobs while other online runners remain in standby and automatically take over if the active runner goes offline.

## Scope & Objective
1. Provide a lightweight, atomic leader-election lease in Google Apps Script (`backend/Code.js`) backed by `LockService.getScriptLock()` and `PropertiesService.getScriptProperties()`.
2. Update `tools/translator/local_worker.py` to acquire, renew, and cleanly release the lease so only one machine processes translation jobs at a time while standby machines poll safely without touching jobs.
3. Restart the live Windows Scheduled Task `MangaHub-LocalTranslationWorker` after verification so production uses the updated worker.

## Task Slices & Micro-Commit Checklist

### Slice 1: GAS Lease Actions (`CLAIM_TRANSLATOR_LEASE` & `RELEASE_TRANSLATOR_LEASE`)
- [ ] Add `CLAIM_TRANSLATOR_LEASE` and `RELEASE_TRANSLATOR_LEASE` fast-path actions in `backend/Code.js` guarded by `LockService.getScriptLock().waitLock(5000)` and persisted in `PropertiesService.getScriptProperties()` under `TRANSLATOR_WORKER_LEASE` (`{ workerId, claimedAt, expiresAt }`).
- [ ] Check `clasp` configuration/auth; if available, `clasp push` and deploy to the live GAS Web App URL.
- [ ] Verify against the live GAS Web App URL: claim by `worker-A`, reject `worker-B` while active, release `worker-A`, claim by `worker-B`, release `worker-B`.
- [ ] `Verify -> /scrutinize -> ship -> commit`

### Slice 2: `local_worker.py` Lease Integration & Live Task Restart
- [ ] Add `--worker-id` (default `socket.gethostname()`), `--lease-ttl` (default `900`s, or `max(900, delay_seconds + 300)`), and `--no-lease` (default `False`).
- [ ] Acquire lease before polling/processing each loop iteration (unless `--no-lease` or `--dry-run`); if not acquired, log standby message and sleep `poll_interval` without touching jobs.
- [ ] Renew lease before starting a chapter and after finishing a chapter (before `delay_seconds` cooldown).
- [ ] Release lease in a `finally` block on clean exit (`KeyboardInterrupt` / `--once`).
- [ ] Keep `--dry-run` strictly read-only / non-mutating (never claim/steal/release lease).
- [ ] Verify with two simulated worker IDs + `--dry-run --once` test.
- [ ] Restart Windows Scheduled Task `MangaHub-LocalTranslationWorker` and verify it runs cleanly.
- [ ] `Verify -> /scrutinize -> ship -> commit`

## Acceptance Criteria
- Only one machine holds `TRANSLATOR_WORKER_LEASE` at any time; a second machine receives `acquired: false` with the current holder and `expiresAt` until the lease expires or is released.
- Active runner renews its lease across chapter processing and cooldowns, and releases it on clean shutdown.
- Standby runners log a clear standby message and do not claim or mutate jobs.
- `--dry-run` never mutates lease state.
- Live `MangaHub-LocalTranslationWorker` scheduled task is restarted and running the updated worker.

## Resolution / Notes
*(To be populated upon completion)*
