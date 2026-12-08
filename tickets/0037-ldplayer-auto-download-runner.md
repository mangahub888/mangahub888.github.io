# 0037: LDPlayer Auto-Download Runner

- **Status:** `done`
- **Blocked by:** None

## Goal
Automate on-demand Tencent Comic (`ac.qq.com`) raw downloads via LDPlayer with zero idle emulator overhead: poll GAS WorkQueue first, boot LDPlayer only when pending Tencent chapters exist, prepare Frida & `com.qq.ac.android` with retries, run `tools/tencent_ldplayer_pipeline.py --all-pending` in an isolated subprocess, and guarantee clean LDPlayer shutdown afterwards.

## Scope & Objective
1. **Slice 1:** Create `tools/ldplayer_auto_runner.py` with pre-flight GAS queue scan, LDPlayer launch/boot retry, Frida + app launch retry (`pidof` polling), isolated pipeline subprocess execution, guaranteed `finally` shutdown (`quit` + `quitall` fallback), and full CLI flag surface.
2. **Slice 2:** Create `tools/install_ldplayer_runner_startup.ps1` to register/unregister a Windows Scheduled Task (`MangaHub-LDPlayerAutoRunner`, `AtLogon`) modeled after `tools/translator/install_worker_startup.ps1`.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** `tools/ldplayer_auto_runner.py` — Verify (`py_compile`, `--help`, `--dry-run --once`) -> `/scrutinize` -> ship -> commit
- [x] **Slice 2:** `tools/install_ldplayer_runner_startup.ps1` — Verify PowerShell syntax -> `/scrutinize` -> ship -> commit
- [x] **Step 6:** Write `docs/SUMMARY_2026_12_04_LDPLAYER_AUTO_RUNNER.md`, mark Ticket `0037` done, commit, and push `origin main`.

## Acceptance Criteria
1. `python -m py_compile tools/ldplayer_auto_runner.py` passes with exit code 0.
2. `python -u tools/ldplayer_auto_runner.py --help` lists all required CLI flags (`--once`, `--interval`, `--index`, `--hide`, `--dry-run`, `--max-launch-retries`, `--max-app-retries`, `--boot-timeout`, `--cooldown`, `--keep-open`, `--no-auto-buy`).
3. `python -u tools/ldplayer_auto_runner.py --dry-run --once` queries GAS WorkQueue and exits cleanly without launching LDPlayer.
4. `tools/install_ldplayer_runner_startup.ps1` parses cleanly with PowerShell parser without errors and supports `-Interval`, `-Hide`, `-Uninstall`.

## Resolution / Notes
- **Slice 1 (`db1f9fa`):** Implemented `tools/ldplayer_auto_runner.py` with pre-flight GAS WorkQueue scan, LDPlayer launch/boot retry, Frida + `com.qq.ac.android` `pidof` retry, isolated pipeline subprocess, and guaranteed `finally` shutdown. Verified with `py_compile`, `--help`, and live `--dry-run --once` (detected 5 pending Tencent chapters without booting LDPlayer). Fixed key mapping (`manganame`/`comicid`) caught during `/scrutinize`.
- **Slice 2 (`14244e7`):** Implemented `tools/install_ldplayer_runner_startup.ps1` (`MangaHub-LDPlayerAutoRunner`, `AtLogon`, `-Interval`, `-Hide`, `-Uninstall`). Verified with PowerShell AST parser (`0 errors`).
- **Step 6:** Documented in `docs/SUMMARY_2026_12_04_LDPLAYER_AUTO_RUNNER.md` and pushed to `origin main`.
