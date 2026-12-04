# 0041: Investigate Kuaikan Pipeline Failure

- **Status:** done
- **Blocked by:** None
- **Created:** 2026-12-04

## Goal
Identify why the Kuaikan pipeline (`kuaikan_auto_purchaser.yml` / `tools/kuaikan_playwright_purchaser.py`) is failing, pinpoint the exact error and root cause, and determine the required fix.

## Scope & Objective
- Inspect recent GitHub Actions runs for `kuaikan_auto_purchaser.yml`.
- Trace the failing step, error message, and relevant code path in `tools/kuaikan_playwright_purchaser.py` and `backend/Code.js`.
- Verify live latency of `GET_RAW_TRACKER_PENDING_CHAPTERS`.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Inspect recent Kuaikan pipeline runs/logs and trace the failure root cause (`Verify (Eval Gate) -> /scrutinize -> ship -> commit`)

## Acceptance Criteria
1. Exact failing run ID, step, and error message are captured.
2. Root cause is verified against the actual workflow/code path.
3. Findings and resolution/next steps are documented in this ticket and `docs/SUMMARY_2026_12_04_KUAIKAN_PIPELINE_FAILURE.md`.

## Resolution / Notes
- **Failing Runs:** GitHub Actions `kuaikan_auto_purchaser.yml` runs `47362812979` (2026-12-04T15:15:31Z, 3m1s) and `47280183214` (2026-12-04T06:17:36Z, 3m2s) both failed at `Run KuaiKan Playwright Purchaser` with `TimeoutError: The read operation timed out` at `tools/kuaikan_playwright_purchaser.py:54` (`call_gas("GET_RAW_TRACKER_PENDING_CHAPTERS")` with `timeout=45`, 3 retries = ~141s).
- **Verified Root Cause:** Live timing test of `GET_RAW_TRACKER_PENDING_CHAPTERS` returned `OK in 56.0 s status= success count= 3`. Because `56.0s > 45s`, every retry in `call_gas()` timed out. The latency spike comes from `backend/Code.js:5958-5961` (introduced in commit `6d7bea5` / Ticket 0030), where `hasRecentTitleWindow` causes `getRawTrackerPendingChapters()` to synchronously `UrlFetchApp.fetch()` every tracked manga that has any `chaptertitle` in `WorkQueue`.
- **Recommended Fixes:**
  1. Quick fix: Increase `call_gas()` timeout in `tools/kuaikan_playwright_purchaser.py` from `45`s to `120`s (or `180`s).
  2. Proper fix: Optimize `getRawTrackerPendingChapters()` in `backend/Code.js` (e.g. avoid fetching every manga when `rawCount <= currentChap`, hoist `getKuaikanSessionData()` outside the loop, or use `UrlFetchApp.fetchAll()`).
