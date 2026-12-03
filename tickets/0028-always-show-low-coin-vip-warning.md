# 0028: Always Show Low-Coin (< 3,000) / Low-VIP (< 7 Days) Warning Regardless of Old Dismissed Flag

- **Status:** done
- **Blocked by:** none

## Goal
Ensure the proactive `< 3,000` coins / `< 7` days VIP warning in `useKuaikanCoinAlert()` is never blocked by a stale `dismissed: true` flag from an old purchase-failure alert in `localStorage` or GAS.

## Scope & Objective
- In `frontend/src/lib/kuaikanCoinAlert.ts`, remove `!localAlert?.dismissed && !sessionData?.coinAlert?.dismissed` from the proactive `< 3,000` / `< 7` days threshold check so the warning always displays while the threshold is breached.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Remove stale `dismissed` guard on proactive threshold alert in `frontend/src/lib/kuaikanCoinAlert.ts`.
  - Verify -> `/scrutinize` -> ship -> commit

## Acceptance Criteria
1. Even if `localAlert.dismissed` or `sessionData.coinAlert.dismissed` is `true`, `KuaikanCoinHeaderBadge` displays `⚠️ เติมเงิน & ต่อ VIP` whenever `coinBalance < 3000` or `vipDays < 7`.
2. `npm run build` in `frontend/` passes cleanly.

## Resolution / Notes
- Removed `!localAlert?.dismissed && !sessionData?.coinAlert?.dismissed` from the proactive `< 3000` coins / `< 7` days VIP check in `frontend/src/lib/kuaikanCoinAlert.ts`.
- Verified with `npm run build` (`tsc -b && vite build`, 7.13s).
