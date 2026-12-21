import assert from 'assert'
import { formatGlossaryStatusDisplay } from './src/lib/utils.ts'

console.log('--- TEST SUITE: Glossary Status Display ---')

// Test 1: Empty / unset / unknown statuses return null
assert.strictEqual(formatGlossaryStatusDisplay(''), null)
assert.strictEqual(formatGlossaryStatusDisplay('   '), null)
assert.strictEqual(formatGlossaryStatusDisplay(undefined), null)
assert.strictEqual(formatGlossaryStatusDisplay(null), null)
assert.strictEqual(formatGlossaryStatusDisplay('ไม่ทราบสถานะ'), null)
console.log('✓ Test 1 Passed: empty, whitespace, undefined, null, and unknown statuses return null')

// Test 2: Pending state ("รออัปเดต")
assert.deepStrictEqual(formatGlossaryStatusDisplay('รออัปเดต'), {
  text: 'รออัปเดต Glossary',
  tone: 'pending',
})
assert.deepStrictEqual(formatGlossaryStatusDisplay('  รออัปเดต  ', '2026-12-20T04:30:00.000Z'), {
  text: 'รออัปเดต Glossary',
  tone: 'pending',
})
console.log('✓ Test 2 Passed: pending status maps to amber pending display')

// Test 3: Running state ("กำลังอัปเดต")
assert.deepStrictEqual(formatGlossaryStatusDisplay('กำลังอัปเดต'), {
  text: 'กำลังอัปเดต Glossary',
  tone: 'running',
})
assert.deepStrictEqual(formatGlossaryStatusDisplay(' กำลังอัปเดต '), {
  text: 'กำลังอัปเดต Glossary',
  tone: 'running',
})
console.log('✓ Test 3 Passed: running status maps to sky running display')

// Test 4: Done state with valid ISO date (formatted in Asia/Bangkok UTC+7)
assert.deepStrictEqual(
  formatGlossaryStatusDisplay('เสร็จแล้ว', '2026-12-20T04:30:00.000Z'),
  { text: 'Glossary 20/12 11:30', tone: 'done' }
)
assert.deepStrictEqual(
  formatGlossaryStatusDisplay('Done', '2026-01-05T17:05:00.000Z'),
  { text: 'Glossary 06/01 00:05', tone: 'done' }
)
assert.deepStrictEqual(
  formatGlossaryStatusDisplay('DONE', new Date('2026-03-09T02:04:00.000Z')),
  { text: 'Glossary 09/03 09:04', tone: 'done' }
)
assert.deepStrictEqual(
  formatGlossaryStatusDisplay('เสร็จแล้ว', Date.UTC(2026, 11, 20, 4, 30)),
  { text: 'Glossary 20/12 11:30', tone: 'done' }
)
console.log('✓ Test 4 Passed: done status with valid date/timestamp formats as Glossary DD/MM HH:mm (Bangkok time, midnight safe)')

// Test 5: Done state without date or with invalid date falls back cleanly
assert.deepStrictEqual(formatGlossaryStatusDisplay('เสร็จแล้ว'), {
  text: 'อัปเดต Glossary แล้ว',
  tone: 'done',
})
assert.deepStrictEqual(formatGlossaryStatusDisplay('เสร็จแล้ว', ''), {
  text: 'อัปเดต Glossary แล้ว',
  tone: 'done',
})
assert.deepStrictEqual(formatGlossaryStatusDisplay('เสร็จแล้ว', 'not-a-date'), {
  text: 'อัปเดต Glossary แล้ว',
  tone: 'done',
})
assert.deepStrictEqual(formatGlossaryStatusDisplay('done', Number.NaN), {
  text: 'อัปเดต Glossary แล้ว',
  tone: 'done',
})
assert.deepStrictEqual(formatGlossaryStatusDisplay('เสร็จแล้ว', new Date('invalid')), {
  text: 'อัปเดต Glossary แล้ว',
  tone: 'done',
})
console.log('✓ Test 5 Passed: done status without date or with invalid date falls back to Thai done label')

// Test 6: Fallback to pending when glossaryStatus is empty and translateStatus is active
assert.deepStrictEqual(formatGlossaryStatusDisplay('', undefined, 'รอเริ่ม'), {
  text: 'รออัปเดต Glossary',
  tone: 'pending',
})
assert.deepStrictEqual(formatGlossaryStatusDisplay('   ', undefined, '  รอเริ่ม  '), {
  text: 'รออัปเดต Glossary',
  tone: 'pending',
})
assert.deepStrictEqual(formatGlossaryStatusDisplay(undefined, undefined, 'กำลังทำ'), {
  text: 'รออัปเดต Glossary',
  tone: 'pending',
})
assert.deepStrictEqual(formatGlossaryStatusDisplay(null, undefined, '  กำลังทำ  '), {
  text: 'รออัปเดต Glossary',
  tone: 'pending',
})
assert.strictEqual(formatGlossaryStatusDisplay('', undefined, 'เสร็จแล้ว'), null)
assert.strictEqual(formatGlossaryStatusDisplay('   ', undefined, 'เสร็จแล้ว'), null)
assert.strictEqual(formatGlossaryStatusDisplay(undefined, undefined, 'ไม่ทราบสถานะ'), null)
assert.strictEqual(formatGlossaryStatusDisplay('ไม่ทราบสถานะ', undefined, 'กำลังทำ'), null)
assert.deepStrictEqual(
  formatGlossaryStatusDisplay('เสร็จแล้ว', '2026-12-20T04:30:00.000Z', 'กำลังทำ'),
  { text: 'Glossary 20/12 11:30', tone: 'done' }
)
assert.deepStrictEqual(
  formatGlossaryStatusDisplay('เสร็จแล้ว', undefined, 'กำลังทำ'),
  { text: 'อัปเดต Glossary แล้ว', tone: 'done' }
)
assert.deepStrictEqual(
  formatGlossaryStatusDisplay('กำลังอัปเดต', undefined, 'รอเริ่ม'),
  { text: 'กำลังอัปเดต Glossary', tone: 'running' }
)
console.log('✓ Test 6 Passed: active translateStatus shows pending fallback only when glossaryStatus is empty; explicit status overrides')

console.log('\n>>> ALL 6 GLOSSARY STATUS DISPLAY TEST GROUPS PASSED 100%! <<<\n')
