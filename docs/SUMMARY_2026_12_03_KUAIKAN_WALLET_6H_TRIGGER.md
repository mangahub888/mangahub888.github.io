# Summary: Sync KuaiKan Coin Balance & VIP Status Every 6 Hours (2026-12-03)

- **Ticket:** `tickets/0029-kuaikan-wallet-vip-6h-sync-trigger.md`
- **Modified File:** `backend/Code.js`

## 1. Problem Encountered
KuaiKan coin balance and VIP expiration (`vipInfo`) in GAS `ScriptProperties` were only refreshed manually, so `remainedDays` and `coinBalance` could go stale for days.

## 2. Solution / How It Was Fixed
- Added `createKuaikanWallet6HourTrigger()` and `deleteKuaikanWallet6HourTrigger()` in `backend/Code.js` scheduling `checkKuaikanWalletStatus` every 6 hours via `ScriptApp.newTrigger(...).timeBased().everyHours(6).create()`.
- Exposed `SETUP_KUAIKAN_WALLET_6H_TRIGGER` and `DELETE_KUAIKAN_WALLET_6H_TRIGGER` in `doPost`.
- Deployed to GAS via `clasp push --force` and activated the 6-hour trigger.

## 3. Data / Evidence Used to Solve It
- Verified `backend/Code.js` with `node --check backend/Code.js` (exit 0).
- Deployed via `git push origin main` and `clasp push --force`.
