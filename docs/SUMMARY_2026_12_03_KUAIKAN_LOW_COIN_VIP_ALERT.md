# Summary: KuaiKan Low Coin (< 3,000) & VIP Expiring (< 7 Days) Warning Banner (2026-12-03)

- **Ticket:** `tickets/0026-kuaikan-low-coin-and-vip-warning-banner.md`
- **Modified File:** `frontend/src/lib/kuaikanCoinAlert.ts`

## 1. Problem Encountered
The KuaiKan warning banner only appeared after a purchase failed (`insufficientCoins` or backend `coinAlert`). When KuaiKan VIP expired (`02/12/2026`) or coins ran low (`1,284 KK币`), operators received no proactive warning in the dashboard.

## 2. Solution / How It Was Fixed
- Added `KUAIKAN_LOW_COIN_THRESHOLD = 3000` and `KUAIKAN_LOW_VIP_DAYS_THRESHOLD = 7` in `frontend/src/lib/kuaikanCoinAlert.ts`.
- Added `computeVipRemainingDays(vipInfo, isVip)` calculating real-time remaining days from `vipInfo.raw.vip_expired_at` or `expireDate` (`DD/MM/YYYY`), falling back to `vipInfo.remainedDays`.
- Updated `useKuaikanCoinAlert()` (`effectiveAlert`) to automatically trigger `KuaikanCoinWarningBanner` and `KuaikanCoinHeaderBadge` whenever `coinBalance < 3000` or `vipRemainingDays < 7` (unless dismissed).

## 3. Data / Evidence Used to Solve It
- Inspected `GET_KUAIKAN_AUTH_STATUS` payload (`coinBalance: 1284`, `vipInfo.expireDate: '02/12/2026'`, `vipInfo.raw.vip_expired_at: 1796108941985`).
- Verified with `npm run build` (`tsc -b && vite build`, exit 0 in 8.51s).
