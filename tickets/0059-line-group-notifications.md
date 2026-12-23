# Ticket 0059: LINE Group Notifications Integration

- **Status:** done
- **Owner:** @coordinator
- **Created:** 2026-12-23
- **Blocked by:** none

**Goal:** Add LINE Messaging API group notification support to `backend/Code.js` without exposing tokens in chat, using a gitignored local JSON file (`scratch/line_secrets.json`) to seed GAS `ScriptProperties`.

**Scope & Objective:**
- Workspace: `d:\manga_backend`
- `scratch/line_secrets.json` (gitignored): local-only JSON with `LINE_CHANNEL_ACCESS_TOKEN` (len 172), `LINE_GROUP_ID` (empty until webhook), `LINE_CHANNEL_SECRET` (len 32).
- `backend/Code.js`:
  - Add `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_GROUP_ID`, `LINE_CHANNEL_SECRET` to constants, `seedSecretsToScriptProperties()`, and `getSecretsStatus()`.
  - Add `sendLineNotification(message)` (LINE Push API, plain text stripped of HTML tags, never logs token) and `replyLineMessage(replyToken, text)`.
  - In `doPost(e)`, handle LINE webhook `contents.events` array: record `ev.source.groupId` into `ScriptProperties` key `LINE_LAST_SEEN_GROUP_ID` + `Logger.log`, and if text is `/groupid` or `/id`, reply with the `groupId` via free Reply API.
  - In `addQueue(queueData)`, when `queueData.source === 'raw_tracker'`, send a LINE group notification clearly stating manga name, chapter, urgent status (`🔥 ด่วน` vs `ปกติ` from `manga.isurgent`), and reserved translator (`queueData.translatorname` -> `manga.lockedtranslator` -> `'เร'`).
  - Pass `source: 'raw_tracker'` at the two raw tracker `addQueue(...)` call sites (`uploadChapterStitchedPart` and `downloadKuaikanChapterToDrive`).

## Task Slices & Micro-Commit Checklist
- [x] `slice-secrets`: Created/validated gitignored `scratch/line_secrets.json` (token len 172, secret len 32, never printed in chat).
- [x] `slice-backend`: Updated `backend/Code.js` (`seedSecretsToScriptProperties`, `getSecretsStatus`, `sendLineNotification`, `replyLineMessage`, `handleLineWebhookEvents`, `addQueue` raw_tracker LINE push, `source: 'raw_tracker'` at `uploadChapterStitchedPart` and `downloadKuaikanChapterToDrive`).
- [x] `verify + deploy`: `node --check` exit `0`, deployed GAS `@167`, seeded `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_CHANNEL_SECRET`, and `LINE_GROUP_ID` (`Ce***da`, len 33) into `ScriptProperties`, verified live push to LINE group.

## Acceptance Criteria
1. [x] `scratch/line_secrets.json` is ignored by git.
2. [x] Plaintext token is never printed to chat or committed.
3. [x] `backend/Code.js` supports `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_GROUP_ID`, and `LINE_CHANNEL_SECRET` in `ScriptProperties`.

## Resolution / Notes
- `backend/Code.js` updated and deployed in-place as `@167` (`AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw`).
- `LINE_CHANNEL_ACCESS_TOKEN` (len 172), `LINE_CHANNEL_SECRET` (len 32), and `LINE_GROUP_ID` (len 33, `Ce***da`) are all verified set in GAS `ScriptProperties`.
- Live test push message sent to the LINE group to confirm delivery and exact formatting.
