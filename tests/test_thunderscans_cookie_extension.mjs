import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const extDir = path.join(repoRoot, "tools", "thunderscans-cookie-extension");
const require = createRequire(import.meta.url);
const logic = require(path.join(extDir, "cookie_logic.js"));

test("manifest.json declares MV3 cookies permission and required host_permissions", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(extDir, "manifest.json"), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.permissions.includes("cookies"));
  assert.ok(manifest.host_permissions.includes("https://en-thunderscans.com/*"));
  assert.ok(manifest.host_permissions.includes("https://script.google.com/*"));
  assert.ok(manifest.host_permissions.includes("https://script.googleusercontent.com/*"));
  assert.equal(manifest.action.default_popup, "popup.html");
});

test("dedupeAndFormatCookies prioritizes wordpress_logged_in and wp-admin wordpress_sec", () => {
  const result = logic.dedupeAndFormatCookies([
    { name: "_ga", value: "GA1.1.123", path: "/", httpOnly: false },
    { name: "PHPSESSID", value: "sess123", path: "/", httpOnly: false },
    { name: "wordpress_sec_abc", value: "sec_plugins", path: "/wp-content/plugins", httpOnly: true },
    { name: "wordpress_sec_abc", value: "sec_admin", path: "/wp-admin", httpOnly: true },
    { name: "wordpress_logged_in_abc", value: "user%7C123%7Ctok", path: "/", httpOnly: true },
  ]);

  assert.equal(result.hasLoggedIn, true);
  assert.equal(result.hasSec, true);
  assert.equal(result.loggedInName, "wordpress_logged_in_abc");
  assert.equal(result.secName, "wordpress_sec_abc");
  assert.equal(result.count, 4);
  assert.ok(result.headerString.startsWith("wordpress_logged_in_abc=user%7C123%7Ctok; wordpress_sec_abc=sec_admin; "));
  assert.ok(!result.headerString.includes("sec_plugins"));
});

test("dedupeAndFormatCookies flags missing wordpress_logged_in when only PHPSESSID exists", () => {
  const result = logic.dedupeAndFormatCookies([
    { name: "PHPSESSID", value: "sess123", path: "/", httpOnly: false },
    { name: "_ga", value: "GA1.1.123", path: "/", httpOnly: false },
  ]);

  assert.equal(result.hasLoggedIn, false);
  assert.equal(result.hasSec, false);
  assert.equal(result.count, 2);
});

test("buildGasSavePayload produces SAVE_THUNDERSCANS_AUTH envelope", () => {
  const payload = logic.buildGasSavePayload("wordpress_logged_in_x=1; wordpress_sec_x=2", "9999");
  assert.deepEqual(payload, {
    action: "SAVE_THUNDERSCANS_AUTH",
    passcode: "9999",
    payload: {
      directCookie: "wordpress_logged_in_x=1; wordpress_sec_x=2",
    },
  });
});

test("ThunderScansModal bookmarklet guards against overwriting GAS cookie without wordpress_logged_in", () => {
  const modalSrc = fs.readFileSync(
    path.join(repoRoot, "frontend", "src", "components", "modals", "ThunderScansModal.tsx"),
    "utf8"
  );
  assert.ok(modalSrc.includes("hasWp=/wordpress_logged_in/i.test(c)"));
});

test("backend saveThunderscansSession preserves existing wordpress_logged_in cookie on empty or non-WP update", () => {
  const codeSrc = fs.readFileSync(path.join(repoRoot, "backend", "Code.js"), "utf8");
  const start = codeSrc.indexOf("function saveThunderscansSession(cookie)");
  const end = codeSrc.indexOf("function clearThunderscansSession()", start);
  assert.ok(start !== -1 && end !== -1, "saveThunderscansSession not found");

  const props = new Map([
    [
      "THUNDERSCANS_SESSION_COOKIE",
      JSON.stringify({
        cookie: "wordpress_logged_in_abc=real; wordpress_sec_abc=sec",
        isGoogleLoggedIn: true,
        lastChapterUrl: "https://en-thunderscans.com/ch-1/",
      }),
    ],
  ]);

  const PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (k) => props.get(k) || null,
      setProperty: (k, v) => props.set(k, v),
    }),
  };

  const fn = new Function(
    "PropertiesService",
    "THUNDERSCANS_PROP_KEY",
    `${codeSrc.slice(start, end)}\nreturn saveThunderscansSession;`
  )(PropertiesService, "THUNDERSCANS_SESSION_COOKIE");

  const resEmpty = fn({ chapterUrl: "https://en-thunderscans.com/ch-2/", images: ["https://img/1.jpg"] });
  assert.equal(resEmpty.success, true);
  assert.equal(resEmpty.isGoogleLoggedIn, true);
  const storedAfterEmpty = JSON.parse(props.get("THUNDERSCANS_SESSION_COOKIE"));
  assert.equal(storedAfterEmpty.cookie, "wordpress_logged_in_abc=real; wordpress_sec_abc=sec");

  const resNonWp = fn({ directCookie: "PHPSESSID=onlyphp; _ga=123", images: ["https://img/2.jpg"] });
  assert.equal(resNonWp.success, true);
  assert.equal(resNonWp.isGoogleLoggedIn, true);
  const storedAfterNonWp = JSON.parse(props.get("THUNDERSCANS_SESSION_COOKIE"));
  assert.equal(storedAfterNonWp.cookie, "wordpress_logged_in_abc=real; wordpress_sec_abc=sec");

  const resNewWp = fn({ directCookie: "wordpress_logged_in_abc=fresh; wordpress_sec_abc=freshsec" });
  assert.equal(resNewWp.success, true);
  const storedAfterNewWp = JSON.parse(props.get("THUNDERSCANS_SESSION_COOKIE"));
  assert.equal(storedAfterNewWp.cookie, "wordpress_logged_in_abc=fresh; wordpress_sec_abc=freshsec");
});

test("popup.js requires parsed JSON success and reflects hasSec status", () => {
  const popupSrc = fs.readFileSync(path.join(extDir, "popup.js"), "utf8");
  assert.ok(popupSrc.includes("!res.ok || !parsed || parsed.error"));
  assert.ok(popupSrc.includes("latestResult.hasSec"));
});
