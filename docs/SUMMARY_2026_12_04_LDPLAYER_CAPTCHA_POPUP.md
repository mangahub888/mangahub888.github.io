# Summary: LDPlayer CAPTCHA Detection & Automatic Window Pop-up (Ticket 0038)

**Date:** 2026-12-04  
**Ticket:** [0038-ldplayer-captcha-popup-for-user.md](../tickets/0038-ldplayer-captcha-popup-for-user.md)  
**Primary File:** [ldplayer_auto_runner.py](../tools/ldplayer_auto_runner.py)

## 1. Problem Encountered
When `tools/ldplayer_auto_runner.py` runs with `--hide`, LDPlayer is minimized in the background. If Tencent Comic (`com.qq.ac.android`) triggers a CAPTCHA or security verification screen (`VerifyCodePage`, `TCaptcha`, `安全验证`, slider puzzle), the user cannot see it, and the runner could fail or close LDPlayer before the user has a chance to solve the CAPTCHA.

## 2. Solution / How It Was Fixed
Added automated CAPTCHA detection, Win32 window pop-up, and user-wait handling in `tools/ldplayer_auto_runner.py`:
- **`restore_ldplayer_window()`**: Uses `ctypes.windll.user32.EnumWindows` matching LDPlayer window titles (`ldplayer`/`dnplayer`) or `dnplayer.exe` process image name (`QueryFullProcessImageNameW`), then calls `ShowWindow(hwnd, SW_RESTORE)`, `BringWindowToTop(hwnd)`, `SetForegroundWindow(hwnd)`, and plays an audible alert (`winsound.MessageBeep`).
- **`detect_captcha_in_dumpsys()` & `detect_captcha_screen()`**: Inspects `adb shell dumpsys window` (`mCurrentFocus` / `mFocusedApp`) for CAPTCHA/verification keywords (`captcha`, `tcaptcha`, `verify`, `security`, `slider`, `geetest`, `safecheck`).
- **`detect_captcha_in_stdout_line()`**: Monitors streamed pipeline stdout for CAPTCHA cues (`captcha`, `verify`, `verifycodepage`, `tcaptcha`, `验证`, `安全验证`, `滑动`, `请控制拼图块`).
- **Background Watcher & Wait Loop (`run_pipeline_round`, `wait_for_captcha_clear`)**:
  - Checks for CAPTCHA right after app launch and continuously via a background watcher thread + live stdout streaming during `tencent_ldplayer_pipeline.py --all-pending`.
  - On detection, restores LDPlayer to the foreground, prints a clear Thai/English banner (`⚠️ ตรวจพบ CAPTCHA! เด้งหน้าต่าง LDPlayer ขึ้นมาให้แล้ว กรุณากดยืนยันในหน้าต่าง LDPlayer...`), and waits up to `--captcha-timeout` (default `180`s) for the CAPTCHA to clear before closing LDPlayer.
  - Once cleared, logs confirmation and re-minimizes LDPlayer if `--hide` was passed.
- **Scrutinize Fix**: Guarded post-subprocess `wait_for_captcha_clear()` on an active `detect_captcha_screen()` check so a stdout-only trigger that already resolved during the pipeline run does not emit a duplicate popup banner on exit.

## 3. Data / Evidence Used to Solve It
- `python -m py_compile tools/ldplayer_auto_runner.py` -> exit code `0`.
- `python -u tools/ldplayer_auto_runner.py --help` -> confirmed `--captcha-timeout` (default `180`).
- Unit tests via `python -c` -> verified `detect_captcha_in_dumpsys`, `detect_captcha_in_stdout_line`, `wait_for_captcha_clear` (restore + poll + re-hide), and `run_pipeline_round` stdout trigger (`ALL_UNIT_TESTS_PASSED`).
