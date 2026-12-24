# 0063 - Fix KuaiKan Stale Coin Alert Balance Sync

- **Status:** done
- **Owner:** `@worker-kuaikan-fix`
- **Created:** 2026-12-24
- **Goal:** Ensure the KuaiKan VIP Early Access warning banner always displays the live wallet `coinBalance` instead of a stale cached `currentAlert.currentBalance`.
- **Scope & Objective:** Sync `session.coinAlert.currentBalance` inside `checkKuaikanWalletStatus()` in `backend/Code.js` and prioritize live `coinBalance` over `currentAlert.currentBalance` in `frontend/src/components/ui/KuaikanCoinWarningBanner.tsx`.
- **Blocked by:** None
- **Files Owned:**
  - `backend/Code.js`
  - `frontend/src/components/ui/KuaikanCoinWarningBanner.tsx`

## Task Slices & Micro-Commit Checklist
- [x] Sync `session.coinAlert.currentBalance = session.coinBalance` in `backend/Code.js` (`checkKuaikanWalletStatus`)
- [x] Prefer live `coinBalance` over `currentAlert.currentBalance` in `frontend/src/components/ui/KuaikanCoinWarningBanner.tsx`
- [x] Run `node --check backend/Code.js` and frontend typecheck (`tsc --noEmit`)
- [x] Independent `@advisor` `scrutinize` pass (`verdict: ship`)

## Acceptance Criteria
- `checkKuaikanWalletStatus()` updates `session.coinAlert.currentBalance` whenever `session.coinAlert` is already present.
- `KuaikanCoinWarningBanner.tsx` displays `coinBalance` when non-null/non-undefined, falling back to `currentAlert.currentBalance`, then `0`.
- `node --check backend/Code.js` exits with code 0.
- Frontend typecheck exits with code 0.

## Resolution / Notes
Landed in `d:\new backend\mangahub888.github.io` after `@advisor` returned `[verdict: ship]` (board message #14).
- `backend/Code.js:7141-7143`: added sync `if (session.coinAlert && typeof session.coinAlert === 'object') { session.coinAlert.currentBalance = session.coinBalance; }`.
- `frontend/src/components/ui/KuaikanCoinWarningBanner.tsx:55-60`: flipped fallback priority to prefer live `coinBalance` over `currentAlert.currentBalance`.
