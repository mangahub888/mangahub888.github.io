# Telegram and LINE Group Notifications

> Sources: Session work on `d:\manga_backend` (Tickets 0059 & 0060), 2026-12-23
> Raw: [2026-12-23-telegram-and-line-group-notifications.md](../../raw/notifications/2026-12-23-telegram-and-line-group-notifications.md)
> Updated: 2026-12-23

## Overview

The `d:\manga_backend` notification system pairs an existing Telegram Bot API integration with a LINE Messaging API integration (Tickets 0059 and 0060, GAS deployments `@167`, `@168`, and `@169`). Because LINE group pushes consume monthly quota per group member, push notifications are restricted to `raw_tracker` queue additions, while on-demand status commands run over the free Reply API (`replyToken`).

## Telegram Bot API Setup

Telegram notifications use `sendMessage` with `parse_mode: 'HTML'` via `UrlFetchApp.fetch`, configured by `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`. Core handlers include `sendTelegramNotification`, `sendTelegramDirect`, and `handleTelegramCommand` along with their call sites.

There is a known undefined `sendTelegramMessage` bug in `checkAllRawTrackers(notifyTelegram = false)`; `tools/auto_raw_tracker.py` currently passes `{"notifyTelegram": False}`.

## LINE Messaging API Setup (Ticket 0059)

The LINE Official Account is `Tester1` (`@002twdst`, Channel ID `2013389207`, Provider `mangasleep_auto`).

### Quotas and Pricing (Thailand)

| Tier | Monthly Push Quota | Monthly Price |
|------|--------------------|---------------|
| Free | 300 messages/month | Free |
| Basic | 15,000 messages/month | THB 1,280/mo |
| Pro | 35,000 messages/month | THB 1,780/mo |

Group pushes count once per group member (an 8-member group consumes 8 messages per push, yielding ~37 pushes/month on the Free tier). The Reply API (`replyToken`) is free.

### Group Chat Constraints and Configuration

- `เข้าร่วมในแชท` must be set to `อนุญาตให้เข้าร่วมกลุ่มหรือแชทแบบหลายคน` under `ตั้งค่าบัญชี` (not `ตั้งค่าการตอบกลับ`).
- Only 1 LINE OA is allowed per group chat.
- Local secrets are stored in `scratch/line_secrets.json`, which is gitignored via `.gitignore:27:scratch/`.

Verified GAS `ScriptProperties` (redacted; no plaintext tokens stored in the wiki):

| Property | Length | Redacted Preview | Notes |
|----------|--------|------------------|-------|
| `LINE_CHANNEL_ACCESS_TOKEN` | 172 | `kJ***U=` | Verified |
| `LINE_CHANNEL_SECRET` | 32 | `2b***aa` | Verified |
| `LINE_GROUP_ID` | 33 | `Ce***da` | Group `Cef9f613356e4657b18e1c7880cc868da` |

- Webhook URL: `https://script.google.com/macros/s/AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw/exec`
- Initial deployment: `@167`

### Push Trigger and Verification

To conserve quota, `addQueue` pushes to LINE only when `queueData.source === 'raw_tracker'` (from `uploadChapterStitchedPart` and `downloadKuaikanChapterToDrive`). Each message includes manga name, chapter, urgency (`🔥 ด่วน` vs `ปกติ` from `manga.isurgent`), and reserved translator (`queueData.translatorname` -> `manga.lockedtranslator` -> `'เร'`).

Verified pushes:
- Test push: HTTP 200 (`sentMessages[0].id = 646258649710723262`).
- Consolidated urgent summary push (18 urgent manga, 14 unfinished chapters): HTTP 200 (`sentMessages[0].id = 646258937607225415`).

## Free Reply-API Commands (Ticket 0060)

`handleLineWebhookEvents(events)` records `LINE_LAST_SEEN_GROUP_ID` and answers via `replyLineMessage` (capped at 4750 chars).

| Command | Purpose / Deployment |
|---------|----------------------|
| `/groupid`, `/id` | Return group ID using the Reply API |
| `/urgent-trans` | Added in `@168`; lists urgent unfinished translation chapters |
| `/urgent-tl` | Added in `@168`; updated in `@169` to show `สถานะลงคำ: <typesetstatus> (✅ พร้อมลงคำ | ⏳ รอแปล: <translatestatus>) | นักลงคำที่จองไว้: <typesetter>` |

## Operational Pitfalls

- **PowerShell 5.1 JSON parsing:** `ConvertFrom-Json` drops `GET_MANGA_LIST` `data` as `$null` because of duplicate case-variant keys (`platforms`/`Platforms`, `typesetdifficulty`/`TypesetDifficulty`). Use Python `json.loads` instead.
- **GAS edge propagation lag:** Expect ~5-15 seconds of propagation lag after `clasp deploy`.
- **PowerShell output encoding:** Redirection with `>` writes UTF-16LE and breaks `git apply`. Use `git diff --output=<file>` instead.
