# Summary: Always Show Low-Coin / Low-VIP Warning Regardless of Stale Dismissed Flag (2026-12-03)

- **Ticket:** `tickets/0028-always-show-low-coin-vip-warning.md`
- **Modified File:** `frontend/src/lib/kuaikanCoinAlert.ts`

## 1. Problem Encountered
Even after deploying Ticket 0026 & 0027, `KuaikanCoinHeaderBadge` still displayed the calm purple `VIP (3 วัน) • 1,284 KK` badge because a stale `dismissed: true` flag from an earlier dismissed alert in `localStorage` or GAS blocked the proactive `< 3,000` coins / `< 7` days VIP check.

## 2. Solution / How It Was Fixed
- Removed `!localAlert?.dismissed && !sessionData?.coinAlert?.dismissed` from the proactive threshold check in `useKuaikanCoinAlert()` (`frontend/src/lib/kuaikanCoinAlert.ts`), so the top-bar warning always displays until coins >= 3,000 and VIP >= 7 days.

## 3. Data / Evidence Used to Solve It
- Verified `deploy.yml` had already deployed `e755532` (`47059474979`) while the UI still showed the non-alert badge.
- Verified fix with `npm run build` (`tsc -b && vite build`, exit 0 in 7.13s).
