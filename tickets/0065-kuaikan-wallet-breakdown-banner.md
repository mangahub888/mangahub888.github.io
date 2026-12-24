# 0065 - Display KuaiKan Wallet Balance Breakdown in Warning Banner

- **Status:** done
- **Owner:** `@worker-wallet`
- **Created:** 2026-12-24
- **Goal:** Show separated KuaiKan coin wallet balances (`Web/Non-iOS`, `โบนัส`, and `iOS` when `> 0`) in the KuaiKan coin/VIP warning banner so users can immediately tell which wallet holds their coins.
- **Scope & Objective:** Confirm `walletDetails` is returned from `getKuaikanAuthStatus()` in `backend/Code.js`, type and expose `walletDetails` in `frontend/src/lib/kuaikanCoinAlert.ts`, and render the wallet breakdown cleanly across all 3 banner variants in `frontend/src/components/ui/KuaikanCoinWarningBanner.tsx`.
- **Blocked by:** None
- **Files Owned:**
  - `backend/Code.js` (no edit needed; line 7358 already returns `walletDetails: session.walletDetails || null`)
  - `frontend/src/lib/kuaikanCoinAlert.ts`
  - `frontend/src/components/ui/KuaikanCoinWarningBanner.tsx`

## Task Slices & Micro-Commit Checklist
- [x] Confirm `walletDetails` (`nonIosBalance`, `presentBalance`, `iosBalance`, `totalAvailable`) is returned in `getKuaikanAuthStatus()` in `backend/Code.js:7358`
- [x] Type & expose `walletDetails` from `useKuaikanCoinAlert()` in `frontend/src/lib/kuaikanCoinAlert.ts`
- [x] Render compact wallet breakdown (`Web/Non-iOS`, `โบนัส`, and `iOS` when `> 0`) with strict finite-number validation in `inCard`, `compact`, and full variants of `frontend/src/components/ui/KuaikanCoinWarningBanner.tsx`
- [x] Verify with `npm run build` (`tsc -b && vite build`), `tsc --noEmit -p tsconfig.app.json`, `@advisor-0065` (`verdict: ship`), and `@interrogator-0065` SSR probe

## Acceptance Criteria
- `getKuaikanAuthStatus()` includes `walletDetails` when present on `session`.
- `useKuaikanCoinAlert()` exposes typed `walletDetails` (`null` when unavailable).
- `KuaikanCoinWarningBanner.tsx` renders separated wallet amounts (`Web/Non-iOS`, `โบนัส`, and `iOS` when `> 0`) safely across `inCard`, `compact`, and full variants, omitting malformed/non-finite objects.
- `npm run build` and `tsc --noEmit -p tsconfig.app.json` exit with code 0.

## Resolution / Notes
Landed in `d:\new backend\mangahub888.github.io`:
- `frontend/src/lib/kuaikanCoinAlert.ts:27-32, 46, 331`: added `KuaikanWalletDetails` interface, typed `KuaikanSessionAuthResponse.walletDetails`, returned `walletDetails: sessionData?.walletDetails ?? null`.
- `frontend/src/components/ui/KuaikanCoinWarningBanner.tsx`: strict object + `parseFinite` validation (`:63-86`) and rendering across `inCard` (`:156-160`), `compact` (`:232-249`), and full (`:361-365`) variants; fixed TS2352 by reading typed properties directly (`:79-81`).
- Final check: `npm run build` (`✓ built in 7.19s`) + `tsc --noEmit -p tsconfig.app.json` exited `0`.
