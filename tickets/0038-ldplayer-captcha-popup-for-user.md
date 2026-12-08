# 0038: LDPlayer CAPTCHA Detection & Automatic Window Pop-up

- **Status:** `done`
- **Blocked by:** None

## Goal
Add CAPTCHA detection and automatic LDPlayer window pop-up to `tools/ldplayer_auto_runner.py` so that when Tencent/QQ (`com.qq.ac.android`) displays a CAPTCHA or security verification screen (especially while running with `--hide`), the runner restores and brings LDPlayer to the foreground, alerts the user, and waits until the CAPTCHA is cleared (up to `--captcha-timeout`, default `180`s) without prematurely closing LDPlayer.

## Scope & Objective
1. **Slice 1:** Update `tools/ldplayer_auto_runner.py`:
   - Add `restore_ldplayer_window()` using Win32 `ctypes.windll.user32` (`EnumWindows` matching LDPlayer window title / `dnplayer.exe` process -> `ShowWindow(hwnd, SW_RESTORE)` + `SetForegroundWindow(hwnd)` + audible alert via `winsound.MessageBeep`).
   - Add `detect_captcha_screen(adb_path, serial)` checking `adb shell dumpsys window` (`mCurrentFocus` / `mFocusedApp`) for CAPTCHA/verification activities (`captcha`, `tcaptcha`, `verify`, `security`, `slider`, `geetest`, `safecheck`).
   - Add `wait_for_captcha_clear(adb_path, serial, timeout_s, hide)` that pops up LDPlayer, prints a clear Thai/English banner (`⚠️ ตรวจพบ CAPTCHA! เด้งหน้าต่าง LDPlayer ขึ้นมาให้แล้ว กรุณากดยืนยันในหน้าต่าง LDPlayer...`), polls `detect_captcha_screen` until cleared or timeout, and optionally re-minimizes if `--hide` was passed.
   - Add a background CAPTCHA watcher thread during `run_pipeline_round()` (plus post-app-launch check) that monitors both `detect_captcha_screen()` and streamed subprocess stdout lines for CAPTCHA cues (`captcha`, `verify`, `verifycodepage`, `tcaptcha`, `验证`, `安全验证`, `滑动`, `请控制拼图块`), triggering `restore_ldplayer_window()` + alert banner + wait loop when detected.
   - Add `--captcha-timeout` (default `180`s) CLI flag.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** `tools/ldplayer_auto_runner.py` — Verify (`py_compile`, `--help`, unit tests for `detect_captcha_screen` & watcher trigger) -> `/scrutinize` -> ship -> commit
- [x] **Step 6:** Write `docs/SUMMARY_2026_12_04_LDPLAYER_CAPTCHA_POPUP.md`, mark Ticket `0038` done, commit, and push `origin main`.

## Acceptance Criteria
1. `python -m py_compile tools/ldplayer_auto_runner.py` passes with exit code 0.
2. `python -u tools/ldplayer_auto_runner.py --help` shows `--captcha-timeout` (default `180`).
3. Unit tests confirm `detect_captcha_screen` matches CAPTCHA/verify activities in `dumpsys window` output and ignores normal activities, and confirm stdout keyword / watcher trigger logic invokes `restore_ldplayer_window()` and handles clear/re-hide cleanly.

## Resolution / Notes
- **Slice 1 (`4033e7c`):** Implemented `restore_ldplayer_window()`, `detect_captcha_in_dumpsys()`, `detect_captcha_screen()`, `detect_captcha_in_stdout_line()`, `alert_captcha_popup()`, `wait_for_captcha_clear()`, background watcher + live stdout streaming in `run_pipeline_round()`, post-launch CAPTCHA check, and `--captcha-timeout` (default `180`s). Verified with `py_compile`, `--help`, and unit tests (`ALL_UNIT_TESTS_PASSED`). Fixed duplicate post-exit banner caught during `/scrutinize`.
- **Step 6:** Documented in `docs/SUMMARY_2026_12_04_LDPLAYER_CAPTCHA_POPUP.md`, marked Ticket `0038` done, committed, and pushed to `origin main`.
