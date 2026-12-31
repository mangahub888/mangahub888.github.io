# Local Translation Worker Cooldown and Guardrails

> Sources: Session work on `d:\new backend\mangahub888.github.io` (Ticket 0062, commit `2ddbbb5`), 2026-12-24
> Updated: 2026-12-27

## Overview

The local translation runner (`tools/translator/local_worker.py`) polls GAS for pending glossary and `รอแปล` translation jobs, managed on Windows via the `MangaHub-LocalTranslationWorker` scheduled task. Ticket `0062` (commit `2ddbbb5`) reduced the default post-chapter cooldown from `300` seconds to `30` seconds.

## Cooldown Defaults (Ticket 0062)

- `tools/translator/local_worker.py`:
  - `compute_adaptive_delay_seconds()` default `base_delay_seconds` changed from `300` to `30` (all adaptive tiers cap at `30`).
  - CLI `--delay-seconds` default changed from `300` to `30`.
  - Unchanged: `DEFAULT_RETRY_COOLDOWNS = (300, 900, 1800)`, `DEFAULT_FULL_POLL_SAFETY_SECONDS = 300.0`, and `--lease-ttl` (`max(900, args.delay_seconds + 300)`).
- `tools/translator/install_worker_startup.ps1`: `[int]$DelaySeconds` default changed from `300` to `30`.
- `tests/test_glossary_queue_worker.py`: default assertions updated to `30` / `delay=30s`; explicit `base_delay_seconds=300` tier checks retained.

## Windows Scheduled Task Override

- `MangaHub-LocalTranslationWorker` previously passed explicit `--delay-seconds 180 --poll-interval 120`, which overrides code defaults until re-registered.
- Re-registered on `2026-12-24` with `.\tools\translator\install_worker_startup.ps1 -DelaySeconds 30 -PollInterval 120` and restarted.
- Verified in `logs/local_worker.log` (`delay=30s, adaptive=ON, poll=120s, lease=ON(id=TEACHER, ttl=900s)`).

## Why `รอแปล` Chapters Can Be Skipped

`fetch_pending_jobs()` enforces an `already_translated_or_done` guardrail: any row where `translatestatus`, `typesetstatus`, `publishstatus`, or `poststatus` is done (`เสร็จแล้ว` / `done`) is skipped even when `ocrstatus == 'รอแปล'`.

On `2026-12-24`, 4 rows with `ocrstatus='รอแปล'` were skipped because `translatestatus='เสร็จแล้ว'`:
- `1797956935509` (ก่อกำเนิดราชันย์อสูร สู่หนทางวิวัฒนาการ ch. `122`, `typesetstatus='กำลังทำ'`)
- `1797773368353` (วินาทีละ 1 โครงกระดูกฯ ch. `1`, `typesetstatus='รอเริ่ม'`)
- `1796337398422` (ยุควิทยายุทธ์เดือดฯ ch. `11`, all downstream statuses `'เสร็จแล้ว'`)
- `1797984527816` (ยุคเปลี่ยนอาชีพ: ซัมมอนเนอร์อันเดดฯ ch. `16`, `typesetstatus='เสร็จแล้ว'`)

To re-translate such a chapter, reset `translatestatus` from `เสร็จแล้ว` to `รอเริ่ม` (or change the upstream UI/backend that sets `รอแปล`).

## Operational Pitfalls

- **Python `tests` namespace shadowing:** Running `python -m unittest tests.test_glossary_queue_worker -v` fails with `ModuleNotFoundError` because `site-packages\tests\__init__.py` shadows the repo's `tests/` directory. Run with `$env:PYTHONPATH = (Get-Location).Path; python -m unittest discover -s tests -p "test_glossary_queue_worker.py" -v` instead.
- **Windows console Thai glyphs:** `□□□□□` in the console window is only a font rendering issue; UTF-8 matching against `'รอแปล'` still works normally.
- **Separate Raw Pipeline cooldowns (unchanged in Ticket 0062):** `.github/workflows/auto_raw_tracker.yml`, `kuaikan_auto_purchaser.yml`, `thunderscans_auto_purchaser.yml`, their Python scripts, `tools/ldplayer_auto_runner.py` (`--interval: 300`), and `backend/Code.js` (`triggerGitHubRawTrackerPipeline`: `'300'`; `ACTIVE_COOLDOWN_MS = 60 * 60 * 1000` is an Export PSD lock, not a chapter delay).

## OCR Upload Gate, OAuth2 Refresh Token, and `PROMPT2 TEMPT` Fallback

- **Fail-fast upload gate (`tools/gdrive_ocr_job.py`):** `upload_file_to_source_folder()` retries transient Drive API failures with bounded exponential backoff (`max_retries=3`, `backoff_base=1.0`). When `--upload-to-source` is enabled, if `drive_service` is `None` or either required upload (`.mtp` or OCR `.txt`) fails, the job exits non-zero and must not call `notify_gas_ocr_completed()` or write `gas_notify_payload.json` with `ocrstatus='รอแปล'`.
- **OAuth2 refresh token auth (`GDRIVE_OAUTH_TOKEN_JSON`):** `.github/workflows/gdrive_ocr.yml` passes `secrets.GDRIVE_OAUTH_TOKEN_JSON` into `tools/gdrive_ocr_job.py`. `get_drive_service()` checks auth in order: (1) `GOOGLE_ACCESS_TOKEN`, (2) `GDRIVE_OAUTH_TOKEN_JSON` (raw JSON string or file path, refreshed via `Request()` when expired or missing an access token), (3) `GDRIVE_SERVICE_ACCOUNT_KEY`. Error logs report only the exception class name so tokens/secrets are never leaked.
- **Translator `PROMPT2 TEMPT` fallback (`tools/translator/gdocs_client.py`):** `download_source_txt_from_folder()` prefers non-temporary `.txt` files. Only when none exist does it query Drive for `PROMPT2 TEMPT` or `mimeType = 'text/plain'` (excluding `(ชั่วคราว ห้ามใช้ลงคำ)` and preferring exact name `PROMPT2 TEMPT`), stripping the 4-section prompt header via `extract_source_text_from_prompt()`.
- **GAS `302` redirect `WinError 10054` retry & crash guard (`tools/translator/local_worker.py`):** During GAS Web App `302` redirects, Windows/Google can intermittently reset the TLS connection (`URLError: [WinError 10054]`). `post_gas()` retries transient `URLError`/`TimeoutError`/`ConnectionError`/`OSError` and HTTP `429`/`5xx` (checking `HTTPError` before `URLError` so `400`/`401`/`403`/`404` fail fast) with bounded exponential backoff (`max_retries=3`, `backoff_base=1.0`). Success/skip `update_extract_status()` calls in `process_one_item()` and `process_one_glossary_item()` log a warning and return `ok=False` on exception so `RetryTracker` backs off instead of tight-looping; `main()` also catches unexpected `Exception` (preserving `KeyboardInterrupt`) around both job handlers so transient errors cannot crash the daemon.
