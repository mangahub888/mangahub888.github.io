# Summary: LDPlayer Auto-Download Runner (Ticket 0037)

- **Date:** 2026-12-04
- **Ticket:** `tickets/0037-ldplayer-auto-download-runner.md`
- **Files Added:**
  - `tools/ldplayer_auto_runner.py`
  - `tools/install_ldplayer_runner_startup.ps1`

## 1. Problem Encountered
- Running `tools/tencent_ldplayer_pipeline.py --all-pending` manually required keeping LDPlayer open or manually booting/closing it, consuming RAM/CPU when no Tencent chapters were pending in GAS WorkQueue.
- During initial dry-run verification of `tools/ldplayer_auto_runner.py`, pending items printed `Unknown — Ch.<N> (comic_id=?)` because `query_pending_gas_queue()` populates lowercase non-underscored keys (`manganame`, `mangaid`, `comicid`) rather than `manga_name` / `comic_id`.

## 2. Solution / How It Was Fixed
- Built `tools/ldplayer_auto_runner.py` with:
  1. **Zero-Cost Pre-flight GAS Scan:** Calls `query_pending_gas_queue()` before launching LDPlayer; skips emulator boot when 0 items are pending or when `--dry-run` is set.
  2. **LDPlayer Launch Retry (`--max-launch-retries`, default `3`):** Polls `adb connect 127.0.0.1:<5555 + index*2>` and `getprop sys.boot_completed == 1` up to `--boot-timeout` (default `90`s), cleanly quitting LDPlayer on failure before retrying.
  3. **Frida & App Launch Retry (`--max-app-retries`, default `3`):** Calls `ensure_frida_server()`, launches `com.qq.ac.android/.splash.SplashActivity`, and polls `pidof com.qq.ac.android` up to 15s (with `am force-stop` + 3s wait on retry).
  4. **Isolated Subprocess Execution:** Runs `python -u tools/tencent_ldplayer_pipeline.py --all-pending` per round so Frida sessions and memory are cleanly isolated.
  5. **Guaranteed Shutdown (`finally`):** Always runs `ldconsole.exe quit --index <idx>` (polling `isrunning` up to 15s with `quitall` fallback) unless `--keep-open` is passed.
  6. **Key Mapping Fix:** Updated pending-item logging to read `manganame` / `mangaid` / `comicid` (with underscore fallbacks).
- Built `tools/install_ldplayer_runner_startup.ps1` to register/unregister Windows Scheduled Task `MangaHub-LDPlayerAutoRunner` (`AtLogon`) with `-Interval`, `-Hide`, and `-Uninstall`.

## 3. Data / Evidence Used to Solve It
- `tools/tencent_ldplayer_pipeline.py` (`query_pending_gas_queue` at L1559-L1622, `find_tool`, `ADB_CANDIDATES`, `LDCONSOLE_CANDIDATES`, `ensure_frida_server`, `hide_ldplayer_window`).
- Verification commands passed:
  - `python -m py_compile tools/ldplayer_auto_runner.py` → exit 0 (`PY_COMPILE_OK`)
  - `python -u tools/ldplayer_auto_runner.py --help` → exit 0 (all 11 CLI flags verified)
  - `python -u tools/ldplayer_auto_runner.py --dry-run --once` → exit 0 (found 5 pending Tencent chapters from GAS WorkQueue without launching LDPlayer)
  - PowerShell AST parser check on `tools/install_ldplayer_runner_startup.ps1` → `PS_SYNTAX_OK (0 errors)`
