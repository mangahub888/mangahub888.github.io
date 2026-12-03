# 0026: Warn to Top Up Coins (< 3,000) and Renew VIP (< 7 Days) in KuaiKan Banner

- **Status:** done
- **Blocked by:** none

## Goal
Automatically show the KuaiKan warning banner/badge whenever the connected KuaiKan account has fewer than 3,000 coins or fewer than 7 days of VIP remaining (including expired VIP), so operators top up and renew before auto-purchasing fails.

## Scope & Objective
- Add `KUAIKAN_LOW_COIN_THRESHOLD = 3000` and `KUAIKAN_LOW_VIP_DAYS_THRESHOLD = 7` in `frontend/src/lib/kuaikanCoinAlert.ts`.
- Add `computeVipRemainingDays(vipInfo, isVip)` that calculates remaining days from `vipInfo.raw.vip_expired_at` (or `expireDate` `DD/MM/YYYY`) against current time, falling back to `vipInfo.remainedDays`.
- In `useKuaikanCoinAlert()` (`effectiveAlert`), return an active warning alert when `sessionData?.loggedIn` and (`coinBalance < 3000` or `vipRemainingDays < 7`), unless already dismissed in the current session.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Add low-coin (< 3,000) and low-VIP (< 7 days) threshold alert logic in `frontend/src/lib/kuaikanCoinAlert.ts`.
  - Verify -> `/scrutinize` -> ship -> commit

## Acceptance Criteria
1. When `coinBalance < 3000`, `KuaikanCoinWarningBanner` and `KuaikanCoinHeaderBadge` display a Thai warning to top up coins.
2. When VIP remaining days `< 7` (or expired `<= 0`), the banner displays a Thai warning to renew VIP.
3. When both conditions hold, the message mentions both low coins and expiring/expired VIP.
4. `npm run build` (`tsc -b && vite build`) in `frontend/` passes cleanly.

## Resolution / Notes
- Added `KUAIKAN_LOW_COIN_THRESHOLD = 3000`, `KUAIKAN_LOW_VIP_DAYS_THRESHOLD = 7`, and `computeVipRemainingDays` in `frontend/src/lib/kuaikanCoinAlert.ts`.
- Wired proactive warning into `useKuaikanCoinAlert()` (`effectiveAlert`) so `KuaikanCoinWarningBanner` and `KuaikanCoinHeaderBadge` automatically alert operators to top up coins / renew VIP.
- Verified with `npm run build` (`tsc -b && vite build`, 8.51s).
