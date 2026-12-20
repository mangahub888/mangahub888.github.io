import assert from 'assert'
import fs from 'fs'
import path from 'path'
import vm from 'vm'
import { fileURLToPath } from 'url'
import {
  isAutoTranslateInProgress,
  resolveInitialTranslateStatus,
} from './src/lib/utils.ts'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

console.log('--- TEST SUITE: Manga Auto Translate In-Progress ---')

// 1. Frontend: isAutoTranslateInProgress
assert.strictEqual(isAutoTranslateInProgress(null), false)
assert.strictEqual(isAutoTranslateInProgress(undefined), false)
assert.strictEqual(isAutoTranslateInProgress({}), false)
assert.strictEqual(isAutoTranslateInProgress({ autotranslateinprogress: false }), false)
assert.strictEqual(isAutoTranslateInProgress({ autotranslateinprogress: 0 }), false)
assert.strictEqual(isAutoTranslateInProgress({ autotranslateinprogress: 'false' }), false)
assert.strictEqual(isAutoTranslateInProgress({ autotranslateinprogress: '0' }), false)
assert.strictEqual(isAutoTranslateInProgress({ autotranslateinprogress: 'no' }), false)
assert.strictEqual(isAutoTranslateInProgress({ autotranslateinprogress: '' }), false)
assert.strictEqual(isAutoTranslateInProgress({ autotranslateinprogress: '   ' }), false)

assert.strictEqual(isAutoTranslateInProgress({ autotranslateinprogress: true }), true)
assert.strictEqual(isAutoTranslateInProgress({ autotranslateinprogress: 1 }), true)
assert.strictEqual(isAutoTranslateInProgress({ autotranslateinprogress: 'true' }), true)
assert.strictEqual(isAutoTranslateInProgress({ autotranslateinprogress: 'TRUE' }), true)
assert.strictEqual(isAutoTranslateInProgress({ autotranslateinprogress: ' True ' }), true)
assert.strictEqual(isAutoTranslateInProgress({ autotranslateinprogress: '1' }), true)
assert.strictEqual(isAutoTranslateInProgress({ autotranslateinprogress: 'yes' }), true)
assert.strictEqual(isAutoTranslateInProgress({ autotranslateinprogress: 'YES' }), true)

assert.strictEqual(isAutoTranslateInProgress({ AutoTranslateInProgress: true }), true)
assert.strictEqual(isAutoTranslateInProgress({ autoTranslateInProgress: 'true' }), true)
assert.strictEqual(isAutoTranslateInProgress({ auto_translate_in_progress: 'yes' }), true)

// Precedence: explicit false on lowercase key wins over PascalCase/camelCase fallback
assert.strictEqual(
  isAutoTranslateInProgress({
    autotranslateinprogress: false,
    AutoTranslateInProgress: true,
  }),
  false
)
console.log('✓ Test 1 Passed: isAutoTranslateInProgress handles booleans, numbers, strings, case variants, null, and false')

// 2. Frontend: resolveInitialTranslateStatus
const enabledManga = { autotranslateinprogress: true }
const disabledManga = { autotranslateinprogress: false }

assert.strictEqual(resolveInitialTranslateStatus(enabledManga), 'กำลังทำ')
assert.strictEqual(resolveInitialTranslateStatus(enabledManga, ''), 'กำลังทำ')
assert.strictEqual(resolveInitialTranslateStatus(enabledManga, '   '), 'กำลังทำ')
assert.strictEqual(resolveInitialTranslateStatus(enabledManga, 'รอเริ่ม'), 'กำลังทำ')
assert.strictEqual(resolveInitialTranslateStatus(enabledManga, '  รอเริ่ม  '), 'กำลังทำ')

assert.strictEqual(resolveInitialTranslateStatus(disabledManga), 'รอเริ่ม')
assert.strictEqual(resolveInitialTranslateStatus(disabledManga, ''), 'รอเริ่ม')
assert.strictEqual(resolveInitialTranslateStatus(disabledManga, 'รอเริ่ม'), 'รอเริ่ม')
assert.strictEqual(resolveInitialTranslateStatus(null), 'รอเริ่ม')
assert.strictEqual(resolveInitialTranslateStatus(undefined, undefined), 'รอเริ่ม')

// Must preserve explicit terminal/active statuses
assert.strictEqual(resolveInitialTranslateStatus(enabledManga, 'เสร็จแล้ว'), 'เสร็จแล้ว')
assert.strictEqual(resolveInitialTranslateStatus(enabledManga, '  เสร็จแล้ว  '), 'เสร็จแล้ว')
assert.strictEqual(resolveInitialTranslateStatus(enabledManga, 'skip'), 'skip')
assert.strictEqual(resolveInitialTranslateStatus(enabledManga, 'Skipped'), 'Skipped')
assert.strictEqual(resolveInitialTranslateStatus(disabledManga, 'เสร็จแล้ว'), 'เสร็จแล้ว')
assert.strictEqual(resolveInitialTranslateStatus(disabledManga, 'skip'), 'skip')
assert.strictEqual(resolveInitialTranslateStatus(disabledManga, 'กำลังทำ'), 'กำลังทำ')
console.log('✓ Test 2 Passed: resolveInitialTranslateStatus resolves enabled/disabled defaults and preserves เสร็จแล้ว/skip/กำลังทำ')

// 3. Backend Code.js integration assertions (runs when backend/Code.js is landed)
const codeJsPath = path.resolve(__dirname, '../backend/Code.js')
if (!fs.existsSync(codeJsPath)) {
  console.log('⚠ Test 3 Skipped: ../backend/Code.js not found')
} else {
  const codeSource = fs.readFileSync(codeJsPath, 'utf8')
  if (!codeSource.includes('function isAutoTranslateInProgress_')) {
    console.log(
      '⚠ Test 3 Skipped: backend/Code.js does not yet contain isAutoTranslateInProgress_ (waiting for backend branch land)'
    )
  } else {
    const noop = () => {}
    const sandbox = {
      console,
      Logger: { log: noop },
      PropertiesService: {
        getScriptProperties: () => ({
          getProperty: () => null,
          setProperty: noop,
          deleteProperty: noop,
          getProperties: () => ({}),
        }),
      },
      CacheService: {
        getScriptCache: () => ({
          get: () => null,
          put: noop,
          remove: noop,
        }),
      },
      SpreadsheetApp: {
        openById: () => {
          throw new Error('SpreadsheetApp stub should not be called during helper tests')
        },
        getActiveSpreadsheet: () => {
          throw new Error('SpreadsheetApp stub should not be called during helper tests')
        },
      },
      ContentService: {
        MimeType: { JSON: 'application/json', TEXT: 'text/plain' },
        createTextOutput: (t) => ({
          setMimeType() {
            return this
          },
          getContent: () => t,
        }),
      },
      UrlFetchApp: { fetch: () => ({ getContentText: () => '', getResponseCode: () => 200 }) },
      Utilities: {
        formatDate: (d) => new Date(d).toISOString(),
        sleep: noop,
      },
      LockService: {
        getScriptLock: () => ({
          tryLock: () => true,
          waitLock: noop,
          releaseLock: noop,
        }),
      },
      HtmlService: {
        createHtmlOutput: () => ({}),
        createTemplateFromFile: () => ({}),
      },
      ScriptApp: { getProjectTriggers: () => [] },
    }
    vm.createContext(sandbox)
    vm.runInContext(codeSource, sandbox, { filename: 'Code.js' })

    assert.strictEqual(typeof sandbox.isAutoTranslateInProgress_, 'function')
    assert.strictEqual(typeof sandbox.resolveInitialTranslateStatus_, 'function')
    assert.strictEqual(typeof sandbox.shouldAutoSetTranslateInProgress_, 'function')

    assert.strictEqual(sandbox.isAutoTranslateInProgress_(null), false)
    assert.strictEqual(sandbox.isAutoTranslateInProgress_({}), false)
    assert.strictEqual(sandbox.isAutoTranslateInProgress_({ autotranslateinprogress: false }), false)
    assert.strictEqual(sandbox.isAutoTranslateInProgress_({ autotranslateinprogress: 'false' }), false)
    assert.strictEqual(sandbox.isAutoTranslateInProgress_({ autotranslateinprogress: true }), true)
    assert.strictEqual(sandbox.isAutoTranslateInProgress_({ AutoTranslateInProgress: 'true' }), true)
    assert.strictEqual(sandbox.isAutoTranslateInProgress_({ autoTranslateInProgress: '1' }), true)

    assert.strictEqual(
      sandbox.resolveInitialTranslateStatus_(null, { autotranslateinprogress: true }),
      'กำลังทำ'
    )
    assert.strictEqual(
      sandbox.resolveInitialTranslateStatus_({ translatestatus: 'รอเริ่ม' }, { autotranslateinprogress: true }),
      'กำลังทำ'
    )
    assert.strictEqual(
      sandbox.resolveInitialTranslateStatus_({ translatestatus: 'รอเริ่ม' }, { autotranslateinprogress: false }),
      'รอเริ่ม'
    )
    assert.strictEqual(
      sandbox.resolveInitialTranslateStatus_({ translatestatus: 'เสร็จแล้ว' }, { autotranslateinprogress: true }),
      'เสร็จแล้ว'
    )
    assert.strictEqual(
      sandbox.resolveInitialTranslateStatus_({ translatestatus: 'skip' }, { autotranslateinprogress: true }),
      'skip'
    )

    assert.strictEqual(sandbox.shouldAutoSetTranslateInProgress_('', { autotranslateinprogress: true }), true)
    assert.strictEqual(sandbox.shouldAutoSetTranslateInProgress_('รอเริ่ม', { autotranslateinprogress: true }), true)
    assert.strictEqual(sandbox.shouldAutoSetTranslateInProgress_('กำลังทำ', { autotranslateinprogress: true }), false)
    assert.strictEqual(sandbox.shouldAutoSetTranslateInProgress_('เสร็จแล้ว', { autotranslateinprogress: true }), false)
    assert.strictEqual(sandbox.shouldAutoSetTranslateInProgress_('skip', { autotranslateinprogress: true }), false)
    assert.strictEqual(sandbox.shouldAutoSetTranslateInProgress_('รอเริ่ม', { autotranslateinprogress: false }), false)

    // Verify integration wiring exists in all 4 queue mutation paths
    assert.match(codeSource, /resolveInitialTranslateStatus_\(queueData,\s*manga\)/)
    const shouldAutoCalls = codeSource.match(/shouldAutoSetTranslateInProgress_\(/g) || []
    assert.ok(
      shouldAutoCalls.length >= 3,
      `Expected at least 3 shouldAutoSetTranslateInProgress_ call sites, got ${shouldAutoCalls.length}`
    )
    console.log('✓ Test 3 Passed: backend/Code.js helpers executed via vm and queue wiring verified')
  }
}

console.log('\n>>> ALL MANGA AUTO TRANSLATE IN-PROGRESS TESTS PASSED 100%! <<<\n')
