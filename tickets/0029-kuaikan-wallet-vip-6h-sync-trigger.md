# 0029: Sync KuaiKan Coin Balance & VIP Status Every 6 Hours via GAS Trigger

- **Status:** done
- **Blocked by:** none

## Goal
Automatically refresh KuaiKan coin balance and VIP expiration status every 6 hours via a Google Apps Script time-based trigger calling `checkKuaikanWalletStatus()`, so dashboard warnings stay accurate without manual clicks.

## Scope & Objective
- Add `createKuaikanWallet6HourTrigger()` and `deleteKuaikanWallet6HourTrigger()` in `backend/Code.js` (mirroring `createReadRealm6HourTrigger()`).
- Wire `SETUP_KUAIKAN_WALLET_6H_TRIGGER` and `DELETE_KUAIKAN_WALLET_6H_TRIGGER` actions in `doPost` (`backend/Code.js`).
- Deploy via `clasp push --force` and call `SETUP_KUAIKAN_WALLET_6H_TRIGGER` + `CHECK_KUAIKAN_WALLET` on GAS to activate immediately.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Add 6-hour KuaiKan wallet/VIP sync trigger helpers and `doPost` actions in `backend/Code.js`, verify, deploy, and activate on GAS.
  - Verify -> `/scrutinize` -> ship -> commit

## Acceptance Criteria
1. `node --check backend/Code.js` passes with exit 0.
2. `clasp push --force` succeeds.
3. Calling `SETUP_KUAIKAN_WALLET_6H_TRIGGER` on GAS creates a 6-hour time-based trigger for `checkKuaikanWalletStatus`.
4. Calling `CHECK_KUAIKAN_WALLET` refreshes live coin balance and VIP status.

## Resolution / Notes
- Added `createKuaikanWallet6HourTrigger()`, `deleteKuaikanWallet6HourTrigger()`, and `SETUP_KUAIKAN_WALLET_6H_TRIGGER` / `DELETE_KUAIKAN_WALLET_6H_TRIGGER` in `backend/Code.js`.
- Verified with `node --check backend/Code.js`, pushed via `git push` and `clasp push --force`.
