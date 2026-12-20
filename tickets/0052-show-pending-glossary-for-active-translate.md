# Ticket 0052: Show Pending Glossary Status for รอเริ่ม/กำลังทำ Translate Rows

- **Status:** Done
- **Created:** 2026-12-20
- **Owner:** @coordinator
- **Blocked by:** none
- **Goal:** Display `รออัปเดต Glossary` beneath the translator name in `QueueView.tsx` even when `translatestatus` is `รอเริ่ม` or `กำลังทำ` (and `glossarystatus` is empty), without enqueueing backend glossary jobs prematurely.
- **Scope & Objective:**
  - Update `formatGlossaryStatusDisplay(glossaryStatus, glossaryTime, translateStatus)` in `frontend/src/lib/utils.ts` so empty `glossaryStatus` with `translateStatus` in `["รอเริ่ม", "กำลังทำ"]` returns `{ text: "รออัปเดต Glossary", tone: "pending" }`.
  - Pass `q.translatestatus` from `QueueView.tsx`.
  - Extend `frontend/test_glossary_status_display.mjs` to cover `รอเริ่ม` and `กำลังทำ` fallback cases and keep historical `เสร็จแล้ว` (with empty `glossaryStatus`) returning `null`.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Update `frontend/src/lib/utils.ts`, `frontend/src/components/views/QueueView.tsx`, and `frontend/test_glossary_status_display.mjs`.
- [x] **Slice 2:** Verify (`npm test`, `npm run build`), `@verifier-t52` `scrutinize` (`ship`), commit, and push to GitHub Pages.

## Acceptance Criteria
1. [x] When `glossarystatus` is empty and `translatestatus` is `รอเริ่ม` or `กำลังทำ`, `formatGlossaryStatusDisplay` returns `{ text: "รออัปเดต Glossary", tone: "pending" }`.
2. [x] Explicit `glossarystatus` (`รออัปเดต`, `กำลังอัปเดต`, `เสร็จแล้ว`) still takes precedence over `translatestatus`.
3. [x] Historical `translatestatus === "เสร็จแล้ว"` with empty `glossarystatus` still returns `null`.
4. [x] `npm --prefix frontend test` and `npm --prefix frontend run build` exit `0`.

## Resolution / Notes
- **Solution:** Added optional `translateStatus?: string` parameter to `formatGlossaryStatusDisplay()` in `frontend/src/lib/utils.ts`, passed `q.translatestatus` from `QueueView.tsx`, and added Test Group 6 in `frontend/test_glossary_status_display.mjs`.
- **Verification Evidence:**
  - `npm --prefix frontend run build` -> Exit `0` (`✓ built in 4.77s`)
  - `npm --prefix frontend test` -> Exit `0` (all 7 suites passed, including `test_glossary_status_display.mjs` 6/6)
  - `@verifier-t52` `scrutinize` -> `verdict: ship`
