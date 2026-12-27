(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.ThunderCookieLogic = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const TARGET_DOMAIN = "en-thunderscans.com";
  const DEFAULT_GAS_URL =
    "https://script.google.com/macros/s/AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw/exec";
  const DEFAULT_PASSCODE = "10211032";

  function scoreCookiePriority(cookie) {
    const name = String(cookie.name || "");
    if (/^wordpress_logged_in_/i.test(name)) return 0;
    if (/^wordpress_sec_/i.test(name)) return 1;
    if (/^wordpress_/i.test(name)) return 2;
    if (/^PHPSESSID$/i.test(name)) return 3;
    return 10;
  }

  function preferCookieCandidate(existing, candidate) {
    const existingPath = String(existing.path || "");
    const candidatePath = String(candidate.path || "");
    if (/^wordpress_sec_/i.test(String(candidate.name || ""))) {
      if (candidatePath.startsWith("/wp-admin") && !existingPath.startsWith("/wp-admin")) {
        return candidate;
      }
      if (existingPath.startsWith("/wp-admin") && !candidatePath.startsWith("/wp-admin")) {
        return existing;
      }
    }
    if (candidatePath === "/" && existingPath !== "/") {
      return candidate;
    }
    return existing;
  }

  function dedupeAndFormatCookies(rawCookies) {
    const list = Array.isArray(rawCookies) ? rawCookies : [];
    const byName = new Map();

    for (const c of list) {
      if (!c || typeof c.name !== "string" || !c.name.trim()) continue;
      const name = c.name.trim();
      const value = String(c.value ?? "");
      if (!value) continue;
      const normalized = { name, value, path: String(c.path || "/"), httpOnly: Boolean(c.httpOnly) };
      if (!byName.has(name)) {
        byName.set(name, normalized);
      } else {
        byName.set(name, preferCookieCandidate(byName.get(name), normalized));
      }
    }

    const sorted = Array.from(byName.values()).sort((a, b) => {
      const diff = scoreCookiePriority(a) - scoreCookiePriority(b);
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });

    const loggedIn = sorted.find((c) => /^wordpress_logged_in_/i.test(c.name)) || null;
    const sec = sorted.find((c) => /^wordpress_sec_/i.test(c.name)) || null;
    const headerString = sorted.map((c) => `${c.name}=${c.value}`).join("; ");

    return {
      headerString,
      hasLoggedIn: Boolean(loggedIn),
      hasSec: Boolean(sec),
      loggedInName: loggedIn ? loggedIn.name : "",
      secName: sec ? sec.name : "",
      count: sorted.length,
    };
  }

  function buildGasSavePayload(headerString, passcode) {
    return {
      action: "SAVE_THUNDERSCANS_AUTH",
      passcode: passcode || DEFAULT_PASSCODE,
      payload: {
        directCookie: String(headerString || "").trim(),
      },
    };
  }

  return {
    TARGET_DOMAIN,
    DEFAULT_GAS_URL,
    DEFAULT_PASSCODE,
    dedupeAndFormatCookies,
    buildGasSavePayload,
  };
});
