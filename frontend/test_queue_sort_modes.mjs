import assert from 'assert'
import {
  QUEUE_SORT_MODE_STORAGE_KEY,
  normalizeQueueSortMode,
  parseChapterSortValue,
  sortQueueItems,
} from './src/lib/queueSort.ts'

console.log('--- TEST SUITE: Queue Sort Modes ---')

// Test 1: Constants & normalizeQueueSortMode
assert.strictEqual(QUEUE_SORT_MODE_STORAGE_KEY, 'mangahub_queue_sort_mode')
assert.strictEqual(normalizeQueueSortMode('timeline'), 'timeline')
assert.strictEqual(normalizeQueueSortMode('by_series'), 'by_series')
assert.strictEqual(normalizeQueueSortMode(''), 'by_series')
assert.strictEqual(normalizeQueueSortMode('unknown'), 'by_series')
assert.strictEqual(normalizeQueueSortMode(null), 'by_series')
assert.strictEqual(normalizeQueueSortMode(undefined), 'by_series')
assert.strictEqual(normalizeQueueSortMode(123), 'by_series')
console.log('✓ Test 1 Passed: normalizeQueueSortMode defaults to by_series and accepts timeline')

// Test 2: parseChapterSortValue
assert.strictEqual(parseChapterSortValue('1'), 1)
assert.strictEqual(parseChapterSortValue('2'), 2)
assert.strictEqual(parseChapterSortValue('10'), 10)
assert.strictEqual(parseChapterSortValue('10.5'), 10.5)
assert.strictEqual(parseChapterSortValue('11-12'), 11)
assert.strictEqual(parseChapterSortValue('ตอนที่ 3'), 3)
assert.strictEqual(parseChapterSortValue(2), 2)
assert.strictEqual(parseChapterSortValue('0'), 0)
assert.strictEqual(parseChapterSortValue(''), Number.POSITIVE_INFINITY)
assert.strictEqual(parseChapterSortValue(null), Number.POSITIVE_INFINITY)
assert.strictEqual(parseChapterSortValue(undefined), Number.POSITIVE_INFINITY)
assert.strictEqual(parseChapterSortValue('ตอนพิเศษ'), Number.POSITIVE_INFINITY)
assert.strictEqual(parseChapterSortValue(Number.NaN), Number.POSITIVE_INFINITY)
console.log('✓ Test 2 Passed: parseChapterSortValue handles integers, decimals, ranges, Thai labels, and empty/null')

const mangaList = [
  { mangaid: '101', manganame: 'กขค นักดาบ' },
  { mangaid: '102', manganame: 'Alpha Blade' },
  { mangaid: '103', manganame: 'ขบวนการสายฟ้า' },
]

function makeItem(id, mangaid, manganame, chapter, createdat, stage = 'translate') {
  const base = {
    queueid: id,
    mangaid,
    manganame,
    chapter,
    createdat,
    uploadstatus: 'เสร็จแล้ว',
    ocrstatus: 'เสร็จแล้ว',
    extractstatus: 'เสร็จแล้ว',
    translatestatus: 'รอเริ่ม',
    typesetstatus: 'รอเริ่ม',
    publishstatus: 'รอเริ่ม',
    poststatus: 'รอเริ่ม',
  }
  if (stage === 'publish') {
    base.translatestatus = 'เสร็จแล้ว'
    base.typesetstatus = 'เสร็จแล้ว'
  } else if (stage === 'post') {
    base.translatestatus = 'เสร็จแล้ว'
    base.typesetstatus = 'เสร็จแล้ว'
    base.publishstatus = 'เสร็จแล้ว'
  }
  return base
}

// Test 3: by_series groups by Thai/A-Z series name and sorts chapters numerically (not lexicographically)
const seriesItems = [
  makeItem('q1', '103', '', '1', '2026-12-01T10:00:00Z'),
  makeItem('q2', '101', '', '10', '2026-12-01T08:00:00Z'),
  makeItem('q3', '101', '', '2', '2026-12-02T08:00:00Z'),
  makeItem('q4', '101', '', '11-12', '2026-12-01T07:00:00Z'),
  makeItem('q5', '101', '', '1', '2026-12-05T08:00:00Z'),
  makeItem('q6', '101', '', '10.5', '2026-12-01T06:00:00Z'),
  makeItem('q7', '101', '', '3', '2026-12-04T08:00:00Z'),
  makeItem('q8', '102', '', '5', '2026-12-01T09:00:00Z'),
  makeItem('q9', '101', '', '2', '2026-12-01T05:00:00Z'), // tie-break on createdat ascending
]
const snapshotBeforeBySeries = seriesItems.map((x) => x.queueid)
const bySeriesSorted = sortQueueItems(seriesItems, 'by_series', mangaList, false)

assert.deepStrictEqual(
  seriesItems.map((x) => x.queueid),
  snapshotBeforeBySeries,
  'Original items array must not be mutated in by_series mode'
)

const expectedSeriesOrder = ['กขค นักดาบ', 'ขบวนการสายฟ้า', 'Alpha Blade'].sort((a, b) =>
  a.localeCompare(b, 'th', { sensitivity: 'base' })
)
const groupedNames = []
for (const item of bySeriesSorted) {
  const name = mangaList.find((m) => m.mangaid === item.mangaid).manganame
  if (groupedNames[groupedNames.length - 1] !== name) groupedNames.push(name)
}
assert.deepStrictEqual(groupedNames, expectedSeriesOrder, 'Series must be grouped and sorted by Thai locale')

const series101Order = bySeriesSorted.filter((x) => x.mangaid === '101')
assert.deepStrictEqual(
  series101Order.map((x) => x.queueid),
  ['q5', 'q9', 'q3', 'q7', 'q2', 'q6', 'q4'],
  'Chapters for same series must sort numerically (1, 2, 2, 3, 10, 10.5, 11-12) with createdat tie-break'
)
console.log('✓ Test 3 Passed: by_series groups Thai/A-Z and sorts chapters numerically with createdat tie-break')

// Test 4: timeline mode is FIFO oldest first, missing/invalid dates pushed to bottom
const timelineItems = [
  makeItem('t1', '103', '', '2', '2026-12-05T10:00:00Z'),
  makeItem('t2', '101', '', '1', ''), // missing date
  makeItem('t3', '102', '', '1', 'not-a-date'), // invalid date
  makeItem('t4', '101', '', '10', '2026-12-01T10:00:00Z'),
  makeItem('t5', '101', '', '2', '2026-12-01T10:00:00Z'), // same date & series -> chapter tie-break
  makeItem('t6', '103', '', '1', '2026-12-01T10:00:00Z'), // same date -> series tie-break
  makeItem('t7', '102', '', '3', '2026-12-03T10:00:00Z'),
  makeItem('t8', '101', '', '5', null), // null date
]
const snapshotBeforeTimeline = timelineItems.map((x) => x.queueid)
const timelineSorted = sortQueueItems(timelineItems, 'timeline', mangaList, false)

assert.deepStrictEqual(
  timelineItems.map((x) => x.queueid),
  snapshotBeforeTimeline,
  'Original items array must not be mutated in timeline mode'
)

assert.deepStrictEqual(
  timelineSorted.map((x) => x.queueid),
  ['t5', 't4', 't6', 't7', 't1', 't2', 't8', 't3'],
  'timeline mode must sort FIFO oldest first, tie-break by series then chapter, and push missing/invalid dates last'
)
console.log('✓ Test 4 Passed: timeline sorts FIFO oldest first and pushes missing/invalid dates to bottom')

// Test 5: pushPublishPostBottom works in BOTH modes and preserves inner sort order
const mixedStepItems = [
  makeItem('p1', '101', '', '1', '2026-12-01T08:00:00Z', 'publish'),
  makeItem('p2', '101', '', '5', '2026-12-03T08:00:00Z', 'translate'),
  makeItem('p3', '103', '', '2', '2026-12-02T08:00:00Z', 'post'),
  makeItem('p4', '101', '', '2', '2026-12-04T08:00:00Z', 'translate'),
  makeItem('p5', '101', '', '3', '2026-12-01T09:00:00Z', 'post'),
]

const bySeriesPushed = sortQueueItems(mixedStepItems, 'by_series', mangaList, true)
assert.deepStrictEqual(
  bySeriesPushed.map((x) => x.queueid),
  ['p4', 'p2', 'p1', 'p5', 'p3'],
  'pushPublishPostBottom=true in by_series pushes publish/post to bottom while preserving inner order'
)

const bySeriesNotPushed = sortQueueItems(mixedStepItems, 'by_series', mangaList, false)
assert.deepStrictEqual(
  bySeriesNotPushed.map((x) => x.queueid),
  ['p1', 'p4', 'p5', 'p2', 'p3'],
  'pushPublishPostBottom=false in by_series must not separate publish/post'
)

const timelinePushed = sortQueueItems(mixedStepItems, 'timeline', mangaList, true)
assert.deepStrictEqual(
  timelinePushed.map((x) => x.queueid),
  ['p2', 'p4', 'p1', 'p5', 'p3'],
  'pushPublishPostBottom=true in timeline pushes publish/post to bottom while preserving FIFO order'
)

const timelineNotPushed = sortQueueItems(mixedStepItems, 'timeline', mangaList, false)
assert.deepStrictEqual(
  timelineNotPushed.map((x) => x.queueid),
  ['p1', 'p5', 'p3', 'p2', 'p4'],
  'pushPublishPostBottom=false in timeline must not separate publish/post'
)
console.log('✓ Test 5 Passed: pushPublishPostBottom correctly toggles bucketing in both modes')

console.log('\n>>> ALL 5 QUEUE SORT MODE TEST GROUPS PASSED 100%! <<<\n')
