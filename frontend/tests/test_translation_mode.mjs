import assert from 'assert'
import fs from 'fs'
import path from 'path'
import vm from 'vm'
import { fileURLToPath } from 'url'
import {
  TRANSLATION_MODES,
  normalizeTranslationMode,
  getMangaTranslationMode,
  getTranslationModeMeta,
  setLocalTranslationMode,
} from '../src/lib/utils.ts'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

console.log('--- TEST SUITE: Translation Mode ---')

assert.strictEqual(TRANSLATION_MODES.length, 3)
assert.deepStrictEqual(
  TRANSLATION_MODES.map((m) => [m.id, m.label]),
  [
    ['', 'อัตโนมัติ'],
    ['modern', 'ปัจจุบัน'],
    ['wuxia', 'ย้อนยุค'],
  ]
)

assert.strictEqual(normalizeTranslationMode(null), '')
assert.strictEqual(normalizeTranslationMode(undefined), '')
assert.strictEqual(normalizeTranslationMode(''), '')
assert.strictEqual(normalizeTranslationMode('   '), '')
assert.strictEqual(normalizeTranslationMode('auto'), '')
assert.strictEqual(normalizeTranslationMode('อัตโนมัติ'), '')
assert.strictEqual(normalizeTranslationMode('unknown'), '')

assert.strictEqual(normalizeTranslationMode('modern'), 'modern')
assert.strictEqual(normalizeTranslationMode(' MODERN '), 'modern')
assert.strictEqual(normalizeTranslationMode('ปัจจุบัน'), 'modern')
assert.strictEqual(normalizeTranslationMode('สมัยใหม่'), 'modern')
assert.strictEqual(normalizeTranslationMode('contemporary'), 'modern')

assert.strictEqual(normalizeTranslationMode('wuxia'), 'wuxia')
assert.strictEqual(normalizeTranslationMode(' WUXIA '), 'wuxia')
assert.strictEqual(normalizeTranslationMode('ย้อนยุค'), 'wuxia')
assert.strictEqual(normalizeTranslationMode('จีนโบราณ'), 'wuxia')
assert.strictEqual(normalizeTranslationMode('กำลังภายใน'), 'wuxia')
assert.strictEqual(normalizeTranslationMode('historical'), 'wuxia')
assert.strictEqual(normalizeTranslationMode('murim'), 'wuxia')
assert.strictEqual(normalizeTranslationMode('xianxia'), 'wuxia')

assert.strictEqual(getMangaTranslationMode(null), '')
assert.strictEqual(getMangaTranslationMode(undefined), '')
assert.strictEqual(getMangaTranslationMode({}), '')
assert.strictEqual(getMangaTranslationMode({ translationmode: 'modern' }), 'modern')
assert.strictEqual(getMangaTranslationMode({ TranslationMode: 'wuxia' }), 'wuxia')
assert.strictEqual(getMangaTranslationMode({ translationMode: 'ปัจจุบัน' }), 'modern')
assert.strictEqual(getMangaTranslationMode({ translation_mode: 'ย้อนยุค' }), 'wuxia')

const storageMap = new Map()
globalThis.window = {
  localStorage: {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
  },
}

setLocalTranslationMode('42', 'wuxia')
assert.strictEqual(getMangaTranslationMode({ mangaid: 42 }), 'wuxia')
assert.strictEqual(getMangaTranslationMode({ mangaid: '42', translationmode: undefined }), 'wuxia')
assert.strictEqual(getMangaTranslationMode({ mangaid: '42', translationmode: '' }), '')
assert.strictEqual(getMangaTranslationMode({ mangaid: '42', translationmode: '', TranslationMode: '' }), '')
assert.strictEqual(getMangaTranslationMode({ mangaid: '42', translationmode: 'modern' }), 'modern')

setLocalTranslationMode(42, '')
assert.strictEqual(getMangaTranslationMode({ mangaid: 42 }), '')
delete globalThis.window

assert.strictEqual(getTranslationModeMeta('').label, 'อัตโนมัติ')
assert.strictEqual(getTranslationModeMeta('modern').label, 'ปัจจุบัน')
assert.strictEqual(getTranslationModeMeta('wuxia').label, 'ย้อนยุค')
assert.strictEqual(getTranslationModeMeta({ translationmode: 'wuxia' }).id, 'wuxia')
assert.strictEqual(getTranslationModeMeta({ translationmode: 'modern' }).id, 'modern')
assert.strictEqual(getTranslationModeMeta({}).id, '')

const codeJsPath = path.resolve(__dirname, '../../backend/Code.js')
const codeSource = fs.readFileSync(codeJsPath, 'utf8')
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
  Utilities: { formatDate: (d) => new Date(d).toISOString(), sleep: noop },
  LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: noop, releaseLock: noop }) },
  HtmlService: { createHtmlOutput: () => ({}), createTemplateFromFile: () => ({}) },
  ScriptApp: { getProjectTriggers: () => [] },
}
vm.createContext(sandbox)
vm.runInContext(codeSource, sandbox, { filename: 'Code.js' })

assert.strictEqual(typeof sandbox.normalizeTranslationMode_, 'function')
assert.strictEqual(sandbox.normalizeTranslationMode_('modern'), 'modern')
assert.strictEqual(sandbox.normalizeTranslationMode_('ปัจจุบัน'), 'modern')
assert.strictEqual(sandbox.normalizeTranslationMode_('wuxia'), 'wuxia')
assert.strictEqual(sandbox.normalizeTranslationMode_('ย้อนยุค'), 'wuxia')
assert.strictEqual(sandbox.normalizeTranslationMode_(''), '')
assert.strictEqual(sandbox.normalizeTranslationMode_('other'), '')

assert.match(codeSource, /ensureCol\('TranslationMode',\s*''\)/)
assert.match(codeSource, /headers\.indexOf\('translationmode'\)\s*===\s*-1/)
assert.match(codeSource, /obj\.translationmode\s*=\s*normalizeTranslationMode_\(rawMode\)/)

console.log('✓ All Translation Mode tests passed!')
