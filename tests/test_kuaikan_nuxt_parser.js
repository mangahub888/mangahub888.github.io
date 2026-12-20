'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function loadHelpers() {
  const codePath = path.join(__dirname, '..', 'backend', 'Code.js');
  const source = fs.readFileSync(codePath, 'utf8');
  const context = vm.createContext({
    console,
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: () => '' })
    }
  });
  vm.runInContext(source, context, { filename: codePath });
  assert.strictEqual(
    typeof context.extractKuaikanRawChaptersFromHtml_,
    'function',
    'extractKuaikanRawChaptersFromHtml_ must be defined in backend/Code.js'
  );
  assert.strictEqual(
    typeof context.resolveKuaikanChapterNumbers_,
    'function',
    'resolveKuaikanChapterNumbers_ must be defined in backend/Code.js'
  );
  return {
    extractKuaikanRawChaptersFromHtml_: context.extractKuaikanRawChaptersFromHtml_,
    resolveKuaikanChapterNumbers_: context.resolveKuaikanChapterNumbers_
  };
}

const { extractKuaikanRawChaptersFromHtml_, resolveKuaikanChapterNumbers_ } = loadHelpers();

function plain(val) {
  return JSON.parse(JSON.stringify(val));
}

function runTest(name, fn) {
  fn();
  console.log('PASS:', name);
}

// Test 1: Realistic topic/28067-like __NUXT__ payload
runTest('1. topic/28067-like __NUXT__ with hoisted Ch.1 id:h, Array(5), _ and $ params, and duplicate comics arrays', () => {
  const params = [
    'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i',
    'B', 'C', 'D', 'E',
    'F', 'G',
    'K', 'L',
    'P', 'Q',
    'U', 'V',
    'Z', '_',
    'ac', 'ad', '$'
  ];
  const args = [
    'false', '0', '""', '1', '"0"', 'true', '200', '855174', '-1',
    '"第1话 远古记忆"', '"https:\\u002F\\u002Ff2.kkmh.com\\u002Fimage\\u002F261022\\u002FObWedP9FO.webp-w750.jpg"', '"255"', '1700000001',
    '856100', '"第2话 觉醒"',
    '857200', '"第3话 启程"',
    '858000', '"第4话 试炼"',
    '858500', '"第5话 突破"',
    '859000', '"第6话 激战"',
    '859324', '"第7话 终局"', 'Array(5)'
  ];
  // Put Array(5) immediately before Ch.1 title as seen live in topic/28067
  const paramsWithArrayBeforeTitle = params.slice(0, 9).concat(['arr'], params.slice(9));
  const argsWithArrayBeforeTitle = args.slice(0, 9).concat(['Array(5)'], args.slice(9));

  const comicsArr = '[' +
    '{id:h,title:B,cover_image_url:C,is_pay_comic:a,likes_count:D,created_at:E,tags:arr},' +
    '{id:F,title:G,is_pay_comic:a,extra:$},' +
    '{id:K,title:L,is_pay_comic:a},' +
    '{id:P,title:Q,is_pay_comic:a},' +
    '{id:U,title:V,is_pay_comic:a},' +
    '{id:Z,title:_,is_pay_comic:a},' +
    '{id:ac,title:ad,is_pay_comic:a}' +
  ']';

  const html =
    '<html><body><script>window.__NUXT__=(function(' +
    paramsWithArrayBeforeTitle.join(',') +
    '){return {data:[{topicInfo:{comics:' + comicsArr + '},comicList:{comics:' + comicsArr + '}}]}}(' +
    argsWithArrayBeforeTitle.join(',') +
    '))</script></body></html>';

  const raw = extractKuaikanRawChaptersFromHtml_(html);
  assert.strictEqual(raw.length, 7, 'Expected 7 deduplicated chapters, got ' + raw.length);
  assert.deepStrictEqual(plain(raw.map(c => c.comicId)), [
    '855174', '856100', '857200', '858000', '858500', '859000', '859324'
  ]);
  assert.strictEqual(raw[0].title, '第1话 远古记忆');
  assert.strictEqual(raw[5].title, '第6话 激战');
  assert.strictEqual(raw[6].title, '第7话 终局');

  const resolved = resolveKuaikanChapterNumbers_(raw, 0);
  assert.strictEqual(resolved.length, 7);
  assert.strictEqual(resolved[0].comicId, '855174');
  assert.strictEqual(resolved[0].chapterNum, 1);
  assert.strictEqual(resolved[6].comicId, '859324');
  assert.strictEqual(resolved[6].chapterNum, 7);
});

// Test 2: Parameter alignment edge cases
runTest('2. Commas, escaped quotes, escaped trailing backslash, \\u002F, Array(5), void 0, negative numbers, single quotes', () => {
  const html =
    '<script>window.__NUXT__=(function(desc,quoted,slashEnd,uni,arr,undef,neg,cid,title,cid2,title2){' +
    'return {comics:[{id:cid,title:title,meta:{id:99999,title:"wrong"}},{id:cid2,title:title2}]}' +
    '}("简介,含逗号,和(括号),{花括号},[方括号]","say \\"hi\\"","path\\\\","https:\\u002F\\u002Ff2.kkmh.com\\u002Fa",Array(5),void 0,-42,855174,"第1话 远古记忆",855175,\'第2话 a\\\'b\\\\c\\u002Fd\'));</script>';

  const raw = extractKuaikanRawChaptersFromHtml_(html);
  assert.strictEqual(raw.length, 2, 'Expected 2 chapters without index drift');
  assert.deepStrictEqual(plain(raw[0]), { comicId: '855174', title: '第1话 远古记忆' });
  assert.deepStrictEqual(plain(raw[1]), { comicId: '855175', title: "第2话 a'b\\c/d" });
});

// Test 3: Fallback regex when window.__NUXT__ is absent
runTest('3. Fallback regex extracts -w750.jpg entries when window.__NUXT__ is absent', () => {
  const html =
    '<div>855175,"第2话 觉醒","https:\\u002F\\u002Ff2.kkmh.com\\u002Fimage\\u002F261022\\u002Fabc.webp-w750.jpg"' +
    ' 99999,"头像","https:\\u002F\\u002Ff2.kkmh.com\\u002Fimage\\u002F261022\\u002Fav.webp-w180.jpg"' +
    ' 855176,"第3话 启程","https:\\u002F\\u002Ff2.kkmh.com\\u002Fimage\\u002F261022\\u002Fdef.webp-w750.jpg"</div>';

  const raw = extractKuaikanRawChaptersFromHtml_(html);
  assert.deepStrictEqual(plain(raw), [
    { comicId: '855175', title: '第2话 觉醒' },
    { comicId: '855176', title: '第3话 启程' }
  ]);
});

// Test 4: Invalid IDs / empty titles / decoy string skipped cleanly
runTest('4. Non-numeric IDs, short IDs, empty titles, and string decoys are skipped cleanly', () => {
  const html =
    '<script>window.__NUXT__=(function(a,b,c,d,e,f,g){' +
    'return {decoy:"comics:[{id:777777,title:\\"fake\\"}]",' +
    'comics:[' +
      '{id:a,title:"第1话 负数"},' +
      '{id:"abc123",title:"第2话 非数字"},' +
      '{id:b,title:"第3话 太短"},' +
      '{id:c,title:""},' +
      '{id:d,title:"   "},' +
      '{id:e,title:f},' +
      '{id:g,title:"第4话 有效"},' +
      '{id:855901,title:"第5话 内联"}' +
    ']}' +
    '}(-1,1234,855100,855101,855102,Array(5),855900))</script>';

  const raw = extractKuaikanRawChaptersFromHtml_(html);
  assert.deepStrictEqual(plain(raw), [
    { comicId: '855900', title: '第4话 有效' },
    { comicId: '855901', title: '第5话 内联' }
  ]);
});

console.log('ALL TESTS PASSED');
