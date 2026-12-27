'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const CODE_PATH = path.join(__dirname, '..', 'backend', 'Code.js');
const CODE_SOURCE = fs.readFileSync(CODE_PATH, 'utf8');

function loadGasContext({ props = {}, fetchImpl, sleepImpl, scriptAppImpl } = {}) {
  const silentConsole = {
    log: () => {},
    warn: () => {},
    error: () => {}
  };
  const context = vm.createContext({
    console: silentConsole,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (Object.prototype.hasOwnProperty.call(props, k) ? props[k] : '')
      })
    },
    UrlFetchApp: {
      fetch: fetchImpl || (() => {
        throw new Error('Unexpected UrlFetchApp.fetch call');
      })
    },
    Utilities: {
      sleep: sleepImpl || (() => {})
    },
    ScriptApp: scriptAppImpl || {
      getProjectTriggers: () => [],
      deleteTrigger: () => {},
      newTrigger: () => {
        throw new Error('Unexpected ScriptApp.newTrigger call');
      }
    }
  });
  vm.runInContext(CODE_SOURCE, context, { filename: CODE_PATH });
  return context;
}

function makeResponse(code, body) {
  return {
    getResponseCode: () => code,
    getContentText: () => (typeof body === 'string' ? body : JSON.stringify(body))
  };
}

function plain(val) {
  return JSON.parse(JSON.stringify(val));
}

function runTest(name, fn) {
  try {
    fn();
    console.log('PASS:', name);
  } catch (err) {
    console.error('FAIL:', name);
    console.error(err);
    process.exitCode = 1;
  }
}

runTest('sendTelegramNotification returns ok:true on HTTP 200 ok:true', () => {
  const calls = [];
  const ctx = loadGasContext({
    props: {
      TELEGRAM_BOT_TOKEN: 'TEST_TOKEN_123',
      TELEGRAM_CHAT_ID: 'CHAT_456'
    },
    fetchImpl: (url, opts) => {
      calls.push({ url, opts });
      return makeResponse(200, { ok: true, result: { message_id: 99 } });
    }
  });

  const res = plain(ctx.sendTelegramNotification('hello', true, true, true));
  assert.deepStrictEqual(res, { ok: true, statusCode: 200, messageId: 99 });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].opts.muteHttpExceptions, true);
  const body = JSON.parse(calls[0].opts.payload);
  assert.strictEqual(body.chat_id, 'CHAT_456');
  assert.strictEqual(body.text, 'hello');
  assert.strictEqual(body.disable_web_page_preview, true);
  assert.strictEqual(body.parse_mode, undefined);
});

runTest('sendTelegramNotification handles HTTP 401 strict vs non-strict without leaking token', () => {
  const token = 'SECRET_BOT_TOK_999';
  const ctx = loadGasContext({
    props: {
      TELEGRAM_BOT_TOKEN: token,
      TELEGRAM_CHAT_ID: 'CHAT_456'
    },
    fetchImpl: () => makeResponse(401, { ok: false, description: `Unauthorized ${token}` })
  });

  const nonStrict = plain(ctx.sendTelegramNotification('hi', false, false));
  assert.strictEqual(nonStrict.ok, false);
  assert.strictEqual(nonStrict.statusCode, 401);
  assert.ok(nonStrict.error.includes('401'));
  assert.ok(!nonStrict.error.includes(token));

  assert.throws(
    () => ctx.sendTelegramNotification('hi', false, false, true),
    (err) => err.message.includes('401') && !err.message.includes(token)
  );
});

runTest('sendTelegramNotification throws on HTTP 200 ok:false in strict mode', () => {
  const ctx = loadGasContext({
    props: {
      TELEGRAM_BOT_TOKEN: 'TEST_TOKEN_123',
      TELEGRAM_CHAT_ID: 'CHAT_456'
    },
    fetchImpl: () => makeResponse(200, { ok: false, description: 'chat not found' })
  });

  assert.throws(
    () => ctx.sendTelegramNotification('hi', true, true, true),
    /chat not found/
  );
});

runTest('sendTelegramNotification handles network exception strict vs non-strict', () => {
  const token = 'SECRET_NET_TOK';
  const ctx = loadGasContext({
    props: {
      TELEGRAM_BOT_TOKEN: token,
      TELEGRAM_CHAT_ID: 'CHAT_456'
    },
    fetchImpl: () => {
      throw new Error(`DNS failure for ${token}`);
    }
  });

  const nonStrict = plain(ctx.sendTelegramNotification('hi'));
  assert.strictEqual(nonStrict.ok, false);
  assert.ok(nonStrict.error.includes('DNS failure'));
  assert.ok(!nonStrict.error.includes(token));

  assert.throws(
    () => ctx.sendTelegramNotification('hi', true, true, true),
    (err) => err.message.includes('DNS failure') && !err.message.includes(token)
  );
});

runTest('sendTelegramDigestMessages sends multi-chunk with sleep(500) between chunks', () => {
  const sleeps = [];
  const sentTexts = [];
  const ctx = loadGasContext({
    props: {
      TELEGRAM_BOT_TOKEN: 'TEST_TOKEN_123',
      TELEGRAM_CHAT_ID: 'CHAT_456'
    },
    sleepImpl: (ms) => sleeps.push(ms),
    fetchImpl: (url, opts) => {
      sentTexts.push(JSON.parse(opts.payload).text);
      return makeResponse(200, { ok: true, result: { message_id: sentTexts.length } });
    }
  });

  const res = plain(ctx.sendTelegramDigestMessages({ messages: ['  chunk 1  ', '', 'chunk 2'] }));
  assert.deepStrictEqual(res, { sent: 2, total: 2 });
  assert.deepStrictEqual(sentTexts, ['chunk 1', 'chunk 2']);
  assert.deepStrictEqual(sleeps, [500]);
});

runTest('sendTelegramDigestMessages throws when chunk 2 fails', () => {
  let count = 0;
  const ctx = loadGasContext({
    props: {
      TELEGRAM_BOT_TOKEN: 'TEST_TOKEN_123',
      TELEGRAM_CHAT_ID: 'CHAT_456'
    },
    fetchImpl: () => {
      count++;
      if (count === 2) {
        return makeResponse(429, { ok: false, description: 'Too Many Requests' });
      }
      return makeResponse(200, { ok: true, result: { message_id: 1 } });
    }
  });

  assert.throws(
    () => ctx.sendTelegramDigestMessages({ messages: ['chunk 1', 'chunk 2'] }),
    /429.*Too Many Requests/
  );
});

runTest('sendTelegramDigestMessages throws on empty or whitespace-only messages', () => {
  const ctx = loadGasContext({
    props: {
      TELEGRAM_BOT_TOKEN: 'TEST_TOKEN_123',
      TELEGRAM_CHAT_ID: 'CHAT_456'
    }
  });

  assert.throws(() => ctx.sendTelegramDigestMessages({}), /non-empty messages array/);
  assert.throws(() => ctx.sendTelegramDigestMessages({ messages: ['   ', ''] }), /non-empty messages array/);
});

runTest('triggerGitHubMgekoDigestPipeline dispatches with defaults on HTTP 204', () => {
  const calls = [];
  const ctx = loadGasContext({
    props: { GITHUB_TOKEN: 'ghp_test_token' },
    fetchImpl: (url, opts) => {
      calls.push({ url, opts });
      return makeResponse(204, '');
    }
  });

  const res = plain(ctx.triggerGitHubMgekoDigestPipeline({}));
  assert.deepStrictEqual(res, {
    dispatched: true,
    workflow: 'mgeko_daily_telegram_digest.yml',
    ref: 'main',
    inputs: { hours: '24', max_chapters: '34', include_new: 'false' },
    statusCode: 204
  });
  assert.strictEqual(calls.length, 1);
  assert.ok(calls[0].url.endsWith('/actions/workflows/mgeko_daily_telegram_digest.yml/dispatches'));
  const body = JSON.parse(calls[0].opts.payload);
  assert.deepStrictEqual(body, {
    ref: 'main',
    inputs: { hours: '24', max_chapters: '34', include_new: 'false' }
  });
});

runTest('triggerGitHubMgekoDigestPipeline throws on HTTP 401/422 and missing token', () => {
  const ctx401 = loadGasContext({
    props: { GITHUB_TOKEN: 'ghp_test_token' },
    fetchImpl: () => makeResponse(401, 'Bad credentials')
  });
  assert.throws(() => ctx401.triggerGitHubMgekoDigestPipeline({}), /401.*Bad credentials/);

  const ctx422 = loadGasContext({
    props: { GITHUB_TOKEN: 'ghp_test_token' },
    fetchImpl: () => makeResponse(422, 'Invalid inputs')
  });
  assert.throws(() => ctx422.triggerGitHubMgekoDigestPipeline({}), /422.*Invalid inputs/);

  const ctxNoTok = loadGasContext({ props: {} });
  assert.throws(() => ctxNoTok.triggerGitHubMgekoDigestPipeline({}), /GITHUB_TOKEN/);
});

runTest('createMgekoDailyDigestTrigger deletes old matching triggers and creates daily 00:00 Asia/Bangkok trigger', () => {
  const deleted = [];
  const createdSpec = {};
  const oldTriggers = [
    { getHandlerFunction: () => 'triggerGitHubMgekoDigestPipeline', id: 1 },
    { getHandlerFunction: () => 'otherHandler', id: 2 },
    { getHandlerFunction: () => 'triggerGitHubMgekoDigestPipeline', id: 3 }
  ];

  const builder = {
    timeBased: () => { createdSpec.timeBased = true; return builder; },
    everyDays: (d) => { createdSpec.everyDays = d; return builder; },
    atHour: (h) => { createdSpec.atHour = h; return builder; },
    nearMinute: (m) => { createdSpec.nearMinute = m; return builder; },
    inTimezone: (tz) => { createdSpec.inTimezone = tz; return builder; },
    create: () => { createdSpec.created = true; return { getUniqueId: () => 't-new' }; }
  };

  const ctx = loadGasContext({
    scriptAppImpl: {
      getProjectTriggers: () => oldTriggers,
      deleteTrigger: (t) => deleted.push(t.id),
      newTrigger: (fnName) => {
        createdSpec.handler = fnName;
        return builder;
      }
    }
  });

  const res = plain(ctx.createMgekoDailyDigestTrigger());
  assert.deepStrictEqual(deleted, [1, 3]);
  assert.deepStrictEqual(createdSpec, {
    handler: 'triggerGitHubMgekoDigestPipeline',
    timeBased: true,
    everyDays: 1,
    atHour: 0,
    nearMinute: 0,
    inTimezone: 'Asia/Bangkok',
    created: true
  });
  assert.deepStrictEqual(res, {
    created: true,
    handler: 'triggerGitHubMgekoDigestPipeline',
    schedule: 'daily 00:00 Asia/Bangkok'
  });
});

runTest('isTelegramPhotoFallbackError_ matches only HTTP 400 photo/media errors', () => {
  const ctx = loadGasContext();
  assert.strictEqual(ctx.isTelegramPhotoFallbackError_(400, 'Bad Request: wrong file identifier/HTTP URL specified'), true);
  assert.strictEqual(ctx.isTelegramPhotoFallbackError_(400, 'Bad Request: failed to get HTTP URL content'), true);
  assert.strictEqual(ctx.isTelegramPhotoFallbackError_(400, 'Bad Request: PHOTO_INVALID_DIMENSIONS'), true);
  assert.strictEqual(ctx.isTelegramPhotoFallbackError_(400, 'Bad Request: chat not found'), false);
  assert.strictEqual(ctx.isTelegramPhotoFallbackError_(400, 'Bad Request: chat_id is empty'), false);
  assert.strictEqual(ctx.isTelegramPhotoFallbackError_(403, 'Forbidden: bot was blocked by the user'), false);
  assert.strictEqual(ctx.isTelegramPhotoFallbackError_(401, 'Unauthorized'), false);
  assert.strictEqual(ctx.isTelegramPhotoFallbackError_(429, 'Too Many Requests: failed to get HTTP URL content'), false);
});

runTest('sendTelegramPhoto returns ok:true, truncates caption <= 1024, and omits parse_mode in plainText', () => {
  const calls = [];
  const ctx = loadGasContext({
    props: {
      TELEGRAM_BOT_TOKEN: 'TEST_TOKEN_123',
      TELEGRAM_CHAT_ID: 'CHAT_456'
    },
    fetchImpl: (url, opts) => {
      calls.push({ url, opts });
      return makeResponse(200, { ok: true, result: { message_id: 77 } });
    }
  });

  const longCaption = 'A'.repeat(1200);
  const res = plain(ctx.sendTelegramPhoto('https://img.example/c.jpg', longCaption, true, true));
  assert.deepStrictEqual(res, { ok: true, statusCode: 200, messageId: 77 });
  assert.strictEqual(calls.length, 1);
  assert.ok(calls[0].url.endsWith('/sendPhoto'));
  const body = JSON.parse(calls[0].opts.payload);
  assert.strictEqual(body.chat_id, 'CHAT_456');
  assert.strictEqual(body.photo, 'https://img.example/c.jpg');
  assert.strictEqual(body.caption.length, 1024);
  assert.ok(body.caption.endsWith('…'));
  assert.strictEqual(body.parse_mode, undefined);
});

runTest('sendTelegramPhoto redacts token and returns retryAfter on HTTP 429', () => {
  const token = 'SECRET_PHOTO_TOK_777';
  const ctx = loadGasContext({
    props: {
      TELEGRAM_BOT_TOKEN: token,
      TELEGRAM_CHAT_ID: 'CHAT_456'
    },
    fetchImpl: () => makeResponse(429, {
      ok: false,
      description: `Too Many Requests ${token}`,
      parameters: { retry_after: 12 }
    })
  });

  const res = plain(ctx.sendTelegramPhoto('https://img.example/c.jpg', 'cap', true, false));
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.statusCode, 429);
  assert.strictEqual(res.retryAfter, 12);
  assert.ok(res.error.includes('retry_after=12'));
  assert.ok(!res.error.includes(token));

  assert.throws(
    () => ctx.sendTelegramPhoto('https://img.example/c.jpg', 'cap', true, true),
    (err) => err.message.includes('retry_after=12') && !err.message.includes(token)
  );
});

runTest('sendTelegramDigestMessages items mode sends photo, falls back on photo 400, and handles empty photo', () => {
  const calls = [];
  const sleeps = [];
  const ctx = loadGasContext({
    props: {
      TELEGRAM_BOT_TOKEN: 'TEST_TOKEN_123',
      TELEGRAM_CHAT_ID: 'CHAT_456'
    },
    sleepImpl: (ms) => sleeps.push(ms),
    fetchImpl: (url, opts) => {
      calls.push({ url, payload: JSON.parse(opts.payload) });
      if (url.endsWith('/sendPhoto') && calls.length === 2) {
        return makeResponse(400, { ok: false, description: 'Bad Request: failed to get HTTP URL content' });
      }
      return makeResponse(200, { ok: true, result: { message_id: calls.length } });
    }
  });

  const res = plain(ctx.sendTelegramDigestMessages({
    items: [
      { photo: 'https://img.example/1.jpg', caption: 'Title 1' },
      { photo: 'https://img.example/bad.webp', caption: 'Title 2' },
      { photo: '', caption: 'Title 3' }
    ]
  }));
  assert.deepStrictEqual(res, { sent: 3, total: 3, photos: 1, fallbacks: 2 });
  assert.deepStrictEqual(sleeps, [500, 500]);
  assert.strictEqual(calls.length, 4);
  assert.ok(calls[0].url.endsWith('/sendPhoto'));
  assert.ok(calls[1].url.endsWith('/sendPhoto'));
  assert.ok(calls[2].url.endsWith('/sendMessage'));
  assert.strictEqual(calls[2].payload.text, 'Title 2');
  assert.ok(calls[3].url.endsWith('/sendMessage'));
  assert.strictEqual(calls[3].payload.text, 'Title 3');
});

runTest('sendTelegramDigestMessages items mode fails fast on chat not found and rejects empty items', () => {
  const calls = [];
  const ctx = loadGasContext({
    props: {
      TELEGRAM_BOT_TOKEN: 'TEST_TOKEN_123',
      TELEGRAM_CHAT_ID: 'CHAT_456'
    },
    fetchImpl: (url) => {
      calls.push(url);
      return makeResponse(400, { ok: false, description: 'Bad Request: chat not found' });
    }
  });

  assert.throws(
    () => ctx.sendTelegramDigestMessages({ items: [{ photo: 'https://img.example/1.jpg', caption: 'Title 1' }] }),
    /chat not found/
  );
  assert.strictEqual(calls.length, 1);
  assert.ok(calls[0].endsWith('/sendPhoto'));

  assert.throws(() => ctx.sendTelegramDigestMessages({ items: [] }), /non-empty items array/);
  assert.throws(() => ctx.sendTelegramDigestMessages({ items: [{ photo: 'https://img.example/1.jpg', caption: '   ' }] }), /non-empty items array/);
});
