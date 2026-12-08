# 0040: Fix Invisible LDPlayer Window Launch (`MainWindowHandle == 0`)

- **Status:** done
- **Blocked by:** None

## Goal
Ensure that when `tools/ldplayer_auto_runner.py` launches LDPlayer with `hide=False`, `dnplayer.exe` opens with a visible interactive desktop/taskbar window (`MainWindowHandle != 0`), and that `restore_ldplayer_window()` can also unhide/restore hidden LDPlayer windows.

## Scope & Objective
- Add a Windows-aware `_launch_ldconsole(ldconsole_path, index, hide)` helper in `tools/ldplayer_auto_runner.py`:
  - When `hide=False` on Windows, launch via `ctypes.windll.shell32.ShellExecuteW(None, "open", ldconsole_path, f"launch --index {index}", None, 1)` (`SW_SHOWNORMAL = 1`) so `dnplayer.exe` does not inherit hidden window flags from a background/piped parent process.
  - When `hide=True` (or non-Windows), keep `subprocess.run([ldconsole_path, "launch", "--index", str(index)], ...)`.
- Update `restore_ldplayer_window()` so it can restore hidden (`SW_HIDE`) LDPlayer windows that have a non-empty window title (not just currently visible windows).

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Add `_launch_ldconsole()` visible launch path and improve `restore_ldplayer_window()` in `tools/ldplayer_auto_runner.py`. (`e7516e1`)
  - Verify (Eval Gate): `python -m py_compile tools/ldplayer_auto_runner.py` + live launch test confirming `dnplayer.exe` has `MainWindowHandle != 0` and non-empty `MainWindowTitle`, followed by clean `quit --index 0`.
  - `/scrutinize` -> ship -> micro-commit.

## Acceptance Criteria
1. Launching LDPlayer via `_launch_ldconsole(..., hide=False)` produces a running `dnplayer.exe` with `MainWindowHandle != 0` and a visible window title.
2. `restore_ldplayer_window()` can unhide and foreground a hidden LDPlayer window.
3. `python -m py_compile tools/ldplayer_auto_runner.py` passes cleanly.
4. Knowledge summary written to `docs/SUMMARY_2026_12_04_LDPLAYER_VISIBLE_WINDOW_LAUNCH.md` and pushed to `origin main`.

## Resolution / Notes
- Added `_launch_ldconsole()` using `ShellExecuteW(..., SW_SHOWNORMAL=1)` when `hide=False` on Windows and updated `restore_ldplayer_window()` to unhide titled LDPlayer windows (`e7516e1`).
- Verified with `py_compile` and live launch (`dnplayer.exe` PID `33296`, `MainWindowHandle=3805388`), followed by clean shutdown (`dnplayer_count=0`).
- Knowledge summary recorded in `docs/SUMMARY_2026_12_04_LDPLAYER_VISIBLE_WINDOW_LAUNCH.md`.
