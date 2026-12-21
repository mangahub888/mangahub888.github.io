# Ticket 0058: Auto Step Filter by Configured Actor Role

- **Status:** done
- **Owner:** @coordinator
- **Created:** 2026-12-20
- **Blocked by:** none

**Goal:** Persist a per-device role (`mangahub_actor_role`) alongside the actor/machine name (`mangahub_actor`) in `localStorage` via a modal in `QueueView`, and automatically select the matching `stepFilter` on page load/reload and when saving the device identity, without relying on `TeamView` roles or overriding manual user filter changes later.

**Scope & Objective:**
- Workspace: `d:\manga_backend`
- `frontend/src/api/gasClient.ts`: Added `STORAGE_ACTOR_ROLE_KEY = "mangahub_actor_role"`, `getActorRole()`, and `setActorRole(role)`.
- `frontend/src/lib/utils.ts`: Exported `ACTOR_ROLE_OPTIONS`, `resolveActorRoleStepFilter(actorRole)`, and `getActorRoleShortLabel(actorRole)` with standard mapping (`Translator -> translate`, `Editor/Typesetter -> typeset`, `Raw Provider/Uploader -> upload`, `Cleaner/Draft -> extract`, `Publisher -> publish`, `Poster -> post`, `Multi-role`/empty/unknown -> `all`).
- `frontend/src/components/views/QueueView.tsx`:
  - Initialized `stepFilter` synchronously from `resolveActorRoleStepFilter(getActorRole())`.
  - Replaced `window.prompt` in `handleSetActor` with a Device Identity Dialog modal to edit both `ชื่อเครื่อง/ผู้ใช้งาน` (`actor`) and `ตำแหน่งประจำเครื่อง` (`actorRole`), and displayed both on the header button.
  - On modal save, persisted both and immediately updated `assigneeFilter` and `stepFilter` (resetting `completionFilter` from `"complete"` to `"incomplete"` if `nextStep !== "all"`).
- `frontend/test_actor_assignee_filter.mjs`: Added unit tests (Tests 7–11) for `ACTOR_ROLE_OPTIONS`, `resolveActorRoleStepFilter`, and `getActorRoleShortLabel`.

## Task Slices & Micro-Commit Checklist
- [x] `slice-fe` (`@coder-fe2`): `gasClient.ts`, `utils.ts`, `QueueView.tsx`, `test_actor_assignee_filter.mjs`.
- [x] `verify + /interrogate` (`@verifier2` + cross-vendor `@interrogator` on `Claude Opus 5.5 High`): `no verified findings`, `verdict: ship`.

## Acceptance Criteria
1. [x] `getActorRole()` / `setActorRole()` persist and clear `mangahub_actor_role` safely in `localStorage`.
2. [x] `resolveActorRoleStepFilter` maps all standard roles accurately and returns `"all"` for `Multi-role`, empty, null, undefined, or unknown values.
3. [x] Reloading `QueueView` with a saved role immediately initializes `stepFilter` to the mapped step without flicker and does not override manual user changes later (verified in headless Chrome by `@interrogator`).
4. [x] Clicking the actor/device button opens a Dialog to set both machine name and role; saving immediately updates both `assigneeFilter` and `stepFilter`.
5. [x] `cd d:\manga_backend\frontend && npm test` and `npm run build` exit `0`, and cross-model `/interrogate` reported zero verified findings.

## Resolution / Notes
- Implemented via `auto-swarm` (`@coder-fe2`) and verified by cross-model `/interrogate` panel (`@verifier2` on `Gemini Neon (Medium)` + `@interrogator` on `Claude Opus 5.5 (High)`, including headless Chrome DOM verification of `QueueView.tsx`).
- Verified: `npm test` (9/9 suites, exit 0), `npm run build` (exit 0), `/interrogate` (`no verified findings`), `scrutinize` (`verdict: ship`).
