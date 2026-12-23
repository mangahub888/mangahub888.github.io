# Ticket 0060: LINE Bot /urgent-trans and /urgent-tl Commands

- **Status:** done
- **Owner:** @coordinator
- **Created:** 2026-12-23
- **Blocked by:** none

**Goal:** Add two free Reply-API LINE webhook commands (`/urgent-trans` and `/urgent-tl`) in `backend/Code.js` so the team can check urgent unfinished translation and typesetting chapters on demand without consuming LINE push quota.

**Scope & Objective:**
- Workspace: `d:\manga_backend`
- `backend/Code.js`:
  - Add helper `getLineUrgentStepMessage(mode)` (`'trans'` or `'tl'`) using `getMangaList()` and `getWorkQueue()`.
  - Extend `handleLineWebhookEvents(events)` to reply via free `replyLineMessage(ev.replyToken, ...)` on `/urgent-trans` and `/urgent-tl` (case-insensitive, trim whitespace, ignore optional `@bot` suffix just in case).

## Task Slices & Micro-Commit Checklist
- [x] `slice-backend`: Added `getLineUrgentStepMessage(mode)` and wired `/urgent-trans` + `/urgent-tl` in `handleLineWebhookEvents` in `backend/Code.js`.
- [x] `verify + deploy`: `node --check backend/Code.js` exit `0`, `clasp push -f`, `clasp deploy` to `@168`.

## Acceptance Criteria
1. [x] `/urgent-trans` returns urgent manga chapters whose `poststatus` and `translatestatus` are not done, listing manga name, chapter, status, and reserved translator.
2. [x] `/urgent-tl` returns urgent manga chapters whose `poststatus` and `typesetstatus` are not done, sorting ready-to-typeset (`translatestatus` done) first and clearly tagging each item (`พร้อมลงคำ` vs `รอแปล`).
3. [x] Both commands use free `replyLineMessage` (no push quota consumed) and stay within 5000 chars.

## Resolution / Notes
- Landed `backend/Code.js` from `@coder-line-cmd` (`APPLY_EXIT=0 NODE_EXIT=0`).
- Deployed in-place as `@168` (`AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw`).
