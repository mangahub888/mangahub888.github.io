# Summary: LDPlayer Visible Window Launch Fix (2026-12-04)

- **Ticket:** [0040-ldplayer-runner-visible-window-launch.md](../tickets/0040-ldplayer-runner-visible-window-launch.md)
- **Slice 1 Commit:** `e7516e1`
- **File Modified:** `tools/ldplayer_auto_runner.py`

## 1. Problem Encountered
When `tools/ldplayer_auto_runner.py --once` (without `--hide`) launched LDPlayer via `subprocess.run([ldconsole_path, "launch", "--index", str(index)], capture_output=True, timeout=15)` from a background/piped shell on Windows, `dnplayer.exe` started running (`PID 2792`) with `MainWindowHandle == 0` and was completely invisible on the desktop and taskbar. Additionally, `restore_ldplayer_window()` skipped any window where `IsWindowVisible(hwnd)` was `False`, preventing it from unhiding hidden LDPlayer windows.

## 2. Solution / How It Was Fixed
- Added `_launch_ldconsole(ldconsole_path, index, hide)` in `tools/ldplayer_auto_runner.py`:
  - When `hide=False` on Windows (`sys.platform == "win32"`), calls `ctypes.windll.shell32.ShellExecuteW(None, "open", ldconsole_path, f"launch --index {index}", None, 1)` (`SW_SHOWNORMAL = 1`) so LDPlayer launches in the interactive desktop with a visible taskbar window.
  - When `hide=True` (or non-Windows), preserves the existing `subprocess.run(...)` path.
- Updated `restore_ldplayer_window()` to allow restoring hidden (`SW_HIDE`) windows whose title matches `ldplayer` / `dnplayer` (while still skipping untitled invisible helper/IME windows where `length == 0`).

## 3. Data / Evidence Used to Solve It
- Before fix: `Get-Process dnplayer | Select Id, MainWindowTitle, MainWindowHandle` -> `Id=2792, MainWindowTitle="", MainWindowHandle=0`.
- After fix:
  - `python -m py_compile tools/ldplayer_auto_runner.py` -> exit 0.
  - Live `_launch_ldconsole(r'C:\LDPlayer\LDPlayer9\ldconsole.exe', 0, False)` -> `Id=33296, MainWindowHandle=3805388` (`!= 0`).
  - Clean shutdown verified via `ldconsole.exe quit` / `quitall` -> `dnplayer_count=0`.
