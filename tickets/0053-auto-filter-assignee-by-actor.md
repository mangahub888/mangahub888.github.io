# Ticket 0053: Auto-Filter Team Member Select by Configured Actor Name

- **Status:** Done
- **Created:** 2026-12-20
- **Owner:** @coordinator
- **Blocked by:** none
- **Goal:** When the user has configured their actor/device name (`getActorName()` / `setActorName()`), automatically select that matching active team member in the `QueueView` team member `SearchableSelect` filter on initial load and when updating the actor name, without overriding manual user filter changes on subsequent data refreshes.
- **Scope & Objective:**
  - Export pure helper `resolveActorAssigneeFilter(actorName, teamList)` in `frontend/src/lib/utils.ts` (case-insensitive trimmed match against `status === "Active"` members, returning exact canonical `m.name` or `"all"`).
  - Wire into `frontend/src/components/views/QueueView.tsx`:
    - Auto-apply once when `actor` is set and `teamList` loads (unless user already manually changed `assigneeFilter`).
    - Immediately update `assigneeFilter` when `handleSetActor` saves a new name (matching member name, or `"all"` if cleared/unmatched).
  - Add unit tests in `frontend/test_actor_assignee_filter.mjs` and wire into `frontend/package.json` `scripts.test`.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Add `resolveActorAssigneeFilter`, wire into `QueueView.tsx`, add unit tests in `test_actor_assignee_filter.mjs` & `package.json`.
- [x] **Slice 2:** Verify (`npm run build`, `npm test`), `@verifier-t53` `scrutinize` (`ship`), commit, and push to GitHub Pages.

## Acceptance Criteria
1. [x] `resolveActorAssigneeFilter` matches active team members case-insensitively with whitespace trimmed and returns exact canonical `m.name`.
2. [x] Inactive members, empty actor names, and unmatched names return `"all"`.
3. [x] Opening `QueueView` with a saved actor name auto-selects that member once `teamList` is populated, and subsequent `teamList` refreshes do NOT override a user's manual dropdown selection.
4. [x] Updating the actor name via `handleSetActor` immediately updates `assigneeFilter` to the matched member (or `"all"` if cleared/unmatched).
5. [x] `npm --prefix frontend run build` and `npm --prefix frontend test` exit `0`.

## Resolution / Notes
- **Solution:** Exported `resolveActorAssigneeFilter` in `frontend/src/lib/utils.ts` (aligned strictly with `m.status === "Active"` and exact canonical `m.name` matching `assigneeOptions`), wired auto-apply + manual override protection + immediate `handleSetActor` sync in `frontend/src/components/views/QueueView.tsx`, and added 6 unit test groups in `frontend/test_actor_assignee_filter.mjs` wired into `frontend/package.json`.
- **Verification Evidence:**
  - `npm --prefix frontend run build` -> Exit `0` (`✓ built in 3.65s`)
  - `npm --prefix frontend test` -> Exit `0` (all 8 suites passed, including `test_actor_assignee_filter.mjs` 6/6)
  - `@verifier-t53` `scrutinize` -> `verdict: ship` (after fixing `m.status`/`m.name` trim seam caught in round 1)
