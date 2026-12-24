# Local Translation Worker Cooldown Reduction (30s) & Skip Guardrail Diagnosis

- **Source:** Session work on `d:\new backend\mangahub888.github.io` (Ticket `0062`, commit `2ddbbb5`)
- **Collected:** 2026-12-24
- **Published:** 2026-12-24

## Ticket 0062 Changes (`2ddbbb5`)

Commit: `2ddbbb5` (`chore(translator): reduce worker cooldown default from 300s to 30s (Ticket 0062)`), pushed `046afb9..2ddbbb5  main -> main`.

Changed files (`3` code/test files: `3 files changed, 23 insertions(+), 14 deletions(-)`):
- `tools/translator/local_worker.py`:
  - `compute_adaptive_delay_seconds`: changed `base_delay_seconds: int = 300` to `base_delay_seconds: int = 30`.
  - `main()` argparse `--delay-seconds`: changed `default=300` to `default=30` and help text `(default: 300)` to `(default: 30)`.
  - Unchanged: `DEFAULT_RETRY_COOLDOWNS = (300, 900, 1800)`, `DEFAULT_FULL_POLL_SAFETY_SECONDS = 300.0`, and `--lease-ttl` calculation (`max(900, args.delay_seconds + 300)`).
- `tools/translator/install_worker_startup.ps1`:
  - Changed `[int]$DelaySeconds = 300` to `[int]$DelaySeconds = 30`.
  - Updated `.EXAMPLE` comment `-DelaySeconds 300` to `-DelaySeconds 30`.
- `tests/test_glossary_queue_worker.py`:
  - Updated default assertions in `test_compute_adaptive_delay_seconds_tiers_and_flags` (expects `30` for 10, 5, 4, 2, 1, 0, -1) and kept explicit `base_delay_seconds=300` tier checks (`60`, `60`, `180`, `180`, `300`, `300`, `300`).
  - Updated both `delay=300s` assertions in `test_startup_log_defaults_and_no_adaptive_flag` to `delay=30s`.

## Verification

- `$env:PYTHONPATH = (Get-Location).Path; python -m unittest discover -s tests -p "test_glossary_queue_worker.py" -v` -> Exit code `0`, `Ran 26 tests in 0.110s — OK`.
- Note: `python -m unittest tests.test_glossary_queue_worker -v` failed with `ModuleNotFoundError: No module named 'tests.test_glossary_queue_worker'` because repo `tests/` has no `__init__.py` and is shadowed by `C:\Users\HP01\AppData\Local\Programs\Python\Python311\Lib\site-packages\tests\__init__.py`.
- `@advisor` `scrutinize`: `verdict: ship` (no defects or `suggest change` items).

## Windows Scheduled Task (`MangaHub-LocalTranslationWorker`)

- Previously registered with explicit override args: `-u -m tools.translator.local_worker --delay-seconds 180 --poll-interval 120`.
- Because explicit `--delay-seconds 180` overrides the code default, the task must be re-registered and restarted to apply `30s`.
- Re-registered on 2026-12-24 via: `.\tools\translator\install_worker_startup.ps1 -DelaySeconds 30 -PollInterval 120` (preserving `--poll-interval 120`).
- Verified live in `logs/local_worker.log`:
  - `[2026-12-24 09:43:03] Local Translation Worker online (provider=antigravity, target='รอแปล', delay=30s, adaptive=ON, poll=120s, lease=ON(id=TEACHER, ttl=900s))`
  - `[2026-12-24 09:43:06] Acquired active translator lease (worker_id='TEACHER', ttl=900s, expires_at=2026-12-24T02:58:05.516Z)`

## Why `รอแปล` Chapters Were Skipped (`already_translated_or_done`)

In `tools/translator/local_worker.py` `fetch_pending_jobs()`, translate items are filtered by:
```python
already_translated_or_done = any(
    _is_done_status(item.get(k))
    for k in ("translatestatus", "typesetstatus", "publishstatus", "poststatus")
)
```
An item is only queued for translation when `matches_translate and not already_translated_or_done and folder_id`.

Live GAS snapshot on 2026-12-24 showed 4 items with `ocrstatus == 'รอแปล'` skipped because `already_done == True`:
- `1797956935509` — ก่อกำเนิดราชันย์อสูร สู่หนทางวิวัฒนาการ ch. `122`: `ocrstatus='รอแปล'`, `translatestatus='เสร็จแล้ว'`, `typesetstatus='กำลังทำ'`
- `1797773368353` — วินาทีละ 1 โครงกระดูก: ข้าเปิดฉากภัยพิบัติอันเดดกลางสนามสอบเข้ามหาลัย! ch. `1`: `ocrstatus='รอแปล'`, `translatestatus='เสร็จแล้ว'`, `typesetstatus='รอเริ่ม'`
- `1796337398422` — ยุควิทยายุทธ์เดือด: เซลล์ของข้าวิวัฒนาการไร้ขีดจำกัด! ch. `11`: `ocrstatus='รอแปล'`, `translatestatus='เสร็จแล้ว'`, `typesetstatus='เสร็จแล้ว'`, `publishstatus='เสร็จแล้ว'`, `poststatus='เสร็จแล้ว'`
- `1797984527816` — ยุคเปลี่ยนอาชีพ: ซัมมอนเนอร์อันเดด ข้าเพียงผู้เดียวคือภัยพิบัติ! ch. `16`: `ocrstatus='รอแปล'`, `translatestatus='เสร็จแล้ว'`, `typesetstatus='เสร็จแล้ว'`

Display note: Thai text in the Windows console window renders as `□□□□□` due to console font glyphs only; matching against `'รอแปล'` remains UTF-8 and unaffected.

## Raw Pipeline Cooldown Inventory (Not Changed in Ticket 0062)

These remain at `300` seconds (or their existing lower defaults) outside the translator worker scope:
- `.github/workflows/auto_raw_tracker.yml` (`cooldown_seconds`: `'300'`), `tools/auto_raw_tracker.py` (`COOLDOWN_SECONDS`: `"300"`)
- `.github/workflows/kuaikan_auto_purchaser.yml` (`cooldown_seconds`: `'300'`), `tools/kuaikan_playwright_purchaser.py` (`--cooldown`: `300`)
- `.github/workflows/thunderscans_auto_purchaser.yml` (`cooldown_seconds`: `'300'`), `tools/thunderscans_purchaser.py` (fallback: `"300"`)
- `tools/ldplayer_auto_runner.py` (`--interval`: `300`, `--cooldown`: `20`)
- `backend/Code.js` `triggerGitHubRawTrackerPipeline` (`cooldown_seconds: '300'`)
- `backend/Code.js` `ACTIVE_COOLDOWN_MS = 60 * 60 * 1000` (60-minute Export PSD duplicate-run lock; do not reduce)
- Already under 30s: `tools/comix_purchaser.py` (`--cooldown`: `15`), `tools/tencent_ldplayer_pipeline.py` (`--cooldown`: `20`)
