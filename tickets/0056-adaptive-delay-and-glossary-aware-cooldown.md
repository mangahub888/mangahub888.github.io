# Ticket 0056: Adaptive Delay & Glossary-Aware Cooldown for Local Translation Worker

- **Status:** done
- **Owner:** @coordinator
- **Created:** 2026-12-20
- **Blocked by:** none

**Goal:** Replace the fixed blocking 600s post-chapter `time.sleep()` in `tools/translator/local_worker.py` with an adaptive, queue-depth-aware, non-blocking cooldown so busy days drain faster without starving priority Glossary jobs, and update `tools/translator/install_worker_startup.ps1` + the live Windows Scheduled Task.

**Scope & Objective:**
- Workspace: `d:\manga_backend`
- `tools/translator/local_worker.py`:
  - Add `compute_adaptive_delay_seconds(remaining_translate: int, base_delay_seconds: int = 300, adaptive: bool = True) -> int`:
    - `remaining_translate >= 5` -> `min(base_delay_seconds, 60)`
    - `2 <= remaining_translate <= 4` -> `min(base_delay_seconds, 180)`
    - `remaining_translate <= 1` -> `base_delay_seconds`
    - When `adaptive=False` or `base_delay_seconds <= 0`, return `max(0, base_delay_seconds)`.
  - Change default `--delay-seconds` from `600` to `300`, and add `--no-adaptive-delay` flag (default adaptive ON).
  - Replace blocking `time.sleep(args.delay_seconds)` in `main()` with a loop-managed cooldown (`last_translate_done_at` / `cooldown_deadline`) that:
    - Keeps polling via `GET_DATA_VERSION` every `poll_interval` (clamped by remaining cooldown),
    - Executes Priority 1 `ready_glossary` jobs immediately without waiting for translate cooldown,
    - Dynamically shortens remaining cooldown if newly queued translate items push queue depth into a faster tier (`effective_deadline = min(cooldown_deadline, last_translate_done_at + compute_adaptive_delay_seconds(len(ready_translate), ...))`),
    - Preserves `skipped` / failed translation skipping cooldown, `LeaseHeartbeat`, and `KeyboardInterrupt` handling.
- `tools/translator/install_worker_startup.ps1`:
  - Update default `-DelaySeconds` from `600` to `300`.
- `tests/test_glossary_queue_worker.py`:
  - Add unit tests covering all adaptive tiers (`>=5 -> 60s`, `2-4 -> 180s`, `0-1 -> 300s`, `--no-adaptive-delay`, `base_delay <= 0`), Glossary interrupting active translate cooldown, and dynamic cooldown shortening when queue grows during cooldown.

## Task Slices & Micro-Commit Checklist
- [x] `slice-worker` (`@coder-py`): `d:\manga_backend\tools\translator\local_worker.py`, `d:\manga_backend\tools\translator\install_worker_startup.ps1`, `d:\manga_backend\tests\test_glossary_queue_worker.py`
- [x] `verify` (`@verifier`): ran `python -m unittest discover -s tests -p "test_glossary_queue_worker.py" -v` (26/26 OK), `py_compile`, PowerShell AST check (0 errors), CLI `--help` smoke check, and `scrutinize` -> `verdict: ship`
- [x] `live-task` (`@coordinator`): re-register `\MangaHub-LocalTranslationWorker` via `install_worker_startup.ps1 -DelaySeconds 300 -PollInterval 30` and restart the live worker process

## Acceptance Criteria
1. `compute_adaptive_delay_seconds` returns `60`, `180`, `300` for `>=5`, `2..4`, `0..1` remaining translate jobs respectively (capped by `base_delay_seconds`), and respects `adaptive=False` and `base_delay_seconds <= 0`.
2. Priority Glossary items run immediately during an active translate cooldown without waiting for the full delay.
3. Newly arriving translate chapters that cross into a higher queue-depth tier dynamically shorten the active cooldown.
4. `python -m unittest discover -s tests -p "test_glossary_queue_worker.py" -v` exits `0` and PowerShell AST check on `install_worker_startup.ps1` exits `0`.
5. Live Scheduled Task `\MangaHub-LocalTranslationWorker` is updated to `--delay-seconds 300` and restarted cleanly.

## Resolution / Notes
- Implemented via `auto-swarm` (`@coder-py` on `gemini-helium-high`, `@verifier` on `gemini-4-neon-medium`).
- Verified (`@verifier` `verdict: ship`): `Ran 26 tests in 0.089s / OK`, `py_compile=0`, `ps1_ast_errors=0`, `python -u -m tools.translator.local_worker --help` exit 0.
- Live Windows Scheduled Task `\MangaHub-LocalTranslationWorker` re-registered with `-DelaySeconds 300 -PollInterval 30` and restarted.
