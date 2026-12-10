# Ticket 0048: Auto-Reauth on Expired Google OAuth2 Refresh Token

- **Status:** Done
- **Created:** 2026-12-10
- **Owner:** @coordinator

## Goal
Prevent `google.auth.exceptions.RefreshError: invalid_grant: Token has been expired or revoked.` in `D:\manga_backend\tools\translator\gdocs_client.py` from crashing the Local Translation Worker permanently by catching `RefreshError`, removing the stale `token.json`, and falling back to `InstalledAppFlow` using `credentials.json` (or raising a clear `RuntimeError` if `credentials.json` is absent), then regenerate a fresh `D:\manga_backend\token.json`.

## Pre-Edit Hook Feasibility Gate
- OAuth refresh-token expiration (`invalid_grant`) is an external runtime API error, not a static file/edit-time invariant enforceable via `.agents/hooks.json`. Deterministic protection is enforced via unit tests in `D:\manga_backend\tests\test_gdocs_auth.py`.

## Slices
- **Slice 1:** Open Ticket 0048 and initialize Swarm execution.
- **Slice 2:** Update `D:\manga_backend\tools\translator\gdocs_client.py` (`get_google_credentials`) to catch `RefreshError`, remove stale `token_path`, and fall back to `InstalledAppFlow` when `credentials_path` exists; add unit tests in `D:\manga_backend\tests\test_gdocs_auth.py`.
- **Slice 3:** `@verifier` runs unit tests and `/scrutinize` review on the diff.
- **Slice 4:** Run live `get_google_credentials()` in `D:\manga_backend` to trigger browser re-auth and write a fresh `D:\manga_backend\token.json`, then record evidence and close Ticket 0048.

## Resolution / Notes
- **Problem:** Local Translation Worker failed on every chapter with `google.auth.exceptions.RefreshError: ('invalid_grant: Token has been expired or revoked.', ...)` at `tools/translator/gdocs_client.py:125`.
- **Root Cause:** Local OAuth2 `token.json` refresh token expired/revoked (Google Cloud OAuth app in Testing mode expires refresh tokens after 7 days), and `get_google_credentials()` did not catch `RefreshError`, crashing instead of removing the stale `token.json` and falling back to `InstalledAppFlow` via `credentials.json`.
- **Solution:** Updated `get_google_credentials()` in `tools/translator/gdocs_client.py` to catch `google.auth.exceptions.RefreshError`, log a warning, remove the stale `token_path`, and fall through to `InstalledAppFlow` when `credentials_path` exists (or raise `RuntimeError` if missing). Added 3 unit tests in `tests/test_gdocs_auth.py`. Regenerated live `D:\manga_backend\token.json` via browser OAuth consent.
- **Verification Evidence:**
  - `python -m py_compile D:\manga_backend\tools\translator\gdocs_client.py` -> Exit `0`
  - `python -m unittest discover -s D:\manga_backend\tests -p "test_gdocs_auth.py" -v` -> Exit `0` (`Ran 3 tests ... OK`)
  - `@verifier` `/scrutinize` review -> `Verdict: ship`
  - Live smoke check: `GoogleWorkspaceClient()` + `drive.files().list(pageSize=1)` -> Exit `0` (`🔑 Authenticated Google APIs via local OAuth2`, `Drive OK: True`, `token.json` refreshed `2026-12-10 12:39:09 PM`).
- **Long-Term Note:** Publish the Google Cloud OAuth Consent Screen from **Testing** to **In Production** (or set `GDRIVE_SERVICE_ACCOUNT_KEY`) to stop 7-day refresh token expiration.
