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
