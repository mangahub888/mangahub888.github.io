# Ticket 0057: Fix KuaiKan NUXT Ch.1 Parser & Backfill เคล็ดกายาจักรพรรดิเก้าดารา Ch.1

- **Status:** done
- **Owner:** @coordinator
- **Created:** 2026-12-20
- **Blocked by:** none

**Goal:** Fix the KuaiKan HTML chapter parser in `backend/Code.js` (`getRawTrackerPendingChapters`) so Chapter 1 is never skipped when Nuxt SSR (`window.__NUXT__`) deduplicates its `comicId` into an earlier IIFE parameter, add a deterministic Node regression test, push to GAS, and backfill Chapter 1 (`comicId: 855174`, `第1话 远古记忆`) of เคล็ดกายาจักรพรรดิเก้าดารา (`mangaid: 107`, KuaiKan `topic/28067`).

**Scope & Objective:**
- Workspace: `d:\manga_backend`
- `backend/Code.js`:
  - Added pure helper `extractKuaikanRawChaptersFromHtml_(html)` used by `getRawTrackerPendingChapters()`.
  - Primary extraction: parses `window.__NUXT__=(function(params){...}(args))` safely without `eval`, maps parameter names to resolved argument values, locates `comics:[...]`, and extracts deduplicated `{ comicId, title }` entries in order.
  - Fallback extraction: falls back to the existing `comicEntryRegex` if `__NUXT__` parsing yields 0 items.
- `tests/test_kuaikan_nuxt_parser.js`:
  - Deterministic Node.js unit test loading `extractKuaikanRawChaptersFromHtml_` and `resolveKuaikanChapterNumbers_` from `backend/Code.js` via `vm`.
- Deployment & Backfill (`@coordinator`):
  - Pushed and deployed GAS web app `@166` (`AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw`).
  - Backfilled Chapter 1 (`comicId: 855174`, `第1话 远古记忆`, 264 slices -> 23 SmartStitch pages) via `tools/auto_raw_tracker.py` `process_single_chapter`.

## Task Slices & Micro-Commit Checklist
- [x] `slice-parser` (`@coder-gas-wt`): `d:\manga_backend\backend\Code.js`, `d:\manga_backend\tests\test_kuaikan_nuxt_parser.js`
- [x] `verify` (`@verifier`): ran `node --check`, `node tests/test_kuaikan_nuxt_parser.js` (4/4 PASS), live `topic/28067` smoke test (7/7 chapters including `855174 | 第1话 远古记忆`), and `scrutinize` -> `verdict: ship`
- [x] `deploy-and-backfill` (`@coordinator`): `clasp push --force`, `clasp deploy @166`, backfilled Ch.1 (`comicId: 855174`) to `https://drive.google.com/drive/folders/1ahJxICCl4EF1YhF9geGrNikHJb8wnA_B`, verified WorkQueue & `lastchapter=7`

## Acceptance Criteria
1. `extractKuaikanRawChaptersFromHtml_(html)` extracts Chapter 1 (`855174 | 第1话 远古记忆`) even when its `id` is hoisted/deduplicated into an earlier `__NUXT__` IIFE parameter (`id:h`).
2. `node d:\manga_backend\tests\test_kuaikan_nuxt_parser.js` exits `0` with all assertions passing.
3. `node --check d:\manga_backend\backend\Code.js` exits `0`.
4. Live smoke test against `https://www.kuaikanmanhua.com/web/topic/28067/` returns 7 chapters (`855174`..`859324`, Ch.1..Ch.7).
5. `เคล็ดกายาจักรพรรดิเก้าดารา` Ch.1 (`comicId: 855174`) is downloaded, uploaded to Drive, recorded in WorkQueue, and `lastchapter` stays `7`.

## Resolution / Notes
- Implemented via `auto-swarm` (`@coder-gas-wt` on `gemini-helium-high`, `@verifier` on `gemini-4-neon-medium`).
- Verified (`@verifier` `verdict: ship`): `node --check` exit `0`, `node tests/test_kuaikan_nuxt_parser.js` exit `0` (`ALL TESTS PASSED`), live KuaiKan `topic/28067` smoke test returned 7/7 chapters (`855174 | 第1话 远古记忆` through `859324 | 第7话 逆穴引`).
- Deployed GAS production web app `@166` (`clasp push --force` + `clasp deploy`).
- Backfilled Ch.1 (`comicId: 855174`): 264/264 slices -> 23 SmartStitch pages uploaded to `https://drive.google.com/drive/folders/1ahJxICCl4EF1YhF9geGrNikHJb8wnA_B` and recorded in WorkQueue.
