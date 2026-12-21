# Ticket 0051: Auto-Glossary Queue on Translator Submit + Runner & AGY Upgrade

- **Status:** Done
- **Created:** 2026-12-20
- **Owner:** @coordinator
- **Blocked by:** none
- **Goal:** Automatically enqueue a glossary update in GAS whenever a translator marks `translate` as done (`เสร็จแล้ว`) on a manga with `TranslationDocUrl`, process queued glossary updates with priority in `local_worker.py` (extracting new terms from the submitted chapter + latest up to 10 Docs reference tabs, reconciling auto-lock/conflicts, and syncing `glossary.md`), harden `agy` CLI execution (no fallback model; continuous linear `+30s` retry backoff `30s -> 60s -> 90s...`; `--print-timeout`; non-empty/JSON validation) and `local_worker.py` (`GET_DATA_VERSION` 30s fast poll, background lease heartbeat, cooldown retry tracker, rotating file logs), and render read-only 3-state glossary status/timestamp beneath the translator name in `QueueView.tsx` (no UI buttons).
- **Scope & Objective:**
  - **Slice 1 (`@coder-backend`):** `backend/Code.js` — add `GlossaryStatus` & `GlossaryTime` columns to `WorkQueue`, auto-enqueue `GlossaryStatus='รออัปเดต'` on `translate` transition to done (`updateQueueStep`, `bulkUpdateQueueStep`, `updateFullQueueItem`) when `TranslationDocUrl` is present, support `step='glossary'` in `updateQueueStep` (stamps `GlossaryTime` on done, skips Telegram notification).
  - **Slice 2 (`@coder-worker`):** `tools/translator/engine.py`, `tools/translator/cli.py`, `tools/translator/local_worker.py`, `tools/translator/install_worker_startup.ps1`, `tests/test_glossary_queue_worker.py` — fix `recent_ref_tabs` bug in `extract_glossary_from_references`, remove fallback model and implement linear `+30s` continuous retry + `--print-timeout` + non-empty/JSON validation in `_generate_via_antigravity`, add `--glossary-only` mode to `cli.py`, upgrade `local_worker.py` (priority glossary queue, `GET_DATA_VERSION` fast poll, background lease heartbeat, cooldown retry tracker, rotating log), update startup script default `--poll-interval 30`, and add comprehensive unit tests.
  - **Slice 3 (`@coder-frontend`):** `frontend/src/lib/utils.ts`, `frontend/src/components/views/QueueView.tsx`, `frontend/test_glossary_status_display.mjs`, `frontend/package.json` — add read-only glossary status formatter & 3-state display (`รออัปเดต Glossary` / `กำลังอัปเดต Glossary` / `Glossary DD/MM HH:mm`) beneath translator name in the `แปล` column (no buttons) + unit tests.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** GAS `GlossaryStatus`/`GlossaryTime` schema, auto-enqueue on translator submit, silent `step='glossary'` handling (`backend/Code.js`).
- [x] **Slice 2:** AGY linear `+30s` retry (no fallback), `--glossary-only` CLI, hardened `local_worker.py` + `install_worker_startup.ps1` + unit tests.
- [x] **Slice 3:** Frontend read-only 3-state glossary status under translator name + unit tests.
- [x] **Slice 4:** Full verification (`unittest`, `node -c`, `npm test`, `npm run build`), `@verifier` `scrutinize` (`ship`), and commit.

## Acceptance Criteria
1. [x] Completing `translate` (`เสร็จแล้ว`) in `updateQueueStep`, `bulkUpdateQueueStep`, or `updateFullQueueItem` sets `GlossaryStatus = 'รออัปเดต'` (and clears stale `GlossaryTime`) when `TranslationDocUrl` is non-empty, and leaves it blank when missing.
2. [x] `UPDATE_QUEUE_STEP` with `step='glossary'` updates `GlossaryStatus`, stamps `GlossaryTime` on done, and does NOT send Telegram notifications.
3. [x] `_generate_via_antigravity()` never falls back to a secondary model; on failure (non-zero exit, timeout, empty stdout, or invalid JSON in JSON mode) it retries on `self.model` with linear `+30s` delay (`30s, 60s, 90s, ...`), failing fast only when `agy` binary is missing.
4. [x] `tools.translator.cli --glossary-only` extracts new terms from the submitted chapter + latest up to 10 reference tabs, reconciles Tab 1 Glossary, writes updates/new rows to Docs, and syncs `glossary.md` when `--session-slug` is set.
5. [x] `local_worker.py` prioritizes `glossarystatus == 'รออัปเดต'` ahead of `รอแปล` (without 600s cooldown), uses `GET_DATA_VERSION` fast polling, keeps lease alive via background heartbeat, retries transient failures with cooldown instead of permanent blacklisting, and writes rotating logs to `logs/local_worker.log`.
6. [x] `QueueView.tsx` renders 3 read-only states below the translator name (`รออัปเดต Glossary`, `กำลังอัปเดต Glossary`, `Glossary DD/MM HH:mm`) with zero buttons/interactive controls.
7. [x] `python -m unittest discover -s tests -p "test_*.py" -v`, `node -c backend/Code.js`, `npm --prefix frontend test`, and `npm --prefix frontend run build` all exit `0`.

## Resolution / Notes
- **Solution:**
  - `backend/Code.js`: Added `GlossaryStatus`/`GlossaryTime` columns to `WorkQueue`, auto-enqueued `GlossaryStatus = 'รออัปเดต'` (clearing `GlossaryTime`) on `translate` non-done -> done across `updateQueueStep`, `bulkUpdateQueueStep`, and `updateFullQueueItem` whenever `TranslationDocUrl` is non-empty (including Pratchaya), and added silent `step='glossary'` handling (stamps `GlossaryTime`, skips Telegram/manga status sync).
  - `tools/translator/engine.py` & `tools/translator/cli.py`: Fixed `recent_ref_tabs` `NameError` in `extract_glossary_from_references` (capped at latest 10 tabs), removed `DEFAULT_AGY_FALLBACK_MODEL` switching in favor of continuous linear `+30s` retry (`30s -> 60s -> 90s...`) with `--print-timeout 540s` and non-empty/JSON output validation, and added `--glossary-only` mode (extract from submitted chapter + latest up to 10 ref tabs, reconcile Tab 1, sync `glossary.md`).
  - `tools/translator/local_worker.py` & `install_worker_startup.ps1`: Added `GET_DATA_VERSION` 30s fast polling (+ 300s safety refresh), priority glossary queue pickup ahead of `รอแปล` (no 600s cooldown), `LeaseHeartbeat` daemon thread, `RetryTracker` cooldown backoff `(300s, 900s, 1800s)`, rotating log `logs/local_worker.log`, and unit tests in `tests/test_glossary_queue_worker.py`.
  - `frontend/src/lib/utils.ts`, `QueueView.tsx`, `test_glossary_status_display.mjs`, `package.json`: Added read-only 3-state glossary status/timestamp display (`รออัปเดต Glossary`, `กำลังอัปเดต Glossary`, `Glossary DD/MM HH:mm`) directly beneath the translator name with zero buttons.
- **Verification Evidence:**
  - `node -c backend/Code.js` -> Exit `0`
  - `python -m unittest discover -s tests -p "test_*.py" -v` -> Exit `0` (`Ran 50 tests in 0.357s — OK`)
  - `npm --prefix frontend run build` -> Exit `0` (`tsc -b && vite build`, `✓ built in 3.69s`)
  - `npm --prefix frontend test` -> Exit `0` (all 7 suites passed, including `test_glossary_status_display.mjs` 5/5)
  - `@verifier` `scrutinize` review -> `verdict: ship`
- **What Stays Unproven:** Live GAS deployment (`clasp push` + deploy not run automatically) and live Google Docs/Drive API write with production OAuth credentials.
