# 0070 — Per-Item Telegram Cover Cards for Mgeko Daily Digest

- **Status:** done
- **Owner:** @coder
- **Created:** 2026-12-27
- **Branch:** `feat/mgeko-per-item-cover` (from `main` `82c9fe9`)
- **Review:** `reviewer` `verdict: ship`
- **Goal:** Send per-item Telegram photo cards (`sendPhoto` + title + chapter + URL, with `sendMessage` fallback on photo-specific HTTP 400 errors) for the Mgeko Daily Telegram Digest while keeping legacy callers backward-compatible.

## Changes

- `backend/Code.js:4341-4350` — added `isTelegramPhotoFallbackError_(statusCode, errorText)` matching only HTTP 400 photo/media/URL rejection errors and excluding chat/auth errors.
- `backend/Code.js:4355-4431` — added `sendTelegramPhoto(photoUrl, caption, plainText, throwOnError)` with caption truncation (`<= 1024`), `TELEGRAM_BOT_TOKEN` redaction, and `retry_after` extraction on HTTP 429.
- `backend/Code.js:4437-4499` — updated `sendTelegramDigestMessages(payload)` to support `payload.items` (per-item photo cards with fallback to `sendTelegramNotification` and `{ sent, total, photos, fallbacks }`) while preserving the `payload.messages` path unchanged.
- `tools/mgeko_daily_telegram_digest.py:45-61` — added `MAX_CAPTION_CHARS = 1024`, `DEFAULT_ITEM_DELAY_SECONDS = 3.1`, and fallback/retry regex helpers; preserved `cover` in `filter_and_sort_books` and `dedupe_new_items`.
- `tools/mgeko_daily_telegram_digest.py:220-289` — added `_fit_caption`, `build_item_caption`, `build_digest_items` (no summary header message), `_is_photo_fallback_error`, and `_extract_retry_after`.
- `tools/mgeko_daily_telegram_digest.py:404-586` — added `send_direct_telegram_items` and `send_via_gas_relay_items` (1 item per POST, single 429 retry honoring `retry_after`, fail-fast on non-fallback errors, configurable delay). Kept legacy `send_via_gas_relay`.
- `tools/mgeko_daily_telegram_digest.py:625-720` — added `--delay` CLI flag, fixed stale "HTML" wording, and updated `main()` to build and send per-item cards with `--dry-run` preview.
- `tests/test_mgeko_telegram_relay.js` — added 5 tests covering `isTelegramPhotoFallbackError_`, `sendTelegramPhoto`, and `sendTelegramDigestMessages` `items` mode (15/15 passing).
- `tests/test_mgeko_daily_telegram_digest.py` — added 5 tests covering `cover` preservation, caption/item building, `send_via_gas_relay_items`, and `send_direct_telegram_items` (10/10 passing).

## Verification Evidence

- `node --check backend/Code.js` -> exit `0`
- `node tests/test_mgeko_telegram_relay.js` -> exit `0` (`15/15 PASS`)
- `python -m pytest tests/test_mgeko_daily_telegram_digest.py` -> exit `0` (`13 passed`)
- `reviewer` `scrutinize` -> `verdict: ship`
- `python tools/mgeko_daily_telegram_digest.py --hours 24 --dry-run` -> exit `0` (`[DRY-RUN] updates=25 new=0 items=25`, all items have cover URLs and captions <= 333 chars)
- `clasp push --force` -> exit `0` (pushed 4 files)
- `clasp deploy -i AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw -d "Support per-item Telegram photo cards with fallback in SEND_TELEGRAM_DIGEST"` -> exit `0` (deployed `@177`)

## Next Steps

1. Done — merged to `main` via squash PR after `reviewer` `verdict: ship`.
