# 0039: Catch ADB Boot Polling TimeoutExpired in LDPlayer Auto-Runner

- **Status:** done
- **Blocked by:** None

## Goal
Prevent transient `subprocess.TimeoutExpired` (and `OSError`) exceptions from `adb connect`, `adb devices`, or `getprop sys.boot_completed` during LDPlayer boot polling from escaping `launch_ldplayer_with_retry()` and aborting the runner on attempt 1.

## Scope & Objective
- Inspect `launch_ldplayer_with_retry()` and ADB subprocess calls (`adb connect`, `adb devices`, `getprop sys.boot_completed`, `am start`, `pidof`, `am force-stop`) in `tools/ldplayer_auto_runner.py`.
- Wrap transient ADB polling calls so `subprocess.TimeoutExpired` and `OSError` are caught and logged while continuing to poll until `boot_timeout`.
- Keep changes minimal and surgical (no unrelated edits).

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Wrap transient ADB boot polling calls in `tools/ldplayer_auto_runner.py` to catch `(subprocess.TimeoutExpired, OSError)` and continue polling until `boot_timeout`. (`6d33f43`)
  - Verify (Eval Gate): `python -m py_compile tools/ldplayer_auto_runner.py` + unit test simulating `subprocess.TimeoutExpired` on `adb connect` confirming polling continues and succeeds on next poll.
  - `/scrutinize` -> ship -> micro-commit.

## Acceptance Criteria
1. `subprocess.TimeoutExpired` or `OSError` on `adb connect` / `getprop sys.boot_completed` in `launch_ldplayer_with_retry()` (both fast path and boot polling loop) never escapes early; polling continues until `boot_timeout`.
2. `python -m py_compile tools/ldplayer_auto_runner.py` passes cleanly.
3. Unit test simulating `subprocess.TimeoutExpired` on `adb connect` passes and proves polling recovers on the subsequent poll.
4. Knowledge summary written to `docs/SUMMARY_2026_12_04_LDPLAYER_ADB_BOOT_TIMEOUT_FIX.md` and pushed to `origin main`.

## Resolution / Notes
- Implemented `_try_adb_connect()` and wrapped `getprop sys.boot_completed` in `launch_ldplayer_with_retry()` (`6d33f43`).
- Verified with `py_compile` and unit test (`UNIT_TEST_OK: recovered from TimeoutExpired on adb connect (calls=2, serial=127.0.0.1:5555)`).
- Knowledge summary recorded in `docs/SUMMARY_2026_12_04_LDPLAYER_ADB_BOOT_TIMEOUT_FIX.md`.
