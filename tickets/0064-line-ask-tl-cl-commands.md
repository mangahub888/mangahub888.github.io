# Ticket 0064: LINE Bot /ask, /tl, and /cl Commands

- **Status:** done
- **Owner:** @coordinator
- **Created:** 2026-12-24
- **Blocked by:** none

**Goal:** Add three free Reply-API LINE webhook commands (`/ask`, `/tl`, `/cl`) in `backend/Code.js`.

**Scope & Objective:**
- `backend/Code.js`:
  - `/ask <ชื่อเรื่องสั้นๆ>` via `getLineAskMangaMessage(query)` — search manga by short/partial title, compress completed chapter ranges, and list pending chapters with translator, typesetter, and current pipeline step.
  - `/tl <ชื่อนักแปล>` via `getLineUrgentByPersonMessage('tl', nameQuery)` — list urgent unfinished translation chapters for the given translator.
  - `/cl <ชื่อนักลงคำ>` via `getLineUrgentByPersonMessage('cl', nameQuery)` — list urgent unfinished typesetting chapters for the given typesetter (ready-to-typeset first).
  - Update `handleLineWebhookEvents(events)` to strip optional `@bot` suffix and route `/ask`, `/tl`, `/cl` via free `replyLineMessage`.

## Task Slices & Micro-Commit Checklist
- [x] `slice-backend`: Implemented `getLineAskMangaMessage`, `getLineUrgentByPersonMessage`, and wired in `handleLineWebhookEvents` (`+299 / -1`).
- [x] `verify + deploy`: `node --check` exit `0`, isolated VM smoke tests (`11 webhook + 5 unit assertions` passed), landed into main workspace, `clasp push -f`, and `clasp deploy` to `@172`.

## Acceptance Criteria
1. [x] `/ask <ชื่อเรื่อง>` matches short/partial Thai or English titles, compresses consecutive done chapter ranges (e.g. `1-200`), and lists unfinished chapters with translator, typesetter, and current step.
2. [x] `/tl <ชื่อนักแปล>` lists urgent unfinished translation chapters matching that translator.
3. [x] `/cl <ชื่อนักลงคำ>` lists urgent unfinished typesetting chapters matching that typesetter, with ready-to-typeset sorted first.
4. [x] All three commands use free `replyLineMessage` and stay within 4750 chars.

## Resolution / Notes
- Landed `backend/Code.js` patch from `@worker-line-ask-2` (`+299 / -1`), `node --check` exit `0`.
- Deployed in-place as `@172` (`AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw`).
