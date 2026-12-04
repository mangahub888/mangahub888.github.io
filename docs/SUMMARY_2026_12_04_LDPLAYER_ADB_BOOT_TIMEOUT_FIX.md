# Summary: LDPlayer Auto-Runner ADB Boot Polling Timeout Fix (2026-12-04)

- **Ticket:** [0039-ldplayer-runner-catch-adb-boot-timeout.md](../tickets/0039-ldplayer-runner-catch-adb-boot-timeout.md)
- **Slice 1 Commit:** `6d33f43`
- **File Modified:** `tools/ldplayer_auto_runner.py`

## 1. Problem Encountered
During LDPlayer startup in `launch_ldplayer_with_retry()`, `subprocess.run([adb_path, "connect", target_addr], capture_output=True, timeout=8)` was called without exception handling. When `adbd` inside the booting emulator was still initializing, `adb connect` could hang past 8 seconds and raise `subprocess.TimeoutExpired`, immediately escaping `launch_ldplayer_with_retry()` on attempt 1 and aborting the entire download round before `boot_timeout` elapsed.

## 2. Solution / How It Was Fixed
- Added `_try_adb_connect(adb_path, target_addr, timeout=8)` in `tools/ldplayer_auto_runner.py` to catch `(subprocess.TimeoutExpired, OSError)`, log a warning, and return `False` instead of raising.
- Replaced bare `subprocess.run([adb_path, "connect", ...])` calls in both the already-running fast path and the boot polling loop inside `launch_ldplayer_with_retry()` with `_try_adb_connect()`.
- Wrapped `adb_command(..., "shell", "getprop sys.boot_completed")` calls in `launch_ldplayer_with_retry()` with `try/except (subprocess.TimeoutExpired, OSError)` as defense-in-depth so transient ADB errors never abort polling early.

## 3. Data / Evidence Used to Solve It
- `python -m py_compile tools/ldplayer_auto_runner.py` — exited 0.
- Unit test mocking `subprocess.run` to raise `subprocess.TimeoutExpired` on the first `adb connect` poll and succeed on the second poll:
  - Output: `UNIT_TEST_OK: recovered from TimeoutExpired on adb connect (calls=2, serial=127.0.0.1:5555)`.
- Confirmed `get_adb_devices()` and `adb_command()` (when `check=False`) already catch general exceptions, while bare `adb connect` in `launch_ldplayer_with_retry()` was the unguarded call site.
