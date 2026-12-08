# Summary: KuaiKan Pipeline Failure & Fix (Tickets 0041–0042)

- **Date:** 2026-12-04
- **Tickets:** `tickets/0041-investigate-kuaikan-pipeline-failure.md`, `tickets/0042-fix-kuaikan-gas-pending-timeout.md`

## 1. Problem Encountered
- Scheduled GitHub Actions workflow `.github/workflows/kuaikan_auto_purchaser.yml` failed twice on 2026-12-04:
  - Run `47362812979` (`15:15:31Z`, 3m1s)
  - Run `47280183214` (`06:17:36Z`, 3m2s)
- Both failed in step `Run KuaiKan Playwright Purchaser` with:
  ```
  File ".../tools/kuaikan_playwright_purchaser.py", line 373, in main
    res = call_gas("GET_RAW_TRACKER_PENDING_CHAPTERS")
  File ".../tools/kuaikan_playwright_purchaser.py", line 54, in call_gas
    with urllib.request.urlopen(req, timeout=45) as resp:
  TimeoutError: The read operation timed out
  ```

## 2. Solution / How It Was Fixed
- **Root Cause:** `backend/Code.js` (`getRawTrackerPendingChapters`, modified in commit `6d7bea5` / Ticket 0030) fetched Kuaikan & Tencent pages sequentially via `UrlFetchApp.fetch()` and called `getKuaikanSessionData()` inside the loop for every manga with recent titles in `WorkQueue`, pushing GAS latency to **56.0s** — exceeding the `45`s `urllib` timeout in `tools/kuaikan_playwright_purchaser.py`.
- **Fix Applied (Ticket 0042):**
  1. **GAS Root Cause (`backend/Code.js`, deployed `@163`):** Hoisted `getKuaikanSessionData()` outside the loop and replaced sequential `UrlFetchApp.fetch()` calls with parallel `UrlFetchApp.fetchAll()` (with per-request fallback if `fetchAll` throws). Latency dropped from **56.0s → 16.1s** (3.5× faster, identical `count=3`).
  2. **Client Resilience (`tools/kuaikan_playwright_purchaser.py`):** Increased `call_gas()` default timeout from `45`s to `120`s (configurable `timeout: int = 120`) to absorb future tracker growth or temporary GAS latency spikes.

## 3. Data / Evidence Used to Solve It
- `gh run view 47362812979 --log-failed` & `gh run view 47280183214 --log-failed`
- Live latency before fix: `OK in 56.0 s status= success count= 3`
- Live latency after GAS `@163` deploy: `OK in 16.1 s status= success count= 3`
- Verification commands passed:
  - `node --check backend/Code.js` → `JS_SYNTAX_OK`
  - `clasp push -f` + `clasp deploy -i AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw` → `@163`
  - `python -m py_compile tools/kuaikan_playwright_purchaser.py` → `PY_COMPILE_OK`
