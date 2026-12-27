#!/usr/bin/env python3
"""Sync secrets from a local gitignored JSON file into GAS ScriptProperties.

Never prints plaintext secret values to stdout, stderr, or exception messages.
"""

from __future__ import annotations

import argparse
import getpass
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, Tuple

ALLOWED_SECRET_KEYS = (
    "ACCESS_PASSCODE",
    "FINANCIAL_PASSCODE",
    "TELEGRAM_BOT_TOKEN",
    "TELEGRAM_CHAT_ID",
    "AUTO_UPDATE_SECRET",
    "LINE_CHANNEL_ACCESS_TOKEN",
    "LINE_GROUP_ID",
    "LINE_CHANNEL_SECRET",
)

REPO_ROOT = Path(__file__).resolve().parent.parent
GAS_CLIENT_TS = REPO_ROOT / "frontend" / "src" / "api" / "gasClient.ts"
GAS_URL_PATTERN = re.compile(r'https://script\.google\.com/macros/s/[A-Za-z0-9_-]+/exec')


def mask_value(value: str) -> str:
    s = value.strip()
    if not s:
        return "(empty)"
    if len(s) <= 4:
        return f"*** (len={len(s)})"
    return f"{s[:2]}***{s[-2:]} (len={len(s)})"


def resolve_gas_url(cli_url: str | None) -> str:
    if cli_url and cli_url.strip():
        return cli_url.strip()
    env_url = os.environ.get("GAS_URL", "").strip()
    if env_url:
        return env_url
    if GAS_CLIENT_TS.is_file():
        match = GAS_URL_PATTERN.search(GAS_CLIENT_TS.read_text(encoding="utf-8"))
        if match:
            return match.group(0)
    raise SystemExit("ERROR: Could not resolve GAS URL. Pass --gas-url or set GAS_URL.")


def resolve_passcode(raw_json: Dict[str, Any] | None) -> str:
    for env_key in ("GAS_PASSCODE", "PASSCODE"):
        val = os.environ.get(env_key, "").strip()
        if val:
            return val
    if raw_json and isinstance(raw_json.get("_gas_passcode"), str):
        val = raw_json["_gas_passcode"].strip()
        if val:
            return val
    if sys.stdin.isatty():
        return getpass.getpass("GAS Passcode: ").strip()
    raise SystemExit(
        "ERROR: Missing GAS passcode. Set GAS_PASSCODE/PASSCODE env var or '_gas_passcode' in the JSON file."
    )


def post_gas(gas_url: str, passcode: str, action: str, payload: Dict[str, Any] | None = None) -> Dict[str, Any]:
    body = json.dumps(
        {
            "action": action,
            "passcode": passcode,
            "payload": payload or {},
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        gas_url,
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        raise SystemExit(f"ERROR: GAS HTTP {exc.code} during {action}") from None
    except urllib.error.URLError as exc:
        raise SystemExit(f"ERROR: GAS network failure during {action}: {exc.reason}") from None

    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        raise SystemExit(f"ERROR: GAS returned non-JSON response for {action} (len={len(raw)})") from None
    return data


def telegram_api_call(token: str, method: str, params: Dict[str, str] | None = None) -> Tuple[bool, Dict[str, Any]]:
    base = f"https://api.telegram.org/bot{token}/{method}"
    url = f"{base}?{urllib.parse.urlencode(params)}" if params else base
    req = urllib.request.Request(url, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
            return bool(data.get("ok")), data
    except urllib.error.HTTPError as exc:
        return False, {"error_code": exc.code, "description": f"HTTP {exc.code}"}
    except urllib.error.URLError as exc:
        return False, {"description": f"Network error: {exc.reason}"}
    except json.JSONDecodeError:
        return False, {"description": "Non-JSON response from Telegram API"}


def load_secrets_json(path: Path) -> Tuple[Dict[str, Any], Dict[str, str]]:
    if not path.is_file():
        raise SystemExit(f"ERROR: JSON file not found: {path}")
    try:
        raw = json.loads(path.read_text(encoding="utf-8-sig"))
    except json.JSONDecodeError as exc:
        raise SystemExit(f"ERROR: Invalid JSON in {path}: line {exc.lineno}") from None
    if not isinstance(raw, dict):
        raise SystemExit(f"ERROR: Expected a JSON object in {path}")

    secrets: Dict[str, str] = {}
    for key in ALLOWED_SECRET_KEYS:
        if key in raw and raw[key] is not None:
            val = str(raw[key]).strip()
            if val:
                secrets[key] = val
    return raw, secrets


def wipe_secrets_json(path: Path, raw: Dict[str, Any], synced_keys: list[str]) -> None:
    updated = dict(raw)
    for key in synced_keys:
        if key in updated:
            updated[key] = ""
    if "_gas_passcode" in updated:
        updated["_gas_passcode"] = ""
    path.write_text(json.dumps(updated, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def print_status_table(props_status: Dict[str, Any], only_keys: list[str] | None = None) -> None:
    keys = only_keys or list(props_status.keys())
    for key in keys:
        info = props_status.get(key)
        if not isinstance(info, dict):
            continue
        is_set = info.get("isSetInScriptProperties")
        length = info.get("length")
        preview = info.get("preview")
        print(f"  {key}: set={is_set} len={length} preview={preview}")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Sync secrets from a local gitignored JSON file to GAS ScriptProperties without leaking values."
    )
    parser.add_argument("--json", dest="json_path", help="Path to local JSON file (e.g. scratch/telegram_secrets.json)")
    parser.add_argument("--gas-url", help="Override GAS web app /exec URL (defaults to GAS_URL env or gasClient.ts)")
    parser.add_argument("--dry-run", action="store_true", help="Validate JSON and show masked previews without calling GAS")
    parser.add_argument("--status-only", action="store_true", help="Query GET_SECRETS_STATUS from GAS and exit")
    parser.add_argument(
        "--verify-telegram",
        action="store_true",
        help="Verify TELEGRAM_BOT_TOKEN via Telegram getMe before/after syncing (never prints token)",
    )
    parser.add_argument(
        "--set-telegram-webhook",
        action="store_true",
        help="Re-register Telegram setWebhook to the GAS URL using the new TELEGRAM_BOT_TOKEN",
    )
    parser.add_argument(
        "--wipe",
        action="store_true",
        help="Clear synced secret values in the local JSON file back to empty strings after success",
    )
    args = parser.parse_args()

    raw_json: Dict[str, Any] | None = None
    secrets: Dict[str, str] = {}
    json_path: Path | None = None

    if args.json_path:
        json_path = Path(args.json_path)
        raw_json, secrets = load_secrets_json(json_path)
        print(f"Loaded {json_path} ({len(secrets)} non-empty allowed secret key(s)):")
        for key, val in secrets.items():
            print(f"  {key}: {mask_value(val)}")
        if not secrets and not args.status_only:
            print("ERROR: No non-empty secret values found in JSON. Paste the new token into the file first.")
            return 2

    if args.dry_run:
        print("Dry-run complete. No network requests sent.")
        return 0

    gas_url = resolve_gas_url(args.gas_url)
    passcode = resolve_passcode(raw_json)

    if args.status_only:
        res = post_gas(gas_url, passcode, "GET_SECRETS_STATUS")
        data = res.get("data", res)
        if res.get("status") == "error":
            print(f"ERROR: GAS GET_SECRETS_STATUS failed: {res.get('message', 'unknown')}")
            return 1
        props = data.get("propertiesStatus") or data.get("status") or data
        print("GAS ScriptProperties status (redacted):")
        if isinstance(props, dict):
            print_status_table(props)
        return 0

    if not json_path:
        parser.error("--json is required unless --status-only is set")

    if args.verify_telegram and "TELEGRAM_BOT_TOKEN" in secrets:
        ok, tg_data = telegram_api_call(secrets["TELEGRAM_BOT_TOKEN"], "getMe")
        if not ok:
            desc = tg_data.get("description", "unknown error")
            print(f"ERROR: Telegram getMe failed ({desc}). Aborting GAS sync so old token is not overwritten.")
            return 1
        bot_info = tg_data.get("result") or {}
        print(f"Telegram getMe OK: id={bot_info.get('id')} username=@{bot_info.get('username')}")

    res = post_gas(gas_url, passcode, "SEED_SECRETS_TO_SCRIPT_PROPERTIES", secrets)
    if res.get("status") == "error":
        print(f"ERROR: GAS SEED_SECRETS_TO_SCRIPT_PROPERTIES failed: {res.get('message', 'unknown')}")
        return 1
    data = res.get("data", res)
    props = data.get("propertiesStatus") if isinstance(data, dict) else None
    print("GAS SEED_SECRETS_TO_SCRIPT_PROPERTIES succeeded:")
    if isinstance(props, dict):
        print_status_table(props, list(secrets.keys()))

    status_res = post_gas(gas_url, passcode, "GET_SECRETS_STATUS")
    status_data = status_res.get("data", status_res)
    status_props = (
        status_data.get("propertiesStatus") or status_data.get("status") or status_data
        if isinstance(status_data, dict)
        else {}
    )
    print("Readback via GET_SECRETS_STATUS:")
    if isinstance(status_props, dict):
        print_status_table(status_props, list(secrets.keys()))

    if args.set_telegram_webhook and "TELEGRAM_BOT_TOKEN" in secrets:
        ok, wh_data = telegram_api_call(
            secrets["TELEGRAM_BOT_TOKEN"],
            "setWebhook",
            {"url": gas_url},
        )
        print(f"Telegram setWebhook ok={ok} description={wh_data.get('description', '')}")
        if not ok:
            return 1

    if args.wipe and raw_json is not None:
        wipe_secrets_json(json_path, raw_json, list(secrets.keys()))
        print(f"Wiped synced secret values in {json_path}.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
