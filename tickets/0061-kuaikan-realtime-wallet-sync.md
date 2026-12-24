# Ticket 0061: Fix KuaiKan Real-Time Coin & VIP Status Sync

- **Status:** done
- **Owner:** @coordinator
- **Created:** 2026-12-24
- **Blocked by:** none

**Goal:** Ensure KuaiKan coin balance, VIP status, and low-coin/VIP alerts update in real time after top-up or VIP renewal without staying stuck on stale 6-hour GAS cache, stale `vipRequired`, or stale `localStorage` `localAlert`.

**Scope & Objective:**
- `backend/Code.js`:
  - In `checkKuaikanWalletStatus()`, update `session.updatedAt` on sync and clear stale `session.vipRequired` (and `session.coinAlert.vipRequired`) when `session.isVip` is `true`.
- `frontend/src/lib/kuaikanCoinAlert.ts`:
  - Add `isSessionWalletHealthy()` helper and clear stale `localAlert` from `localStorage` when backend reports healthy balance (>= 3000), healthy VIP (>= 7 days), and no active backend alert.
  - Ensure `effectiveAlert` does not let stale `localAlert` shadow a healthy backend state.
  - Auto-sync via `CHECK_KUAIKAN_WALLET` with a module-level 5-minute cooldown (`AUTO_WALLET_SYNC_INTERVAL_MS`) inside the React Query `queryFn` (falling back to `GET_KUAIKAN_SESSION`), and update query cache directly in `checkWallet()`.
  - Only call `dismissAlert()` in `checkWallet()` when the wallet is actually healthy (not merely `> 0`).

## Task Slices & Micro-Commit Checklist
- [x] `slice-backend`: Update `checkKuaikanWalletStatus()` in `backend/Code.js`.
- [x] `slice-frontend`: Update `useKuaikanCoinAlert()` in `frontend/src/lib/kuaikanCoinAlert.ts`.
- [x] `verify`: `node --check backend/Code.js`, `npm run build`, and `npm test` in `frontend/`.
- [x] `scrutinize`: Independent `@advisor` review returned `verdict: ship`.

## Acceptance Criteria
1. [x] `checkKuaikanWalletStatus()` updates `session.updatedAt` and clears `vipRequired` when `session.isVip` is `true`.
2. [x] `useKuaikanCoinAlert()` clears stale `localAlert` and stops showing warning when backend reports coins >= 3000 and VIP >= 7 days.
3. [x] Dashboard auto-syncs via `CHECK_KUAIKAN_WALLET` at most once per 5 minutes (instead of waiting up to 6 hours) and falls back cleanly to `GET_KUAIKAN_SESSION`.
4. [x] `checkWallet()` updates query cache directly and only calls `dismissAlert()` when wallet is healthy.

## Resolution / Notes
- Implemented via native `swarm` (`@worker-backend`, `@worker-frontend`, `workspace: "share"`), landed into main working tree (`2 files changed, 50 insertions(+), 8 deletions(-)`).
- Verified with `node --check backend/Code.js` (exit 0), `npm run build` (exit 0), `npm test` (9/9 scripts exit 0), and `@advisor` VM check + `scrutinize` (`verdict: ship`).
- Non-blocking note: no dedicated unit test exists yet for `kuaikanCoinAlert.ts` or `checkKuaikanWalletStatus()`. Untracked `translated_output/` is unrelated.
