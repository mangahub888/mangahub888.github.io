# Telegram and LINE Group Notifications

> Source: Session work on `d:\manga_backend` (Tickets 0059 & 0060, GAS deployments `@167`, `@168`, `@169`)
> Collected: 2026-12-23
> Published: 2026-12-23

## Scope and Security Note

Session date: 2026-12-23. This note records verified configuration, deployment facts, and operational pitfalls for Telegram and LINE group notifications in `d:\manga_backend`. No plaintext tokens or secrets are stored here.

## Existing Telegram Bot API Setup

- API endpoint / method: `sendMessage` with `parse_mode: 'HTML'` via `UrlFetchApp.fetch`.
- Configuration keys: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`.
- Relevant functions and handlers: `sendTelegramNotification`, `sendTelegramDirect`, `handleTelegramCommand`, and their call sites.
- Known bug: undefined `sendTelegramMessage` bug in `checkAllRawTrackers(notifyTelegram = false)` with `tools/auto_raw_tracker.py` passing `{"notifyTelegram": False}`.

## LINE Messaging API Setup (Ticket 0059)

- Account: `Tester1` (`@002twdst`), Channel ID `2013389207`, Provider `mangasleep_auto`.
- Thailand pricing and monthly push quotas:
  - Free tier: 300 push messages/month
  - Basic tier: 15,000 push messages/month for THB 1,280/mo
  - Pro tier: 35,000 push messages/month for THB 1,780/mo
- Group push quota accounting: counts per group member (8-member group = 8 messages/push, ~37 pushes/month free).
- Reply API (`replyToken`) is free and does not consume push quota.
- Required group chat setting: `เข้าร่วมในแชท` must be set to `อนุญาตให้เข้าร่วมกลุ่มหรือแชทแบบหลายคน` under `ตั้งค่าบัญชี` (not `ตั้งค่าการตอบกลับ`).
- Platform limit: only 1 LINE OA is allowed per group chat.
- Local secrets file: `scratch/line_secrets.json` is gitignored via `.gitignore:27:scratch/`.
- Verified GAS `ScriptProperties` (redacted):
  - `LINE_CHANNEL_ACCESS_TOKEN` (length 172, `kJ***U=`)
  - `LINE_CHANNEL_SECRET` (length 32, `2b***aa`)
  - `LINE_GROUP_ID` (length 33, `Ce***da`, group `Cef9f613356e4657b18e1c7880cc868da`)
- Webhook URL: `https://script.google.com/macros/s/AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw/exec`
- Deployment `@167`: initial LINE Messaging API deployment.
- Push trigger rule: `addQueue` pushes to LINE only when `queueData.source === 'raw_tracker'` (`uploadChapterStitchedPart` and `downloadKuaikanChapterToDrive`), showing manga name, chapter, urgency (`🔥 ด่วน` vs `ปกติ` from `manga.isurgent`), and reserved translator (`queueData.translatorname` -> `manga.lockedtranslator` -> `'เร'`).
- Verification results:
  - Test push: HTTP 200 (`sentMessages[0].id = 646258649710723262`).
  - Consolidated urgent summary push (18 urgent manga, 14 unfinished chapters): HTTP 200 (`sentMessages[0].id = 646258937607225415`).

## LINE Free Reply-API Commands (Ticket 0060)

- `handleLineWebhookEvents(events)` saves `LINE_LAST_SEEN_GROUP_ID` and replies via `replyLineMessage` (max 4750 chars).
- Supported commands: `/groupid`, `/id`, `/urgent-trans`, `/urgent-tl`.
- Deployment `@168`: added `/urgent-trans` and `/urgent-tl`.
- Deployment `@169`: updated `/urgent-tl` to show `สถานะลงคำ: <typesetstatus> (✅ พร้อมลงคำ | ⏳ รอแปล: <translatestatus>) | นักลงคำที่จองไว้: <typesetter>`.

## Operational Pitfalls

- PowerShell 5.1 `ConvertFrom-Json` drops `GET_MANGA_LIST` `data` as `$null` due to duplicate case-variant keys (`platforms`/`Platforms`, `typesetdifficulty`/`TypesetDifficulty`) — use Python `json.loads`.
- GAS edge propagation lag is ~5-15 seconds after `clasp deploy`.
- PowerShell `>` writes UTF-16LE, breaking `git apply` — use `git diff --output=<file>`.
