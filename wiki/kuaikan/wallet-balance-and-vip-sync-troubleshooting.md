# Kuaikan Wallet Balance and VIP Sync Troubleshooting

> Sources: User screenshots (`mangahub888.github.io/queue` and `www.kuaikanmanhua.com/webs/buykkb`), 2026-12-24; Code audit of `d:\new backend\mangahub888.github.io` commits `37fef71` and `046afb9`, 2026-12-24
> Updated: 2026-12-27

## Overview

On `2026-12-24` (local time `2026-12-24T11:36:41+07:00`), the MangaHub queue dashboard (`mangahub888.github.io/queue`, build `24 ธ.ค. 11:33`, `#37fef71`) displayed `2,889 KK` and `VIP หมดอายุ`, while the Kuaikan recharge page (`www.kuaikanmanhua.com/webs/buykkb`, account `Natdanai`) showed `账户余额: 14889 KK币`. The exact gap of `12000 KK币` (`14889 - 2889 = 12000`) matches the `10000 KK币` top-up pack with `+送2000KK币` (`10000 + 2000 = 12000`) priced at `¥ 100.00`. Code auditing revealed that the discrepancy can arise from backend endpoint/field selection, fallback to the stale `PropertiesService` cache after a failed sync (now flagged via `walletSync`), client-side sync throttling, or cookie/account mismatch — and separately, expired VIP membership is independent of KK coin balance.

## Observed Discrepancy

| Surface | Observed Values |
|---------|-----------------|
| `mangahub888.github.io/queue` (Build `24 ธ.ค. 11:33`, `#37fef71`) | Header badge: `เติมเงิน & ต่อ VIP (VIP หมดอายุ · 2,889 KK)`. Alert banner: `แจ้งเตือน: ตอนติด KuaiKan VIP Early Access` — `ตอนติดสถานะ VIP Early Access (抢先看) ต้องมีสถานะสมาชิก Kuaikan VIP จึงจะสามารถอ่านได้ (ในบัญชีมี 2889 KK币 — เหรียญไม่หมด แต่จำเป็นต้องต่ออายุ VIP)`. Breakdown: `Web/Non-iOS: 2889 · โบนัส: 0 · iOS: 117`. |
| `www.kuaikanmanhua.com/webs/buykkb` (account `Natdanai`) | Balance: `账户余额: 14889 KK币`. Top-up pack shown: `10000 KK币` for `¥ 100.00` (`+送2000KK币`). |
| Queue loading state | `กำลังดึงข้อมูล... โหลดแบบ Dynamic แยกตาราง · รวดเร็ว` (all stage counts displayed `0` while loading). |
| Delta | `14889 - 2889 = 12000 KK币` (`10000 + 2000 = 12000`). |

## Relevant Commits and Architecture

- Commit `37fef71`: `feat(kuaikan): show wallet balance breakdown in warning banner (Ticket 0065)` — added UI breakdown display only; did not change the backend wallet fetch logic.
- Commit `046afb9`: `fix(kuaikan): sync coin and VIP status in real time (Ticket 0061)`.

Line numbers are intentionally omitted because they drift; locate code by function or constant name (verified 2026-12-27).

### Backend (`backend/Code.js`, `checkKuaikanWalletStatus`)

`checkKuaikanWalletStatus` performs three upstream fetches and persists session state:

1. **Balance fetch**: Calls `GET https://www.kuaikanmanhua.com/v2/kb/recharge_good/pc/h5_list` with `Referer: https://www.kuaikanmanhua.com/webs/buykkb` and `Cookie: session.cookie`.
   - Parses `rData.data.user_account` fields: `non_ios_balance`, `latest_present_balance` (falls back to `present_balance`), and `ios_balance`.
   - Computes `session.coinBalance = nonIos + present` and stores `session.walletDetails = { nonIosBalance, presentBalance, iosBalance, totalAvailable: nonIos + present }`.
   - Excludes `ios_balance` from `coinBalance`.
   - On a non-200 status, invalid JSON, or missing `data.user_account`, it keeps the previous `session.coinBalance` and `session.walletDetails` but records the failure in `session.walletSync` (`ok: false`, `httpStatus`, `apiCode`, `error`, `accountKeys`, `checkedAt`, `source: 'h5_list'`).
2. **User info fetch**: Calls `GET https://www.kuaikanmanhua.com/v2/pweb/user_info/get` to refresh `session.user` (nickname/avatar) — useful to confirm which account the cookie belongs to.
3. **VIP status fetch**: Calls `GET https://www.kuaikanmanhua.com/v1/vip/pc/me` for `isVip`, `remainedDays`, and `expireDate`.
4. **Persistence**: Writes session state (including `walletSync`) to `PropertiesService.getScriptProperties().setProperty(KUAIKAN_PROP_KEY, ...)`. A thrown fetch error is caught with `console.warn`, stored in `walletSync.error`, and a failed persist is only logged. The function always returns `getKuaikanAuthStatus()`.

The function is also bound to a time-driven trigger (see `ScriptApp.newTrigger('checkKuaikanWalletStatus')`).

### Frontend (`frontend/src/lib/kuaikanCoinAlert.ts`)

- **Auto-sync throttle**: `AUTO_WALLET_SYNC_INTERVAL_MS = 5 * 60 * 1000` (5-min client-side throttle tracked in `lastAutoWalletSyncAt`).
- **Polling behavior**: `refetchInterval` is `90s` and `staleTime` is `60s`; it calls `CHECK_KUAIKAN_WALLET` only once per 5 min and `GET_KUAIKAN_SESSION` otherwise.
- **Manual refresh**: `checkWallet()` (`ตรวจยอดใหม่`) calls `CHECK_KUAIKAN_WALLET`, updates `lastAutoWalletSyncAt = Date.now()`, writes the response into React Query cache, and shows an error toast when `res.walletSync.ok === false` (cached balance still displayed).
- **Alert trigger**: Warns whenever `coinBalance < 3000` or VIP remaining days `< 7`.
- **UI consumers**: `frontend/src/components/ui/KuaikanCoinWarningBanner.tsx` (shows `ซิงค์ยอดล่าสุดไม่สำเร็จ: <error> — กำลังแสดงยอดแคชเดิม` when `walletSync.ok === false`) and `frontend/src/components/ui/KuaikanCoinHeaderBadge.tsx`.

## Root-Cause Candidates

1. **Endpoint/field mismatch**: The `h5_list` endpoint (`v2/kb/recharge_good/pc/h5_list`) may not reflect the same balance field as `buykkb` (`10000 + 2000` top-up could sit in a different field or endpoint, or GAS had not re-synced yet).
2. **Stale `PropertiesService` cache**: When the balance fetch fails, previous values (`2889` / `117`) are kept. Current code surfaces this through `session.walletSync` (`ok: false` + `error`) in the banner and the manual-refresh toast. At the time of the 2026-12-24 observation the UI showed no such error, so confirm the deployed GAS version includes the `walletSync` logic before assuming a silent failure.
3. **Cookie/account mismatch**: GAS `session.cookie` may belong to a different account than the browser session showing `Natdanai`.
4. **Separate VIP expiration issue**: `VIP หมดอายุ` is distinct from coin balance; having KK coins alone does not unlock `VIP Early Access / 抢先看` — VIP membership itself must be renewed.

## Diagnostic Checklist

- Click `ตรวจยอดใหม่` (`checkWallet()`) to bypass the 5-min `AUTO_WALLET_SYNC_INTERVAL_MS` throttle and force `CHECK_KUAIKAN_WALLET`.
- Verify `session.cookie` in GAS belongs to the `Natdanai` account.
- Inspect the raw HTTP status and JSON body from `GET https://www.kuaikanmanhua.com/v2/kb/recharge_good/pc/h5_list` and compare `user_account` fields against `buykkb` (`14889 KK币`).
- Read `session.walletSync` (`ok`, `httpStatus`, `apiCode`, `error`, `checkedAt`) from the `GET_KUAIKAN_SESSION` / `CHECK_KUAIKAN_WALLET` response to see why the last sync failed.
- Check Apps Script execution logs for `console.warn` entries (`checkKuaikanWalletStatus fetch error` / `persist error`).
- Renew Kuaikan VIP separately if chapters are blocked by `VIP Early Access (抢先看)`.
