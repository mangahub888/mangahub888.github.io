# 0027: Show Clear Top-Up & Renew-VIP Warning Label in Top Header Badge

- **Status:** done
- **Blocked by:** none

## Goal
Display an unmistakable top-bar warning label in `KuaikanCoinHeaderBadge` whenever KuaiKan coins < 3,000 or VIP remaining days < 7 (e.g. `⚠️ เติมเงิน & ต่อ VIP (VIP หมดอายุ • 1,284 KK)`), instead of generic "KuaiKan VIP Required" or calm purple styling.

## Scope & Objective
- Export `computeVipRemainingDays` from `frontend/src/lib/kuaikanCoinAlert.ts`.
- Update `frontend/src/components/ui/KuaikanCoinHeaderBadge.tsx` to render explicit Thai top-up / renew-VIP warning text with real-time remaining VIP days and coin balance in the top header bar.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Export `computeVipRemainingDays` and update `KuaikanCoinHeaderBadge.tsx` alert label and tooltip.
  - Verify -> `/scrutinize` -> ship -> commit

## Acceptance Criteria
1. When coins < 3,000 and VIP < 7 days (or expired), top header badge pulses red/amber with `⚠️ เติมเงิน & ต่อ VIP` plus real-time VIP status and coin count.
2. When only coins < 3,000, top header badge shows `⚠️ เติมเหรียญ KuaiKan`.
3. When only VIP < 7 days, top header badge shows `👑 ต่ออายุ VIP` with remaining days / expired status.
4. `npm run build` (`tsc -b && vite build`) in `frontend/` passes cleanly.

## Resolution / Notes
- Exported `computeVipRemainingDays` in `frontend/src/lib/kuaikanCoinAlert.ts`.
- Updated `frontend/src/components/ui/KuaikanCoinHeaderBadge.tsx` to show explicit top-bar pulsing warning labels (`⚠️ เติมเงิน & ต่อ VIP`, `⚠️ เติมเหรียญ KuaiKan`, `👑 ต่ออายุ VIP`) with real-time VIP status and coin balance.
- Verified with `npm run build` (`tsc -b && vite build`, 7.60s).
