# 0042: Fix KuaiKan Pipeline GAS Timeout (Root Cause + Resilience)

- **Status:** done
- **Blocked by:** None
- **Created:** 2026-12-04

## Goal
Fix the root cause of `GET_RAW_TRACKER_PENDING_CHAPTERS` timing out in `kuaikan_auto_purchaser.yml` by parallelizing Kuaikan topic fetches in GAS and hardening the client timeout so the issue does not recur as the tracker list grows.

## Scope & Objective
- **Slice 1 (GAS Root Cause):** In `backend/Code.js` (`getRawTrackerPendingChapters`), hoist `getKuaikanSessionData()` outside the loop and batch-fetch Kuaikan & Tencent pages with `UrlFetchApp.fetchAll()` instead of sequential `UrlFetchApp.fetch()` calls.
- **Slice 2 (Client Resilience):** In `tools/kuaikan_playwright_purchaser.py` (`call_gas`), increase request timeout from `45`s to `120`s (configurable parameter) so temporary GAS spikes or future tracker growth won't trigger premature `TimeoutError`.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Optimize `getRawTrackerPendingChapters()` in `backend/Code.js` with `UrlFetchApp.fetchAll()` and hoisted session lookup (`Verify (Eval Gate) -> /scrutinize -> ship -> commit`)
- [x] **Slice 2:** Increase `call_gas()` timeout to `120`s in `tools/kuaikan_playwright_purchaser.py` (`Verify (Eval Gate) -> /scrutinize -> ship -> commit`)

## Acceptance Criteria
1. `backend/Code.js` passes JS syntax check (`node --check`) and deploys cleanly via `clasp`, reducing `GET_RAW_TRACKER_PENDING_CHAPTERS` latency well below 45s while returning the same pending chapter structure.
2. `tools/kuaikan_playwright_purchaser.py` passes `python -m py_compile` and uses `timeout=120` in `call_gas()`.
3. Both slices are verified, scrutinized, and micro-committed cleanly, with knowledge captured in `docs/SUMMARY_2026_12_04_KUAIKAN_PIPELINE_FAILURE.md`.

## Resolution / Notes
- **Slice 1 (`2da9ccd`):** Refactored `getRawTrackerPendingChapters()` in `backend/Code.js` to hoist `getKuaikanSessionData()` outside the loop and batch-fetch all Kuaikan/Tencent URLs concurrently via `UrlFetchApp.fetchAll()` (with per-request fallback on batch error). Verified with `node --check backend/Code.js` (`JS_SYNTAX_OK`), deployed to GAS `@163`, and benchmarked live: **`56.0s -> 16.1s`** (3.5× faster, identical `status=success count=3`).
- **Slice 2:** Increased `call_gas()` default `timeout` from `45`s to `120`s (configurable) in `tools/kuaikan_playwright_purchaser.py`. Verified with `python -m py_compile` (`PY_COMPILE_OK`).
