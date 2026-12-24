# Ticket 0067: Fix KuaiKan Wallet Sync Silent Failures & Add Diagnostics

- **ID:** 0067
- **Status:** done
- **Owner:** @coordinator
- **Date:** 2026-12-24
- **Playbook:** `bugfix`
- **Verification Profile:** `app` (scoped checks: `node --check backend/Code.js`, `npm run build` in main repo)
- **Goal:** Stop `checkKuaikanWalletStatus()` from silently hiding HTTP/API/cookie failures behind stale `PropertiesService` balance (`2,889 KK`), expose `walletSync` diagnostics to the frontend, and surface sync failures clearly in `checkWallet()` toast and `KuaikanCoinWarningBanner`.
- **Scope & Objective:** Surgical edits to `backend/Code.js`, `frontend/src/lib/kuaikanCoinAlert.ts`, and `frontend/src/components/ui/KuaikanCoinWarningBanner.tsx` only. No unrelated refactors, no cookie/secret leaks.
- **Blocked by:** None

## Task Slices & Micro-Commit Checklist
- [x] Read `backend/Code.js:7340-7560`, `kuaikanCoinAlert.ts`, `KuaikanCoinWarningBanner.tsx` and confirm root cause
- [x] Add `walletSync` diagnostics and `present_balance` fallback in `backend/Code.js` (`@worker-kuaikan`)
- [x] Surface `walletSync.ok === false` error in `kuaikanCoinAlert.ts` toast and `KuaikanCoinWarningBanner.tsx` (`@worker-kuaikan`)
- [x] Verify with `node --check backend/Code.js` and `@advisor-67` `scrutinize` (`verdict: ship`)

## Acceptance Criteria
- When `h5_list` returns non-200, non-JSON, API error code, missing `data.user_account`, or throws, `walletSync.ok` is `false` with a safe `error` string (no cookie/secrets) and cached `coinBalance` is kept only as fallback.
- When `h5_list` succeeds, `walletSync.ok` is `true`, `accountKeys` lists `Object.keys(acc)`, and `latest_present_balance` falls back to `present_balance` only when `latest_present_balance` is `undefined`/`null`.
- Frontend `checkWallet()` displays `toast.error` on `walletSync.ok === false` instead of a fake success toast, and `KuaikanCoinWarningBanner` displays a compact stale-cache warning line.
- `node --check backend/Code.js` exited `0`; full `npm run build` runs in main repo after checkout (worktree lacks `node_modules`).

## Resolution / Notes
Passed independent `scrutinize` (`@advisor-67`, `verdict: ship`). All 3 files staged on branch `swarm-worker-kuaikan-cfebf7cb-mangahub888-github-io` (`tree_sha: 5f9c72ba6d4fff4927d57315efcaffc869f07b64`).
