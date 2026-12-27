import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const codeSrc = fs.readFileSync(path.join(repoRoot, "backend", "Code.js"), "utf8");

function loadBackendHelpers(propsMap, fetchImpl) {
  const start = codeSrc.indexOf("const THUNDERSCANS_PROP_KEY = 'THUNDERSCANS_SESSION';");
  const end = codeSrc.indexOf("function clearThunderscansSession()", start);
  assert.ok(start !== -1 && end !== -1, "ThunderScans GAS functions not found");

  const PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (k) => propsMap.get(k) || null,
      setProperty: (k, v) => propsMap.set(k, v),
    }),
  };
  const UrlFetchApp = {
    fetch: fetchImpl || (() => { throw new Error("unexpected fetch"); }),
  };

  return new Function(
    "PropertiesService",
    "UrlFetchApp",
    `${codeSrc.slice(start, end)}
     return {
       parseThunderscansCookieMeta,
       parseThunderscansWalletHtml,
       getThunderscansSession,
       checkThunderscansWalletStatus,
       saveThunderscansSession
     };`
  )(PropertiesService, UrlFetchApp);
}

test("parseThunderscansCookieMeta extracts username, expiry, remaining days, and wp_sec", () => {
  const helpers = loadBackendHelpers(new Map());
  const nowMs = Date.UTC(2026, 11, 27, 16, 0, 0);
  const expSec = Math.floor((nowMs + 10 * 24 * 60 * 60 * 1000) / 1000);
  const cookie = `wordpress_logged_in_abc=apt.myfamily%7C${expSec}%7Ctok%7Csig; wordpress_sec_abc=apt.myfamily%7C${expSec}%7Ctok%7Csec`;

  const meta = helpers.parseThunderscansCookieMeta(cookie, nowMs);
  assert.equal(meta.hasLoggedIn, true);
  assert.equal(meta.hasSec, true);
  assert.equal(meta.username, "apt.myfamily");
  assert.equal(meta.cookieRemainedDays, 10);
  assert.equal(meta.cookieExpiredByTime, false);
});

test("parseThunderscansCookieMeta flags expired timestamp", () => {
  const helpers = loadBackendHelpers(new Map());
  const nowMs = Date.UTC(2026, 11, 27, 16, 0, 0);
  const expSec = Math.floor((nowMs - 3600 * 1000) / 1000);
  const cookie = `wordpress_logged_in_abc=apt.myfamily%7C${expSec}%7Ctok%7Csig`;

  const meta = helpers.parseThunderscansCookieMeta(cookie, nowMs);
  assert.equal(meta.hasLoggedIn, true);
  assert.equal(meta.hasSec, false);
  assert.equal(meta.cookieExpiredByTime, true);
  assert.ok(meta.cookieRemainedDays <= 0);
});

test("parseThunderscansWalletHtml parses coins-num, logged-out guest, and Cloudflare challenge", () => {
  const helpers = loadBackendHelpers(new Map());

  const okRes = helpers.parseThunderscansWalletHtml(
    '<a href="wp-login.php?action=logout">Logout</a><span class="coins-num">1,470</span>',
    { username: "apt.myfamily" }
  );
  assert.equal(okRes.ok, true);
  assert.equal(okRes.cookieValid, true);
  assert.equal(okRes.coinBalance, 1470);

  const guestRes = helpers.parseThunderscansWalletHtml(
    "<html><body>Login to read</body></html>",
    { username: "apt.myfamily" }
  );
  assert.equal(guestRes.ok, true);
  assert.equal(guestRes.cookieValid, false);
  assert.equal(guestRes.coinBalance, null);

  const cfRes = helpers.parseThunderscansWalletHtml(
    "<html><title>Just a moment...</title></html>",
    { username: "apt.myfamily" }
  );
  assert.equal(cfRes.ok, false);
  assert.equal(cfRes.error, "Cloudflare challenge");
});

test("checkThunderscansWalletStatus updates balance on 200 and preserves cache on HTTP 503", () => {
  const futureExp = Math.floor((Date.now() + 14 * 24 * 60 * 60 * 1000) / 1000);
  const props = new Map([
    [
      "THUNDERSCANS_SESSION",
      JSON.stringify({
        cookie: `wordpress_logged_in_abc=apt.myfamily%7C${futureExp}%7Ctok%7Csig; wordpress_sec_abc=sec`,
        isGoogleLoggedIn: true,
        coinBalance: 500,
      }),
    ],
  ]);

  const okHelpers = loadBackendHelpers(props, () => ({
    getResponseCode: () => 200,
    getContentText: () => '<a href="wp-login.php?action=logout">Logout</a><span class="coins-num">1,470</span>',
  }));
  const res1 = okHelpers.checkThunderscansWalletStatus();
  assert.equal(res1.coinBalance, 1470);
  assert.equal(res1.cookieValid, true);
  assert.equal(res1.cookieExpired, false);
  assert.equal(res1.walletSync.ok, true);

  const errHelpers = loadBackendHelpers(props, () => ({
    getResponseCode: () => 503,
    getContentText: () => "Service Unavailable",
  }));
  const res2 = errHelpers.checkThunderscansWalletStatus();
  assert.equal(res2.coinBalance, 1470);
  assert.equal(res2.cookieValid, true);
  assert.equal(res2.walletSync.ok, false);
  assert.equal(res2.walletSync.httpStatus, 503);
});

test("backend doPost routes CHECK_THUNDERSCANS_WALLET and frontend mounts ThunderscansCoinHeaderBadge", () => {
  assert.ok(codeSrc.includes("case 'CHECK_THUNDERSCANS_WALLET':"));
  const appSrc = fs.readFileSync(path.join(repoRoot, "frontend", "src", "App.tsx"), "utf8");
  assert.ok(appSrc.includes("<ThunderscansCoinHeaderBadge"));
});
