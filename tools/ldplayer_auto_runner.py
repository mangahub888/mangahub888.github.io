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
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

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
        subprocess.run([adb_path, "connect", target_addr], capture_output=True, timeout=8)
        serials = get_adb_devices(adb_path)
        if serials:
            boot = adb_command(adb_path, serials[0], "shell", "getprop sys.boot_completed")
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
            subprocess.run(
                [ldconsole_path, "launch", "--index", str(index)],
                capture_output=True,
                timeout=15,
            )
        except Exception as e:
            log(f"⚠️ ldconsole launch notice: {e}")

        deadline = time.time() + boot_timeout
        while time.time() < deadline:
            time.sleep(3.0)
            if hide:
                hide_ldplayer_window()
            subprocess.run([adb_path, "connect", target_addr], capture_output=True, timeout=8)
            serials = get_adb_devices(adb_path)
            if serials:
                serial = serials[0]
                boot = adb_command(adb_path, serial, "shell", "getprop sys.boot_completed")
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


def run_pipeline_round(args: argparse.Namespace) -> int:
    """Runs tencent_ldplayer_pipeline.py --all-pending in an isolated subprocess."""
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
    res = subprocess.run(cmd, cwd=str(REPO_ROOT))
    log(f"🏁 Pipeline subprocess exited with code {res.returncode}.")
    return res.returncode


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
        run_pipeline_round(args)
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
