# 0069 — Fix Mgeko Telegram Silent Failure & Add GAS GitHub Dispatch Trigger

- **Status:** in_review
- **Owner:** @coder
- **Created:** 2026-12-27
- **Goal:** Eliminate silent Telegram send failures in GAS relay and replace delayed GitHub Actions `schedule` cron with a GAS daily 00:00 `Asia/Bangkok` `workflow_dispatch` trigger.
- **Blocked by:** Telegram Script Property `TELEGRAM_CHAT_ID` returns `HTTP 400: Bad Request: chat not found` on live send (newly surfaced by this fix).

## Changes

- `backend/Code.js:53` — added `MGEKO_DIGEST_WORKFLOW_FILE = 'mgeko_daily_telegram_digest.yml'`.
- `backend/Code.js:577-582` — wired `TRIGGER_MGEKO_DIGEST` and `SETUP_MGEKO_DIGEST_TRIGGER` in `doPost`.
- `backend/Code.js:4263-4335` — updated `sendTelegramNotification(message, disablePreview, plainText, throwOnError)` (default `false` for backward compatibility with existing callers). Validates token/chat ID, checks HTTP status `200` and `parsed.ok === true`, redacts bot token from error text, throws in strict mode, returns structured `{ ok, statusCode, messageId/error }` otherwise.
- `backend/Code.js:4340-4361` — updated `sendTelegramDigestMessages` to filter/trim `cleanMessages`, reject empty arrays, sleep `500ms` between chunks, call `sendTelegramNotification(..., true, true, true)`, and return `{ sent, total }`.
- `backend/Code.js:12301-12373` — added `triggerGitHubMgekoDigestPipeline(payload)` and `createMgekoDailyDigestTrigger()` (daily 00:00 `Asia/Bangkok`, removes duplicate triggers first).
- `tools/mgeko_daily_telegram_digest.py:336-346` — hardened `send_via_gas_relay` to require `status == "success"` and `data.sent == len(messages)` (and `data.total == len(messages)` if present).
- `.github/workflows/mgeko_daily_telegram_digest.yml:4-5` — removed `schedule:` cron block; kept `workflow_dispatch:` and added comment referencing GAS trigger.
- `tests/test_mgeko_telegram_relay.js` — 10 Node `vm` unit tests covering Telegram notification, digest relay, GitHub dispatch, and trigger creation.
- `tests/test_mgeko_daily_telegram_digest.py` — 5 pytest unit tests covering `send_via_gas_relay` response validation.

## Verification Evidence

- `node --check backend/Code.js` -> exit `0`
- `node tests/test_mgeko_telegram_relay.js` -> exit `0` (`10/10 PASS`)
- `python -m pytest tests/test_mgeko_daily_telegram_digest.py` -> exit `0` (`5 passed`)
- `clasp push --force` -> pushed 4 files (`backend/appsscript.json`, `backend/Audit.js`, `backend/Code.js`, `backend/Drive.js`)
- `clasp deploy -i AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw ...` -> deployed `@176`
- Live GAS `SETUP_MGEKO_DIGEST_TRIGGER` -> HTTP `200`, `{"status":"success","data":{"created":true,"handler":"triggerGitHubMgekoDigestPipeline","schedule":"daily 00:00 Asia/Bangkok"}}`
- Live GAS `TRIGGER_MGEKO_DIGEST` -> HTTP `200`, `{"status":"success","data":{"dispatched":true,"workflow":"mgeko_daily_telegram_digest.yml","ref":"main","inputs":{"hours":"24","max_chapters":"34","include_new":"false"},"statusCode":204}}`
- Live GitHub Actions run `52065097302` (`workflow_dispatch`, `2026-12-27T05:50:44Z`) -> **exit `1`** (previously masked as green!). Exact log:
  `ERROR: GAS relay returned error: {'status': 'error', 'message': 'Error: Telegram API error (HTTP 400): Bad Request: chat not found'}`
- GAS `GET_SECRETS_STATUS` (length/presence only): `TELEGRAM_BOT_TOKEN` set (`len=46`), `TELEGRAM_CHAT_ID` set (`len=14`), `GITHUB_TOKEN` set (`len=40`).

## Next Steps

1. Run `reviewer` `scrutinize` on the diff (no commit/push yet).
2. Fix `TELEGRAM_CHAT_ID` in GAS Script Properties (ensure the bot is a member of the target chat/group or update to the current chat ID), then re-run `TRIGGER_MGEKO_DIGEST` to confirm exit `0` and `Sent <N> chunk(s) via GAS relay (SEND_TELEGRAM_DIGEST).`.
3. Commit and push changes (note: run `52065097302` used the prior `origin/main` Python/workflow files since changes are not pushed yet).
