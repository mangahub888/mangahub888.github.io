import assert from 'assert'
import fs from 'fs'
import path from 'path'
import vm from 'vm'
import { fileURLToPath } from 'url'
import {
  normalizeDateOnlyBangkok,
  addDaysToYmd,
  resolvePayoutClaimPeriod,
} from './src/lib/utils.ts'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

console.log('--- TEST SUITE: Payout Claim Period & Bangkok Date Normalization ---')

assert.strictEqual(normalizeDateOnlyBangkok('2026-10-31T17:00:00.000Z'), '2026-11-01')
assert.strictEqual(normalizeDateOnlyBangkok('2026-11-29T17:00:00.000Z'), '2026-11-30')
assert.strictEqual(normalizeDateOnlyBangkok(new Date('2026-10-31T17:00:00.000Z')), '2026-11-01')
assert.strictEqual(normalizeDateOnlyBangkok('2026-11-01'), '2026-11-01')
assert.strictEqual(normalizeDateOnlyBangkok('  2026-11-30  '), '2026-11-30')
assert.strictEqual(normalizeDateOnlyBangkok(''), null)
assert.strictEqual(normalizeDateOnlyBangkok('   '), null)
assert.strictEqual(normalizeDateOnlyBangkok(null), null)
assert.strictEqual(normalizeDateOnlyBangkok(undefined), null)
assert.strictEqual(normalizeDateOnlyBangkok('not-a-date'), null)
assert.strictEqual(normalizeDateOnlyBangkok(new Date('invalid')), null)
console.log('✓ Test 1 Passed: normalizeDateOnlyBangkok converts ISO UTC to Asia/Bangkok YMD and rejects invalid values')

const novPeriod = resolvePayoutClaimPeriod({
  startdate: '2026-10-31T17:00:00.000Z',
  enddate: '2026-11-29T17:00:00.000Z',
  daterange: '2026-11-01 ถึง 2026-11-30',
})
assert.ok(novPeriod)
assert.strictEqual(novPeriod.startYmd, '2026-11-01')
assert.strictEqual(novPeriod.endYmd, '2026-11-30')
assert.strictEqual(novPeriod.label, '1/11/2569 - 30/11/2569')
assert.strictEqual(novPeriod.start.getTime(), new Date('2026-11-01T00:00:00+07:00').getTime())
assert.strictEqual(novPeriod.end.getTime(), new Date('2026-11-30T23:59:59.999+07:00').getTime())
console.log('✓ Test 2 Passed: Real Nov ISO UTC claim resolves to 2026-11-01..2026-11-30 (1/11/2569 - 30/11/2569)')

const octPeriod = resolvePayoutClaimPeriod({
  startdate: '',
  enddate: '',
  daterange: '2026-10-01 ถึง 2026-10-31',
})
assert.ok(octPeriod)
assert.strictEqual(octPeriod.startYmd, '2026-10-01')
assert.strictEqual(octPeriod.endYmd, '2026-10-31')
assert.strictEqual(octPeriod.label, '1/10/2569 - 31/10/2569')
console.log('✓ Test 3 Passed: Real Oct empty startdate/enddate falls back to daterange (1/10/2569 - 31/10/2569)')

const normalizedPeriod = resolvePayoutClaimPeriod({
  startdate: '2026-11-01',
  enddate: '2026-11-30',
})
assert.ok(normalizedPeriod)
assert.strictEqual(normalizedPeriod.startYmd, '2026-11-01')
assert.strictEqual(normalizedPeriod.endYmd, '2026-11-30')
assert.strictEqual(normalizedPeriod.label, '1/11/2569 - 30/11/2569')
assert.strictEqual(resolvePayoutClaimPeriod({ startdate: '', enddate: '', daterange: '' }), null)
console.log('✓ Test 4 Passed: Already-normalized YYYY-MM-DD strings stay unchanged')

assert.strictEqual(addDaysToYmd('2026-11-30', 1), '2026-12-01')
assert.strictEqual(addDaysToYmd('2026-12-31', 1), '2027-01-01')
assert.strictEqual(addDaysToYmd('2028-02-28', 1), '2028-02-29')
assert.strictEqual(addDaysToYmd('2026-02-28', 1), '2026-03-01')
assert.strictEqual(addDaysToYmd('invalid', 1), null)
assert.strictEqual(addDaysToYmd('2026-02-30', 1), null)
console.log('✓ Test 5 Passed: addDaysToYmd handles month/year/leap-year boundaries cleanly')

const checkOverlap = (startYmd, endYmd, period) => {
  const currentStart = new Date(`${startYmd}T00:00:00+07:00`).getTime()
  const currentEnd = new Date(`${endYmd}T23:59:59.999+07:00`).getTime()
  return currentStart <= period.end.getTime() && currentEnd >= period.start.getTime()
}
assert.strictEqual(checkOverlap('2026-11-30', '2026-11-30', novPeriod), true)
assert.strictEqual(checkOverlap('2026-11-30', '2026-12-05', novPeriod), true)
assert.strictEqual(checkOverlap('2026-12-01', '2026-12-01', novPeriod), false)
assert.strictEqual(checkOverlap('2026-12-01', '2026-12-31', novPeriod), false)
console.log('✓ Test 6 Passed: Overlap check catches 2026-11-30 and allows 2026-12-01')

const codeJsPath = path.resolve(__dirname, '../backend/Code.js')
const codeSource = fs.readFileSync(codeJsPath, 'utf8')
const bangkokFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Bangkok',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const noop = () => {}
const sandbox = {
  console,
  PAYOUT_CLAIMS_SHEET_NAME: 'PayoutClaims',
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: () => null,
      setProperty: noop,
      deleteProperty: noop,
      getProperties: () => ({}),
    }),
  },
  Utilities: {
    formatDate: (d, tz, fmt) => {
      assert.strictEqual(tz, 'GMT+7')
      assert.strictEqual(fmt, 'yyyy-MM-dd')
      return bangkokFormatter.format(new Date(d))
    },
  },
}
vm.createContext(sandbox)
vm.runInContext(codeSource, sandbox, { filename: 'Code.js' })
sandbox.readSheetData = () => [
  {
    claimid: 'CLM-OCT',
    startdate: '',
    enddate: '',
    daterange: '2026-10-01 ถึง 2026-10-31',
  },
  {
    claimid: 'CLM-NOV',
    startdate: new Date('2026-10-31T17:00:00.000Z'),
    enddate: new Date('2026-11-29T17:00:00.000Z'),
    daterange: '2026-11-01 ถึง 2026-11-30',
  },
  {
    claimid: 'CLM-YMD',
    startdate: '2026-12-01',
    enddate: '2026-12-31',
  },
]
const claims = sandbox.getPayoutClaims()
assert.strictEqual(claims.length, 3)
assert.strictEqual(claims[0].claimid, 'CLM-YMD')
assert.strictEqual(claims[0].startdate, '2026-12-01')
assert.strictEqual(claims[0].enddate, '2026-12-31')
assert.strictEqual(claims[1].claimid, 'CLM-NOV')
assert.strictEqual(claims[1].startdate, '2026-11-01')
assert.strictEqual(claims[1].enddate, '2026-11-30')
assert.strictEqual(claims[2].claimid, 'CLM-OCT')
assert.strictEqual(claims[2].startdate, '')
assert.strictEqual(claims[2].enddate, '')
console.log('✓ Test 7 Passed: backend getPayoutClaims() normalizes Date/ISO to GMT+7 YYYY-MM-DD and preserves YMD/empty values')

console.log('\n>>> ALL PAYOUT CLAIM PERIOD TESTS PASSED 100%! <<<\n')
