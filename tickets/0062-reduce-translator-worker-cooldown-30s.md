# Ticket 0062: Reduce Translator Worker Cooldown Default to 30s

- **Status:** done
- **Owner:** @coordinator
- **Created:** 2026-12-24
- **Blocked by:** none

**Goal:** Reduce the default post-chapter cooldown/delay of the local translation runner (`tools/translator/local_worker.py` and `tools/translator/install_worker_startup.ps1`) from `300` seconds to `30` seconds.

**Scope & Objective:**
- `tools/translator/local_worker.py`:
  - `compute_adaptive_delay_seconds`: change `base_delay_seconds: int = 300` to `30`.
  - `main()` argparse: change `--delay-seconds` `default=300` to `30` and help text `(default: 300)` to `(default: 30)`.
  - Leave `DEFAULT_RETRY_COOLDOWNS`, `DEFAULT_FULL_POLL_SAFETY_SECONDS`, and `--lease-ttl` unchanged.
- `tools/translator/install_worker_startup.ps1`:
  - Change `[int]$DelaySeconds = 300` to `30` and update example comment.
- `tests/test_glossary_queue_worker.py`:
  - Update default assertions in `test_compute_adaptive_delay_seconds_tiers_and_flags` and `test_startup_log_defaults_and_no_adaptive_flag`.

## Task Slices & Micro-Commit Checklist
- [x] `slice-worker`: Update `local_worker.py`, `install_worker_startup.ps1`, and `test_glossary_queue_worker.py`.
- [x] `verify`: Run `python -m unittest discover -s tests -p "test_glossary_queue_worker.py" -v` and inspect `git diff`.

## Acceptance Criteria
1. [x] `compute_adaptive_delay_seconds` and `--delay-seconds` default to `30`.
2. [x] `install_worker_startup.ps1` defaults `-DelaySeconds` to `30`.
3. [x] `python -m unittest discover -s tests -p "test_glossary_queue_worker.py" -v` passes with exit code 0 (26/26).
4. [x] Scheduled task `MangaHub-LocalTranslationWorker` status/args reported clearly without modifying it unprompted.

## Resolution / Notes
- Executed via `share` workspace subagent (`Translator Worker Patcher`) and applied cleanly to main repo (`3 files changed, 23 insertions(+), 14 deletions(-)`).
- Verified in main repo with `$env:PYTHONPATH = (Get-Location).Path; python -m unittest discover -s tests -p "test_glossary_queue_worker.py" -v` -> Exit 0, `Ran 26 tests in 0.110s — OK`.
- Note: Scheduled task `MangaHub-LocalTranslationWorker` is currently `Running` with explicit args `--delay-seconds 180 --poll-interval 120`, which overrides the new `30s` code default until re-registered/restarted.
