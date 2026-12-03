# Summary: Top Header Badge Warning for Low KuaiKan Coins & Expiring VIP (2026-12-03)

- **Ticket:** `tickets/0027-kuaikan-header-badge-warning-label.md`
- **Modified Files:** `frontend/src/lib/kuaikanCoinAlert.ts`, `frontend/src/components/ui/KuaikanCoinHeaderBadge.tsx`

## 1. Problem Encountered
In the top header bar, `KuaikanCoinHeaderBadge` showed generic `"👑 KuaiKan VIP Required"` / `"⚠️ เหรียญ KuaiKan หมด"` labels when an alert was active, instead of explicitly telling the user to top up coins and/or renew VIP with real-time remaining VIP days and coin count.

## 2. Solution / How It Was Fixed
- Exported `computeVipRemainingDays` from `frontend/src/lib/kuaikanCoinAlert.ts`.
- Updated `KuaikanCoinHeaderBadge.tsx` to display clear pulsing warning badges directly in the top header:
  - Both `< 3,000` coins and `< 7` days VIP: `⚠️ เติมเงิน & ต่อ VIP (VIP หมดอายุ / VIP X วัน • X,XXX KK)`
  - Only `< 3,000` coins: `⚠️ เติมเหรียญ KuaiKan (X,XXX KK)`
  - Only `< 7` days VIP: `👑 ต่ออายุ VIP (VIP หมดอายุ / VIP X วัน • X,XXX KK)`

## 3. Data / Evidence Used to Solve It
- Verified with `npm run build` (`tsc -b && vite build`, exit 0 in 7.60s).
