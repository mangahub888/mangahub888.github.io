#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
LDPlayer Auto-Download Runner for Tencent Comic (ac.qq.com)
===========================================================
On-demand daemon / one-shot runner that:
  1. Scans GAS WorkQueue BEFORE launching LDPlayer (zero emulator cost when idle).
  2. Launches LDPlayer with retry & boot_completed polling (--max-launch-retries).
  3. Prepares Frida server & launches com.qq.ac.android with retry & pidof polling (--max-app-retries).
  4. Runs tools/tencent_ldplayer_pipeline.py --all-pending in an isolated subprocess per round.
  5. Guarantees clean LDPlayer shutdown in finally (unless --keep-open is passed).
"""

import argparse
import ctypes
import subprocess
import sys
import threading
import time
from datetime import datetime
from pathlib import Path

try:
    import winsound
except ImportError:
    winsound = None

# Force UTF-8 on Windows terminal
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from tools.tencent_ldplayer_pipeline import (
    ADB_CANDIDATES,
    APP_ID,
    DEFAULT_FRIDA_PORT,
    LDCONSOLE_CANDIDATES,
    adb_command,
    ensure_frida_server,
    find_tool,
    hide_ldplayer_window,
    query_pending_gas_queue,
)

SPLASH_ACTIVITY = f"{APP_ID}/.splash.SplashActivity"
RUNNER_LOG_FILE = REPO_ROOT / "test_output" / "ldplayer_auto_runner.log"

CAPTCHA_ACTIVITY_KEYWORDS = (
    "captcha",
    "tcaptcha",
    "verify",
    "security",
    "slider",
    "geetest",
    "safecheck",
)
CAPTCHA_STDOUT_KEYWORDS = (
    "captcha",
    "verify",
    "verifycodepage",
    "tcaptcha",
    "验证",
    "安全验证",
    "滑动",
    "请控制拼图块",
)


def log(msg: str) -> None:
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    line = f"[{ts}] [LDPlayerRunner] {msg}"
    print(line, flush=True)
    try:
        RUNNER_LOG_FILE.parent.mkdir(parents=True, exist_ok=True)
        with open(RUNNER_LOG_FILE, "a", encoding="utf-8", errors="ignore") as f:
            f.write(line + "\n")
    except Exception:
        pass


def get_adb_devices(adb_path: str) -> list[str]:
    try:
        res = subprocess.run(
            [adb_path, "devices"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="ignore",
            timeout=10,
        )
        return [
            line.split("\t")[0].strip()
            for line in res.stdout.splitlines()[1:]
            if "\tdevice" in line
        ]
    except Exception:
        return []


def is_ldplayer_running(ldconsole_path: str, index: int) -> bool:
    if not ldconsole_path or not Path(ldconsole_path).exists():
        return False
    try:
        res = subprocess.run(
            [ldconsole_path, "isrunning", "--index", str(index)],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="ignore",
            timeout=10,
        )
        return res.stdout.strip().lower() == "running"
    except Exception:
        return False


def shutdown_ldplayer(ldconsole_path: str, index: int, timeout_s: int = 15) -> None:
    """Cleanly stops LDPlayer instance, polling isrunning up to timeout_s with quitall fallback."""
    if not ldconsole_path or not Path(ldconsole_path).exists():
        log("⚠️ ldconsole.exe not found; skipping LDPlayer shutdown.")
        return

    log(f"🛑 Shutting down LDPlayer (index={index})...")
    try:
        subprocess.run(
            [ldconsole_path, "quit", "--index", str(index)],
            capture_output=True,
            timeout=15,
        )
    except Exception as e:
        log(f"⚠️ ldconsole quit error: {e}")

    deadline = time.time() + timeout_s
    while time.time() < deadline:
        if not is_ldplayer_running(ldconsole_path, index):
            log(f"✅ LDPlayer (index={index}) stopped cleanly.")
            return
        time.sleep(1.5)

    log(f"⚠️ LDPlayer (index={index}) still running after {timeout_s}s; issuing quitall fallback...")
    try:
        subprocess.run([ldconsole_path, "quitall"], capture_output=True, timeout=15)
    except Exception as e:
        log(f"⚠️ ldconsole quitall error: {e}")


def _try_adb_connect(adb_path: str, target_addr: str, timeout: int = 8) -> bool:
    """Attempts `adb connect` without letting transient timeouts/OS errors abort boot polling."""
    try:
        subprocess.run(
            [adb_path, "connect", target_addr],
            capture_output=True,
            timeout=timeout,
        )
        return True
    except (subprocess.TimeoutExpired, OSError) as e:
        log(f"⚠️ adb connect {target_addr} transient error: {e}")
        return False


def _launch_ldconsole(ldconsole_path: str, index: int, hide: bool) -> None:
    """Launches LDPlayer instance; uses ShellExecuteW(SW_SHOWNORMAL) when hide=False on Windows."""
    if not hide and sys.platform == "win32":
        SW_SHOWNORMAL = 1
        ret = ctypes.windll.shell32.ShellExecuteW(
            None,
            "open",
            ldconsole_path,
            f"launch --index {index}",
            None,
            SW_SHOWNORMAL,
        )
        if ret <= 32:
            raise RuntimeError(f"ShellExecuteW failed with code {ret}")
        return

    subprocess.run(
        [ldconsole_path, "launch", "--index", str(index)],
        capture_output=True,
        timeout=15,
    )


def launch_ldplayer_with_retry(
    adb_path: str,
    ldconsole_path: str,
    index: int,
    max_retries: int,
    boot_timeout: int,
    hide: bool,
) -> str:
    """Ensures LDPlayer is running, ADB connected, and sys.boot_completed == 1."""
    adb_port = 5555 + (index * 2)
    target_addr = f"127.0.0.1:{adb_port}"

    # Fast path: already running and booted
    if is_ldplayer_running(ldconsole_path, index):
        _try_adb_connect(adb_path, target_addr)
        serials = get_adb_devices(adb_path)
        if serials:
            try:
                boot = adb_command(adb_path, serials[0], "shell", "getprop sys.boot_completed")
            except (subprocess.TimeoutExpired, OSError) as e:
                log(f"⚠️ ADB getprop transient error (fast path): {e}")
                boot = ""
            if boot.strip() == "1":
                log(f"✅ LDPlayer (index={index}) already running & booted: {serials[0]}")
                if hide:
                    hide_ldplayer_window()
                return serials[0]

    if not ldconsole_path or not Path(ldconsole_path).exists():
        raise RuntimeError("ldconsole.exe not found; cannot launch LDPlayer.")

    for attempt in range(1, max_retries + 1):
        log(f"🚀 Launching LDPlayer (index={index}, attempt {attempt}/{max_retries})...")
        try:
            _launch_ldconsole(ldconsole_path, index, hide)
        except Exception as e:
            log(f"⚠️ ldconsole launch notice: {e}")

        deadline = time.time() + boot_timeout
        while time.time() < deadline:
            time.sleep(3.0)
            if hide:
                hide_ldplayer_window()
            _try_adb_connect(adb_path, target_addr)
            serials = get_adb_devices(adb_path)
            if serials:
                serial = serials[0]
                try:
                    boot = adb_command(adb_path, serial, "shell", "getprop sys.boot_completed")
                except (subprocess.TimeoutExpired, OSError) as e:
                    log(f"⚠️ ADB getprop transient error: {e}")
                    boot = ""
                if boot.strip() == "1":
                    log(f"✅ LDPlayer booted and connected: {serial}")
                    time.sleep(2.0)
                    return serial

        log(f"❌ LDPlayer boot timed out after {boot_timeout}s (attempt {attempt}/{max_retries}).")
        shutdown_ldplayer(ldconsole_path, index)
        if attempt < max_retries:
            log("⏳ Waiting 5s before retrying LDPlayer launch...")
            time.sleep(5.0)

    raise RuntimeError(f"Failed to launch and boot LDPlayer after {max_retries} attempts.")


def prepare_frida_and_app_with_retry(
    adb_path: str,
    serial: str,
    max_retries: int,
) -> None:
    """Ensures Frida server is running and com.qq.ac.android is alive via pidof polling."""
    for attempt in range(1, max_retries + 1):
        log(f"🔧 Preparing Frida & launching {APP_ID} (attempt {attempt}/{max_retries})...")
        try:
            ensure_frida_server(adb_path, serial, DEFAULT_FRIDA_PORT)
            adb_command(adb_path, serial, "shell", "am", "start", "-n", SPLASH_ACTIVITY)

            # Poll pidof up to 15s to confirm app process is alive
            deadline = time.time() + 15.0
            while time.time() < deadline:
                pid = adb_command(adb_path, serial, "shell", "pidof", APP_ID).strip()
                if pid:
                    log(f"✅ {APP_ID} is alive (PID={pid}).")
                    return
                time.sleep(1.0)

            log(f"⚠️ {APP_ID} process not detected within 15s (attempt {attempt}/{max_retries}).")
        except Exception as e:
            log(f"⚠️ Frida/App launch error (attempt {attempt}/{max_retries}): {e}")

        adb_command(adb_path, serial, "shell", "am", "force-stop", APP_ID)
        if attempt < max_retries:
            log("⏳ Waiting 3s before retrying app launch...")
            time.sleep(3.0)

    raise RuntimeError(f"Failed to prepare Frida and launch {APP_ID} after {max_retries} attempts.")


def _is_dnplayer_hwnd(hwnd: int) -> bool:
    """Returns True if the window belongs to dnplayer.exe."""
    try:
        user32 = ctypes.windll.user32
        kernel32 = ctypes.windll.kernel32
        pid = ctypes.c_ulong(0)
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        if not pid.value:
            return False
        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        h_proc = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid.value)
        if not h_proc:
            return False
        try:
            buf = ctypes.create_unicode_buffer(512)
            size = ctypes.c_ulong(512)
            if kernel32.QueryFullProcessImageNameW(h_proc, 0, buf, ctypes.byref(size)):
                return Path(buf.value).name.lower() == "dnplayer.exe"
        finally:
            kernel32.CloseHandle(h_proc)
    except Exception:
        pass
    return False


def restore_ldplayer_window() -> bool:
    """Restores and brings the LDPlayer window to the foreground on Windows, with an audible alert."""
    restored = False
    try:
        user32 = ctypes.windll.user32
        SW_RESTORE = 9

        def enum_cb(hwnd, _lparam):
            nonlocal restored
            length = user32.GetWindowTextLengthW(hwnd)
            title = ""
            if length > 0:
                buff = ctypes.create_unicode_buffer(length + 1)
                user32.GetWindowTextW(hwnd, buff, length + 1)
                title = buff.value.lower()
            is_visible = bool(user32.IsWindowVisible(hwnd))
            # Skip invisible helper/IME windows with no title
            if not is_visible and length == 0:
                return True
            if "ldplayer" in title or "dnplayer" in title or (is_visible and _is_dnplayer_hwnd(hwnd)):
                user32.ShowWindow(hwnd, SW_RESTORE)
                user32.BringWindowToTop(hwnd)
                user32.SetForegroundWindow(hwnd)
                restored = True
            return True

        CB = ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
        user32.EnumWindows(CB(enum_cb), 0)
    except Exception as e:
        log(f"⚠️ Window restore notice: {e}")

    if winsound is not None:
        try:
            winsound.MessageBeep(winsound.MB_ICONEXCLAMATION)
        except Exception:
            pass

    return restored


def detect_captcha_in_dumpsys(dumpsys_output: str) -> str | None:
    """Inspects `dumpsys window` output for CAPTCHA/verification activities in mCurrentFocus/mFocusedApp."""
    if not dumpsys_output:
        return None
    for line in dumpsys_output.splitlines():
        if "mCurrentFocus" in line or "mFocusedApp" in line:
            lower = line.lower()
            for kw in CAPTCHA_ACTIVITY_KEYWORDS:
                if kw in lower:
                    return line.strip()
    return None


def detect_captcha_screen(adb_path: str, serial: str) -> str | None:
    """Checks current Android window focus via ADB for a CAPTCHA / verification screen."""
    try:
        out = adb_command(adb_path, serial, "shell", "dumpsys window")
        return detect_captcha_in_dumpsys(out)
    except Exception:
        return None


def detect_captcha_in_stdout_line(line: str) -> str | None:
    """Checks a pipeline stdout line for CAPTCHA / verification cues."""
    if not line:
        return None
    lower = line.lower()
    for kw in CAPTCHA_STDOUT_KEYWORDS:
        if kw in lower:
            return kw
    return None


def alert_captcha_popup(reason: str = "") -> bool:
    """Pops up LDPlayer window and prints a prominent Thai/English CAPTCHA banner."""
    restored = restore_ldplayer_window()
    log("=" * 68)
    log("⚠️ ตรวจพบ CAPTCHA! เด้งหน้าต่าง LDPlayer ขึ้นมาให้แล้ว กรุณากดยืนยันในหน้าต่าง LDPlayer...")
    log(f"⚠️ CAPTCHA detected! LDPlayer window restored={restored}. Waiting for user verification...")
    if reason:
        log(f"   Trigger: {reason}")
    log("=" * 68)
    return restored


def wait_for_captcha_clear(
    adb_path: str,
    serial: str,
    timeout_s: int = 180,
    hide: bool = False,
    reason: str = "",
) -> bool:
    """Pops up LDPlayer and waits until CAPTCHA screen clears or timeout_s elapses."""
    alert_captcha_popup(reason)
    deadline = time.time() + max(1, timeout_s)
    while time.time() < deadline:
        time.sleep(2.0)
        if not detect_captcha_screen(adb_path, serial):
            log("✅ CAPTCHA cleared! Resuming download...")
            if hide:
                hide_ldplayer_window()
            return True
    log(f"⚠️ CAPTCHA wait timed out after {timeout_s}s.")
    return False


def run_pipeline_round(args: argparse.Namespace, adb_path: str, serial: str) -> int:
    """Runs tencent_ldplayer_pipeline.py --all-pending in an isolated subprocess with CAPTCHA watcher."""
    cmd = [
        sys.executable,
        "-u",
        str(REPO_ROOT / "tools" / "tencent_ldplayer_pipeline.py"),
        "--all-pending",
        "--cooldown",
        str(args.cooldown),
    ]
    if args.hide:
        cmd.append("--hide")
    if args.no_auto_buy:
        cmd.append("--no-auto-buy")

    log(f"▶️ Running pipeline subprocess: {' '.join(cmd)}")
    stop_event = threading.Event()
    captcha_active = threading.Event()
    captcha_lock = threading.Lock()

    def _trigger_captcha(reason: str) -> None:
        with captcha_lock:
            if not captcha_active.is_set():
                captcha_active.set()
                alert_captcha_popup(reason)

    def _watcher() -> None:
        while not stop_event.is_set():
            hit = detect_captcha_screen(adb_path, serial)
            if hit:
                _trigger_captcha(f"dumpsys focus: {hit}")
            elif captcha_active.is_set():
                with captcha_lock:
                    if captcha_active.is_set():
                        captcha_active.clear()
                        log("✅ CAPTCHA cleared! Resuming download...")
                        if args.hide:
                            hide_ldplayer_window()
            stop_event.wait(2.5)

    watcher_thread = threading.Thread(target=_watcher, name="captcha-watcher", daemon=True)
    watcher_thread.start()

    proc = subprocess.Popen(
        cmd,
        cwd=str(REPO_ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="ignore",
        bufsize=1,
    )
    try:
        if proc.stdout is not None:
            for line in proc.stdout:
                print(line, end="", flush=True)
                kw = detect_captcha_in_stdout_line(line)
                if kw:
                    _trigger_captcha(f"pipeline stdout matched '{kw}'")
        returncode = proc.wait()
    finally:
        stop_event.set()
        watcher_thread.join(timeout=3.0)

    # If CAPTCHA is still on screen when subprocess exits, wait for user before closing LDPlayer
    remaining_captcha = detect_captcha_screen(adb_path, serial)
    if remaining_captcha:
        wait_for_captcha_clear(
            adb_path=adb_path,
            serial=serial,
            timeout_s=args.captcha_timeout,
            hide=args.hide,
            reason=f"CAPTCHA still active after pipeline round: {remaining_captcha}",
        )

    log(f"🏁 Pipeline subprocess exited with code {returncode}.")
    return returncode


def execute_round(args: argparse.Namespace, adb_path: str, ldconsole_path: str) -> None:
    log("🔍 Pre-flight GAS WorkQueue scan...")
    try:
        pending = query_pending_gas_queue()
    except Exception as e:
        log(f"❌ Failed to query GAS WorkQueue: {e}")
        return

    if not pending:
        log("💤 0 pending Tencent chapters. Skipping LDPlayer launch.")
        return

    log(f"📋 Found {len(pending)} pending Tencent chapter(s):")
    for idx, item in enumerate(pending, start=1):
        manga = (
            item.get("manganame")
            or item.get("manga_name")
            or item.get("mangaid")
            or item.get("manga_id")
            or "Unknown"
        )
        ch = item.get("chapter") or "?"
        cid = item.get("comicid") or item.get("comic_id") or "?"
        log(f"   {idx}. {manga} — Ch.{ch} (comic_id={cid})")

    if args.dry_run:
        log("🧪 --dry-run enabled: skipping LDPlayer launch and download.")
        return

    try:
        serial = launch_ldplayer_with_retry(
            adb_path=adb_path,
            ldconsole_path=ldconsole_path,
            index=args.index,
            max_retries=args.max_launch_retries,
            boot_timeout=args.boot_timeout,
            hide=args.hide,
        )
        prepare_frida_and_app_with_retry(
            adb_path=adb_path,
            serial=serial,
            max_retries=args.max_app_retries,
        )
        captcha_hit = detect_captcha_screen(adb_path, serial)
        if captcha_hit:
            wait_for_captcha_clear(
                adb_path=adb_path,
                serial=serial,
                timeout_s=args.captcha_timeout,
                hide=args.hide,
                reason=f"post-launch dumpsys focus: {captcha_hit}",
            )
        run_pipeline_round(args, adb_path, serial)
    except Exception as e:
        log(f"❌ Round aborted with error: {e}")
    finally:
        if args.keep_open:
            log("🔓 --keep-open enabled: leaving LDPlayer running.")
        else:
            shutdown_ldplayer(ldconsole_path, args.index)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="On-demand LDPlayer Auto-Download Runner for Tencent Comic (ac.qq.com)"
    )
    parser.add_argument(
        "--once",
        action="store_true",
        help="Run a single queue check / download round and exit.",
    )
    parser.add_argument(
        "--interval",
        type=int,
        default=300,
        help="Seconds to sleep between rounds when running continuously (default: 300).",
    )
    parser.add_argument(
        "--index",
        type=int,
        default=0,
        help="LDPlayer instance index (default: 0).",
    )
    parser.add_argument(
        "--hide",
        action="store_true",
        help="Minimize/hide LDPlayer window.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Scan GAS WorkQueue and print pending chapters without launching LDPlayer.",
    )
    parser.add_argument(
        "--max-launch-retries",
        type=int,
        default=3,
        help="Maximum LDPlayer launch/boot retry attempts (default: 3).",
    )
    parser.add_argument(
        "--max-app-retries",
        type=int,
        default=3,
        help="Maximum Frida & app launch retry attempts (default: 3).",
    )
    parser.add_argument(
        "--boot-timeout",
        type=int,
        default=90,
        help="Seconds to wait for LDPlayer sys.boot_completed == 1 per attempt (default: 90).",
    )
    parser.add_argument(
        "--cooldown",
        type=int,
        default=20,
        help="Cool-down seconds between chapters passed to pipeline (default: 20).",
    )
    parser.add_argument(
        "--keep-open",
        action="store_true",
        help="Keep LDPlayer open after the round finishes (skip clean shutdown).",
    )
    parser.add_argument(
        "--no-auto-buy",
        action="store_true",
        help="Forward --no-auto-buy to tencent_ldplayer_pipeline.py.",
    )
    parser.add_argument(
        "--captcha-timeout",
        type=int,
        default=180,
        help="Seconds to wait for user to solve CAPTCHA before continuing (default: 180).",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    adb_path = find_tool(ADB_CANDIDATES, "adb")
    ldconsole_path = find_tool(LDCONSOLE_CANDIDATES, "")

    log(
        f"🚀 Starting LDPlayer Auto-Download Runner "
        f"(once={args.once}, interval={args.interval}s, index={args.index}, "
        f"hide={args.hide}, dry_run={args.dry_run}, keep_open={args.keep_open})"
    )

    try:
        while True:
            execute_round(args, adb_path, ldconsole_path)
            if args.once:
                break
            log(f"⏳ Sleeping {args.interval}s until next GAS WorkQueue scan...")
            time.sleep(args.interval)
    except KeyboardInterrupt:
        log("🛑 Interrupted by user (Ctrl+C). Exiting cleanly.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
