import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const codeSrc = fs.readFileSync(path.join(repoRoot, "backend", "Code.js"), "utf8");

function extractBetween(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  assert.notEqual(start, -1, `Start marker not found: ${startMarker}`);
  const end = src.indexOf(endMarker, start);
  assert.notEqual(end, -1, `End marker not found: ${endMarker}`);
  return src.slice(start, end);
}

function loadAsuraHelpers({ fetchImpl, fetchAllImpl } = {}) {
  const extractComicIdSrc = extractBetween(
    codeSrc,
    "function extractComicIdFromUrl(url) {",
    "function normalizeMangaTitle(title) {"
  );
  const asuraSrc = extractBetween(
    codeSrc,
    "// ASURASCANS.COM CONNECTOR (Astro SSR)",
    "// COMIX.TO CONNECTOR"
  );

  const sandbox = {
    UrlFetchApp: {
      fetch: fetchImpl || (() => { throw new Error("unexpected UrlFetchApp.fetch"); }),
      fetchAll: fetchAllImpl || (() => { throw new Error("unexpected UrlFetchApp.fetchAll"); }),
    },
    Utilities: {
      base64Encode: (bytes) => Buffer.from(bytes).toString("base64"),
    },
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(`${extractComicIdSrc}\n${asuraSrc}`, sandbox);
  return sandbox;
}

function toPlain(val) {
  return JSON.parse(JSON.stringify(val));
}

function escapeAttr(json) {
  return JSON.stringify(json)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

test("decodeAstroPropsValue_ decodes nested [0, v], [0] -> null, [1, arr], and plain objects", () => {
  const h = loadAsuraHelpers();
  const encoded = {
    title: [0, "Blade of the Discarded"],
    emptyVal: [0],
    count: [0, 42],
    flag: [0, true],
    nested: [0, { slug: [0, "blade-c987e2a8"], tags: [1, [[0, "Action"], [0, "Fantasy"]]] }],
    pages: [
      1,
      [
        [0, { url: [0, "https://cdn.asurascans.com/p1.webp"], index: [0, 0] }],
        [0, { url: [0, "https://cdn.asurascans.com/p2.webp"], index: [0, 1] }],
      ],
    ],
  };

  assert.deepEqual(toPlain(h.decodeAstroPropsValue_(encoded)), {
    title: "Blade of the Discarded",
    emptyVal: null,
    count: 42,
    flag: true,
    nested: { slug: "blade-c987e2a8", tags: ["Action", "Fantasy"] },
    pages: [
      { url: "https://cdn.asurascans.com/p1.webp", index: 0 },
      { url: "https://cdn.asurascans.com/p2.webp", index: 1 },
    ],
  });
});

test("extractAstroIslandProps_ handles HTML entities and reversed attribute order", () => {
  const h = loadAsuraHelpers();
  const rawProps = {
    seriesName: [0, "Hero's Blade & Shield <Special>"],
    isLocked: [0, false],
    unlockTime: [0],
  };
  const html = `
    <html><body>
      <astro-island props="${escapeAttr(rawProps)}" uid="abc" component-url="/_astro/ChapterReader.hash123.js"></astro-island>
    </body></html>
  `;

  const decoded = h.extractAstroIslandProps_(html, "ChapterReader");
  assert.deepEqual(toPlain(decoded), {
    seriesName: "Hero's Blade & Shield <Special>",
    isLocked: false,
    unlockTime: null,
  });
  assert.equal(h.extractAstroIslandProps_(html, "NonExistentComponent"), null);
});

test("parseAsuraScansSeriesHtml_ distinguishes free vs premium chapters and uses DescriptionModal fallback", () => {
  const h = loadAsuraHelpers();
  const listProps = {
    publicUrl: [0, "/comics/blade-of-the-discarded-c987e2a8"],
    seriesSlug: [0, "blade-of-the-discarded"],
    chapters: [
      1,
      [
        [0, { number: [0, 10], title: [0, "Chapter 10"], isPremium: [0, false], pageCount: [0, 48], timeAgo: [0, "2 days ago"] }],
        [0, { number: [0, 12], title: [0, "Chapter 12"], isPremium: [0, true], pageCount: [0, 52], timeAgo: [0, "1 hour ago"] }],
        [0, { number: [0, 11], title: [0, "Chapter 11"], isPremium: [0, false], pageCount: [0, 50], timeAgo: [0, "1 day ago"] }],
      ],
    ],
  };
  const descProps = {
    title: [0, "Blade of the Discarded"],
    coverUrl: [0, "https://cdn.asurascans.com/covers/blade.webp"],
  };
  const html = `
    <astro-island component-url="/_astro/DescriptionModal.xyz.js" props="${escapeAttr(descProps)}"></astro-island>
    <astro-island component-url="/_astro/ChapterListReact.abc.js" props="${escapeAttr(listProps)}"></astro-island>
  `;

  const parsed = h.parseAsuraScansSeriesHtml_(html, "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8");
  assert.equal(parsed.ok, true);
  assert.equal(parsed.mode, "series");
  assert.equal(parsed.seriesSlug, "blade-of-the-discarded-c987e2a8");
  assert.equal(parsed.seriesName, "Blade of the Discarded");
  assert.equal(parsed.coverUrl, "https://cdn.asurascans.com/covers/blade.webp");
  assert.equal(parsed.totalChapters, 3);
  assert.equal(parsed.latestChapter.number, 12);
  assert.equal(parsed.latestChapter.isPremium, true);
  assert.equal(parsed.latestFreeChapter.number, 11);
  assert.equal(parsed.latestFreeChapter.isPremium, false);
  assert.equal(
    parsed.latestFreeChapter.url,
    "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8/chapter/11"
  );
  assert.deepEqual(toPlain(parsed.chapters.map((c) => c.number)), [12, 11, 10]);
});

test("parseAsuraScansChapterHtml_ extracts pages, detects lock, and falls back to data-page-index imgs", () => {
  const h = loadAsuraHelpers();
  const unlockedProps = {
    seriesName: [0, "Blade of the Discarded"],
    seriesSlug: [0, "blade-of-the-discarded"],
    chapterNumber: [0, 11],
    chapterTitle: [0, "The Trial"],
    isLocked: [0, false],
    isPremium: [0, false],
    unlockTime: [0],
    prevChapter: [0, 10],
    nextChapter: [0, 12],
    pages: [
      1,
      [
        [0, { url: [0, "https://cdn.asurascans.com/ch11/01.webp"] }],
        [0, { url: [0, "https://cdn.asurascans.com/ch11/02.webp"] }],
      ],
    ],
    chapterList: [
      1,
      [
        [0, { number: [0, 12], title: [0, "Chapter 12"], isPremium: [0, true] }],
        [0, { number: [0, 11], title: [0, "Chapter 11"], isPremium: [0, false] }],
        [0, { number: [0, 10], title: [0, "Chapter 10"], isPremium: [0, false] }],
      ],
    ],
  };
  const unlockedHtml = `<astro-island component-url="/_astro/ChapterReader.1.js" props="${escapeAttr(unlockedProps)}"></astro-island>`;
  const res1 = h.parseAsuraScansChapterHtml_(
    unlockedHtml,
    "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8/chapter/11"
  );
  assert.equal(res1.ok, true);
  assert.equal(res1.mode, "chapter");
  assert.equal(res1.seriesSlug, "blade-of-the-discarded-c987e2a8");
  assert.equal(res1.isLocked, false);
  assert.equal(res1.imageCount, 2);
  assert.deepEqual(toPlain(res1.images), [
    "https://cdn.asurascans.com/ch11/01.webp",
    "https://cdn.asurascans.com/ch11/02.webp",
  ]);
  assert.equal(res1.prevChapter, "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8/chapter/10");
  assert.equal(res1.nextChapter, "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8/chapter/12");
  assert.equal(res1.chapters.length, 3);
  assert.equal(
    res1.chapters[0].url,
    "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8/chapter/12"
  );

  const lockedProps = {
    seriesName: [0, "Blade of the Discarded"],
    seriesSlug: [0, "blade-of-the-discarded-c987e2a8"],
    chapterNumber: [0, 12],
    isLocked: [0, true],
    isPremium: [0, true],
    unlockTime: [0, "2027-01-05T00:00:00Z"],
    pages: [1, []],
  };
  const lockedHtml = `<astro-island component-url="/_astro/ChapterReader.2.js" props="${escapeAttr(lockedProps)}"></astro-island>`;
  const res2 = h.parseAsuraScansChapterHtml_(
    lockedHtml,
    "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8/chapter/12"
  );
  assert.equal(res2.isLocked, true);
  assert.equal(res2.isPremium, true);
  assert.equal(res2.unlockTime, "2027-01-05T00:00:00Z");
  assert.equal(res2.imageCount, 0);

  const fallbackHtml = `
    <astro-island component-url="/_astro/ChapterReader.3.js" props="${escapeAttr({ seriesSlug: [0, "blade-of-the-discarded-c987e2a8"], chapterNumber: [0, 11], pages: [1, []] })}"></astro-island>
    <img data-page-index="2" src="https://cdn.asurascans.com/ch11/p2.webp" />
    <img src="https://cdn.asurascans.com/ch11/p1.webp" data-page-index="1" />
  `;
  const res3 = h.parseAsuraScansChapterHtml_(
    fallbackHtml,
    "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8/chapter/11"
  );
  assert.deepEqual(toPlain(res3.images), [
    "https://cdn.asurascans.com/ch11/p1.webp",
    "https://cdn.asurascans.com/ch11/p2.webp",
  ]);
});

test("extractComicIdFromUrl matches asurascans.com/comics/<slug>", () => {
  const h = loadAsuraHelpers();
  assert.equal(
    h.extractComicIdFromUrl("https://asurascans.com/comics/blade-of-the-discarded-c987e2a8"),
    "blade-of-the-discarded-c987e2a8"
  );
  assert.equal(
    h.extractComicIdFromUrl("https://asurascans.com/comics/blade-of-the-discarded-c987e2a8/chapter/15"),
    "blade-of-the-discarded-c987e2a8"
  );
});

test("proxyAsuraScansImage enforces SSRF host allowlist and sends required headers", () => {
  const captured = [];
  const h = loadAsuraHelpers({
    fetchImpl: (url, opts) => {
      captured.push({ url, opts });
      return {
        getResponseCode: () => 200,
        getBlob: () => ({
          getContentType: () => "image/webp",
          getBytes: () => Buffer.from("RIFFDATA"),
        }),
      };
    },
  });

  for (const badUrl of [
    "https://evil.com/img.webp",
    "https://asurascans.com.evil.com/img.webp",
    "https://asurascans.com@evil.com/img.webp",
    "https://asurascans.com\\@evil.com/img.webp",
    "http://asurascans.com/img.webp",
    "http://127.0.0.1/secret.png",
  ]) {
    const blocked = h.proxyAsuraScansImage({ imageUrl: badUrl });
    assert.equal(blocked.ok, false, `Expected SSRF block for ${badUrl}`);
  }
  assert.equal(captured.length, 0);

  const okRes = h.proxyAsuraScansImage({ imageUrl: "https://cdn.asurascans.com/ch1/01.webp" });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.success, true);
  assert.equal(okRes.contentType, "image/webp");
  assert.ok(okRes.dataUrl.startsWith("data:image/webp;base64,"));
  assert.equal(captured.length, 1);
  assert.equal(captured[0].opts.followRedirects, false);
  assert.equal(captured[0].opts.headers["Referer"], "https://asurascans.com/");
  assert.ok(captured[0].opts.headers["Accept"].includes("image/webp"));
  assert.ok(captured[0].opts.headers["User-Agent"].includes("Chrome/124"));

  const redirectCaptured = [];
  const redirectHelpers = loadAsuraHelpers({
    fetchImpl: (url, opts) => {
      redirectCaptured.push({ url, opts });
      return {
        getResponseCode: () => 302,
        getHeaders: () => ({ Location: "http://127.0.0.1/internal" }),
      };
    },
    fetchAllImpl: (reqs) => {
      redirectCaptured.push(...reqs);
      return reqs.map(() => ({
        getResponseCode: () => 301,
        getHeaders: () => ({ Location: "https://evil.com/leak.png" }),
      }));
    },
  });
  const singleRedirect = redirectHelpers.proxyAsuraScansImage({
    imageUrl: "https://cdn.asurascans.com/ch1/redirect.webp",
  });
  assert.equal(singleRedirect.ok, false);
  assert.match(singleRedirect.error, /Blocked redirect/i);
  assert.equal(redirectCaptured[0].opts.followRedirects, false);

  const batchRedirect = redirectHelpers.proxyAsuraScansImage({
    imageUrls: ["https://cdn.asurascans.com/ch1/redirect.webp"],
  });
  assert.equal(batchRedirect.items[0].success, false);
  assert.match(batchRedirect.items[0].error, /Blocked redirect/i);
  assert.equal(redirectCaptured[1].followRedirects, false);
});

test("testAsuraScansChapter and scrapeAsuraScansTitleUrl_ send Accept header and wire doPost/scrapeRawUrl", () => {
  const captured = [];
  const seriesProps = {
    publicUrl: [0, "/comics/blade-of-the-discarded-c987e2a8"],
    seriesSlug: [0, "blade-of-the-discarded"],
    seriesName: [0, "Blade of the Discarded"],
    chapters: [
      1,
      [
        [0, { number: [0, 20], isPremium: [0, true] }],
        [0, { number: [0, 18], isPremium: [0, false] }],
      ],
    ],
  };
  const seriesHtml = `<astro-island component-url="/_astro/ChapterListReact.js" props="${escapeAttr(seriesProps)}"></astro-island>`;

  const h = loadAsuraHelpers({
    fetchImpl: (url, opts) => {
      captured.push({ url, opts });
      return {
        getResponseCode: () => 200,
        getContentText: () => seriesHtml,
      };
    },
  });

  const testRes = h.testAsuraScansChapter({ url: "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8" });
  assert.equal(testRes.ok, true);
  assert.equal(testRes.mode, "series");
  assert.equal(testRes.latestFreeChapter.number, 18);

  const scrapeRes = h.scrapeAsuraScansTitleUrl_("https://asurascans.com/comics/blade-of-the-discarded-c987e2a8");
  assert.equal(scrapeRes.success, true);
  assert.equal(scrapeRes.chapterCount, 18);
  assert.equal(scrapeRes.rawText, "Chapter 18");
  assert.equal(captured.length, 2);
  for (const req of captured) {
    assert.equal(req.opts.followRedirects, false);
    assert.ok(req.opts.headers["Accept"].includes("text/html"));
    assert.equal(req.opts.headers["Referer"], "https://asurascans.com/");
  }

  const redirectCalls = [];
  const redirectHelpers = loadAsuraHelpers({
    fetchImpl: (url, opts) => {
      redirectCalls.push({ url, opts });
      return {
        getResponseCode: () => 302,
        getHeaders: () => ({ Location: "https://evil.com/phish" }),
      };
    },
  });
  const blockedChapter = redirectHelpers.testAsuraScansChapter({
    url: "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8",
  });
  assert.equal(blockedChapter.ok, false);
  assert.match(blockedChapter.error, /Blocked redirect/i);
  assert.equal(redirectCalls[0].opts.followRedirects, false);

  const blockedScrape = redirectHelpers.scrapeAsuraScansTitleUrl_(
    "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8"
  );
  assert.equal(blockedScrape.success, false);
  assert.match(blockedScrape.error, /Blocked redirect/i);
  assert.equal(redirectCalls[1].opts.followRedirects, false);

  assert.ok(codeSrc.includes("case 'TEST_ASURASCANS_CHAPTER':"));
  assert.ok(codeSrc.includes("case 'PROXY_ASURASCANS_IMAGE':"));
  assert.ok(codeSrc.includes("scrapeAsuraScansTitleUrl_"));
});
