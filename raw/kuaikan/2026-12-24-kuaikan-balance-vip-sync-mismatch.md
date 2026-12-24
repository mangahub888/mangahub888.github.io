# Kuaikan Wallet Balance and VIP Status Sync Mismatch Incident (2026-12-24)

> Source: User screenshots (`mangahub888.github.io/queue` and `www.kuaikanmanhua.com/webs/buykkb`) + code audit of `d:\new backend\mangahub888.github.io` commits `37fef71` and `046afb9`
> Collected: 2026-12-24 (local time `2026-12-24T11:36:41+07:00`)
> Published: 2026-12-24

## Screenshot 1: `mangahub888.github.io/queue`

- Build: `24 ธ.ค. 11:33`, `#37fef71`
- Header badge: `เติมเงิน & ต่อ VIP (VIP หมดอายุ · 2,889 KK)`
- Alert banner: `แจ้งเตือน: ตอนติด KuaiKan VIP Early Access` — `ตอนติดสถานะ VIP Early Access (抢先看) ต้องมีสถานะสมาชิก Kuaikan VIP จึงจะสามารถอ่านได้ (ในบัญชีมี 2889 KK币 — เหรียญไม่หมด แต่จำเป็นต้องต่ออายุ VIP)`
- Breakdown line: `Web/Non-iOS: 2889 · โบนัส: 0 · iOS: 117`
- Queue page loading state: `กำลังดึงข้อมูล... โหลดแบบ Dynamic แยกตาราง · รวดเร็ว` (all stage counts displayed `0` while loading)

## Screenshot 2: `www.kuaikanmanhua.com/webs/buykkb`

- Account: `Natdanai`
- Balance: `账户余额: 14889 KK币`
- Top-up pack shown on page: `10000 KK币` for `¥ 100.00` (`+送2000KK币`)
- Exact difference: `14889 - 2889 = 12000 KK币` (matches `10000 + 2000 = 12000` top-up pack)

## Code Trace Findings (`d:\new backend\mangahub888.github.io`)

- Commit `37fef71`: `feat(kuaikan): show wallet balance breakdown in warning banner (Ticket 0065)` (UI breakdown only; did not change backend fetch)
- Commit `046afb9`: `fix(kuaikan): sync coin and VIP status in real time (Ticket 0061)`
- `backend/Code.js:7411-7552` (`checkKuaikanWalletStatus`):
  - `Code.js:7419-7447`: Fetches `GET https://www.kuaikanmanhua.com/v2/kb/recharge_good/pc/h5_list` (`Referer: https://www.kuaikanmanhua.com/webs/buykkb`, `Cookie: session.cookie`). Parses `rData.data.user_account` (`non_ios_balance`, `latest_present_balance`, `ios_balance`). Sets `session.coinBalance = nonIos + present` and `session.walletDetails = { nonIosBalance, presentBalance, iosBalance, totalAvailable: nonIos + present }`. Excludes `ios_balance` from `coinBalance`. If `rechargeRes.getResponseCode() !== 200` or `rData.data.user_account` is missing/erroring, silently keeps previous `session.coinBalance` and `session.walletDetails` with no error returned.
  - `Code.js:7467-7523`: Fetches `GET https://www.kuaikanmanhua.com/v1/vip/pc/me` for `isVip` / `remainedDays` / `expireDate`.
  - `Code.js:7547-7552`: Saves to `PropertiesService.getScriptProperties().setProperty(KUAIKAN_PROP_KEY, ...)`, silently catches all errors (`console.warn`), always returns `getKuaikanAuthStatus()`.
- `frontend/src/lib/kuaikanCoinAlert.ts`:
  - Lines `86-88`: `AUTO_WALLET_SYNC_INTERVAL_MS = 5 * 60 * 1000` (5-min client-side throttle in `lastAutoWalletSyncAt`).
  - Lines `154-166`: Polls every `90s` (`staleTime: 60s`), calls `CHECK_KUAIKAN_WALLET` only once every 5 min (otherwise `GET_KUAIKAN_SESSION`).
  - Lines `276-298`: Manual `checkWallet()` (`ตรวจยอดใหม่`) calls `CHECK_KUAIKAN_WALLET`, updates `lastAutoWalletSyncAt = Date.now()`, writes response into React Query cache.
  - Lines `218-246`: Client computes `effectiveAlert` whenever `coinBalance < 3000` or `vipDays < 7`.
- `frontend/src/components/ui/KuaikanCoinWarningBanner.tsx:83-85, 240, 386-400` and `frontend/src/components/ui/KuaikanCoinHeaderBadge.tsx:35, 88`.

## Root-Cause Candidates

1. `h5_list` endpoint vs actual `buykkb` balance field (`10000 + 2000` top-up may sit in a different field or endpoint, or GAS didn't re-sync yet).
2. Silent fallback / stale `PropertiesService` cache (`Code.js:7429-7447` & `7547-7552`) returning `2889` / `117` with no error even on failed HTTP/JSON.
3. Cookie/account mismatch between GAS `session.cookie` and browser account `Natdanai`.
4. Separate issue: `VIP หมดอายุ` (having KK coins alone does not unlock `VIP Early Access / 抢先看`; VIP membership must be renewed).
