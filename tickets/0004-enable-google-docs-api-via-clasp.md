# 0004: Enable Google Docs API & Scope in GAS via clasp

- **Status:** `done`
- **Blocked by:** None

## Goal
Enable `docs.googleapis.com` and add the `https://www.googleapis.com/auth/documents` OAuth scope in `backend/appsscript.json`, then push to Google Apps Script via `clasp push` so `GOOGLE_ACCESS_TOKEN` can read/update Tab 1 Glossary in Google Docs.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Add `docs` v1 `enabledAdvancedServices` and `documents` OAuth scope in `backend/appsscript.json`, run `clasp push`, and commit — `Verify -> /scrutinize -> ship -> commit`
- [x] **Slice 2:** Update `docs/SUMMARY_2026_12_02_GEMINI_TRANSLATOR.md` & Ticket `0004` `Resolution / Notes` — `Verify -> /scrutinize -> ship -> commit`

## Acceptance Criteria
- `backend/appsscript.json` includes `docs` v1 in `dependencies.enabledAdvancedServices` and `https://www.googleapis.com/auth/documents` in `oauthScopes`.
- `clasp push` succeeds cleanly.

## Resolution / Notes
- **Problem Encountered:** GitHub Actions run `46853962836` Step 7 failed with `HttpError 403 SERVICE_DISABLED` for `docs.googleapis.com` on Apps Script default GCP project `990271245424`.
- **Solution / How It Was Fixed:** Added `docs` v1 to `dependencies.enabledAdvancedServices` and `https://www.googleapis.com/auth/documents` to `oauthScopes` in `backend/appsscript.json`, then pushed via `clasp push --force`.
- **Data / Evidence Used:** Job `143365580268` raw log fetched via GitHub Actions API and `clasp push --force` output (`Pushed 4 files`).
