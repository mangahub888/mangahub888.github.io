# Wiki Log

## [2026-12-23] ingest | Telegram and LINE Group Notifications
- Disposition: New

## [2026-12-24] ingest | Local Translation Worker Cooldown and Guardrails
- Disposition: New

## [2026-12-24] ingest | Kuaikan Wallet Balance and VIP Sync Troubleshooting
- Disposition: New

## [2026-12-27] lint | All articles
- Disposition: Updated
- Removed per-article source-file links (the separate source folder is no longer used as a source of truth).
- Notifications: redacted full `LINE_GROUP_ID` and GAS webhook deployment ID.
- Translator worker: removed volatile test-run counts.
- Kuaikan: replaced drifting line numbers with function names; corrected the "silent fallback" claim, since `checkKuaikanWalletStatus` now records `session.walletSync` and the UI surfaces failures.
- Verified against code: `local_worker.py` / `install_worker_startup.ps1` defaults (30s), `already_translated_or_done` guardrail, `raw_tracker` LINE push gate, `/urgent-trans` and `/urgent-tl` handlers, `AUTO_WALLET_SYNC_INTERVAL_MS`, and the undefined `sendTelegramMessage` call in `checkAllRawTrackers`.

## [2026-12-27] security | Git history secret scan
- Disposition: Updated (Telegram and LINE Group Notifications)
- Removed the tracked source-notes folder from the repo.
- A Telegram-bot-token-shaped literal existed in the git history of the GAS backend (hardcoded before the move to ScriptProperties); the repo is public, so the token must be rotated in BotFather. Rewriting history alone is not sufficient.
- Third-party auth JSON files under tools/data are still tracked and need a separate decision.

## [2026-12-27] security | Rotate Telegram Bot Token & Add Secret Sync Helper
- Disposition: Updated (Telegram and LINE Group Notifications)
- Added reusable `tools/sync_secrets_from_json.py` for syncing secrets from gitignored `scratch/*.json` to GAS `ScriptProperties` without printing plaintext values.
- Rotated `TELEGRAM_BOT_TOKEN` via BotFather, verified with Telegram `getMe`, synced to GAS `ScriptProperties`, re-registered Telegram webhook, and wiped the local scratch JSON.

## [2026-12-31] ingest | Ticket 0071 Translator Batching, QA Gate, Polish Pass, and Temperature
- Disposition: New (No durable architecture article needed; code-level engine/CLI enhancement)
- Added `max_ref_chapters=10` slicing, adaptive `[#id]` batching with rolling `recent_tail`, deterministic QA gate reusing `glossary_reconciler` variant/Thai-`Mn` helpers with scoped CJK exemptions and best-attempt per-batch retry, optional Pass 2 whole-chapter polish with ID/paired-line fallback, and API-only per-pass temperature flags in `tools/translator/engine.py` and `tools/translator/cli.py`.

## [2026-12-31] ingest | Ticket 0072 Translator INFO Console Logging
- Disposition: New (No durable architecture article needed; code-level logging enhancement)
- Added `configure_translator_logging()` in `tools/translator/cli.py` scoped to the `tools.translator` logger (`INFO`, `sys.stdout`, `%(message)s`, `propagate=False`, no duplicate handlers).
- Added concise `logger.info(...)` progress logs in `tools/translator/engine.py` for adaptive batching, single-shot mode, per-batch translation/QA outcomes, and Pass 2 polish start/completion.

## [2026-12-31] refactor | Ticket 0073 Translator Default max_ref_chapters 10 -> 2 & agy stream-json Stdin
- Disposition: New (No durable architecture article needed; narrow engine config & transport change)
- Reduced `DEFAULT_MAX_REF_CHAPTERS` from `10` to `2` in `tools/translator/engine.py` (with `max_ref_chapters <= 0` injecting `{}`), while preserving `detect_style_mode()` scanning up to the latest 10 tabs from `reference_tabs` when `mode="auto"`; no changes to `[:6000]` slicing, `glossary_md`, session `.md` caps, or prompt wording.
- Switched `_generate_via_antigravity()` to `--input-format stream-json --output-format stream-json --print ""` with NDJSON stdin (`{"event": "user", "message": {"content": ...}}`), removing temp prompt files and `--dangerously-skip-permissions` so `agy` reads the full prompt in 1 turn without `read_file` loops.

## [2026-12-31] bugfix | Ticket 0074 agy Embedded `--no-server` for Print Mode
- Disposition: New (No durable architecture article needed; one-flag transport fix)
- Live probing on `agy 1.6.7` showed `--server` is rejected in `--print` mode (`--server is only supported for interactive local sessions`) and `agy server start` hits stale `cli-server.lock` / PID mismatch races across back-to-back calls.
- Added `--no-server` right after `agy_bin` in `_generate_via_antigravity()` in `tools/translator/engine.py` (verified 2/2 back-to-back live calls `RC=0`, `STATUS=SUCCESS`), keeping `stream-json` stdin and `DEFAULT_MAX_REF_CHAPTERS = 2` unchanged.

## [2026-12-31] feature | Ticket 0075 Mirror Mode B Structure in Mode A Translation Rules
- Disposition: New (No durable architecture article needed; narrow prompt-rule parity update)
- Updated `MODE_A_INSTRUCTIONS` in `tools/translator/rules.py` with `จังหวะเว็บตูนยืดหยุ่น (ยังไง / เหรอ / ครับ-ค่ะ / หางเสียงธรรมชาติ):`, formal vs casual split, anti-mixing/stacking examples, and Mode A `Use Cases`, while preserving all Mode A pronouns/bans/UI/likay rules and the user's `MODE_B_INSTRUCTIONS` and `WUXIA_MARKERS` edits.
- Updated `tests/test_translator_rules.py` to verify the new Mode A rules and align `MODE_B_INSTRUCTIONS` particle checks with its updated list.

## [2026-12-31] feature | Ticket 0076 Ban Sentence-Final อย่างไร and หรือ in Mode A Dialogue
- Disposition: New (No durable architecture article needed; narrow prompt-rule refinement)
- Updated `MODE_A_INSTRUCTIONS` in `tools/translator/rules.py` under `จังหวะเว็บตูนยืดหยุ่น` to ban sentence-final `อย่างไร` and `หรือ` in Mode A dialogue (while allowing question structures like `ใช่หรือไม่` / `...หรือไม่` / `...หรือเปล่า` / `A หรือ B`) and updated the formal bullet accordingly without touching `MODE_B_INSTRUCTIONS`.
- Updated `tests/test_translator_rules.py` (`test_mode_a_mirrors_mode_b_flexible_rhythm_and_use_cases`) to assert the sentence-final ban, allowed question structures, and updated formal guidance.
