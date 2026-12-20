import assert from 'assert'
import { resolveActorAssigneeFilter } from './src/lib/utils.ts'

console.log('--- TEST SUITE: Actor Assignee Filter ---')

const sampleTeam = [
  { name: 'Alice', status: 'Active' },
  { name: '  Bob Smith  ', status: 'Active' },
  { name: 'Eve', status: ' Active ' },
  { name: 'Charlie', status: 'Inactive' },
  { name: 'Dana', status: '' },
  { name: '', status: 'Active' },
  { name: 'alice', status: 'Active' },
]

// Test 1: Exact match returns canonical active member name
assert.strictEqual(resolveActorAssigneeFilter('Alice', sampleTeam), 'Alice')
console.log('✓ Test 1 Passed: exact match returns canonical active member name')

// Test 2: Case-insensitive + whitespace-trimmed match returns exact canonical m.name (matching assigneeOptions)
assert.strictEqual(resolveActorAssigneeFilter('  aLiCe  ', sampleTeam), 'Alice')
assert.strictEqual(resolveActorAssigneeFilter('bob smith', sampleTeam), '  Bob Smith  ')
assert.strictEqual(resolveActorAssigneeFilter('  BOB SMITH\t', sampleTeam), '  Bob Smith  ')
console.log('✓ Test 2 Passed: case-insensitive and whitespace-trimmed match returns exact canonical m.name')

// Test 3: Inactive / non-exact "Active" status is ignored and returns "all"
assert.strictEqual(resolveActorAssigneeFilter('Charlie', sampleTeam), 'all')
assert.strictEqual(resolveActorAssigneeFilter('charlie', sampleTeam), 'all')
assert.strictEqual(resolveActorAssigneeFilter('Dana', sampleTeam), 'all')
assert.strictEqual(resolveActorAssigneeFilter('Eve', sampleTeam), 'all')
console.log('✓ Test 3 Passed: inactive or non-exact "Active" status members return "all"')

// Test 4: Empty, whitespace, null, or undefined actor returns "all"
assert.strictEqual(resolveActorAssigneeFilter('', sampleTeam), 'all')
assert.strictEqual(resolveActorAssigneeFilter('   ', sampleTeam), 'all')
assert.strictEqual(resolveActorAssigneeFilter(null, sampleTeam), 'all')
assert.strictEqual(resolveActorAssigneeFilter(undefined, sampleTeam), 'all')
console.log('✓ Test 4 Passed: empty, whitespace, null, and undefined actor return "all"')

// Test 5: Empty, null, or undefined teamList returns "all"
assert.strictEqual(resolveActorAssigneeFilter('Alice', []), 'all')
assert.strictEqual(resolveActorAssigneeFilter('Alice', null), 'all')
assert.strictEqual(resolveActorAssigneeFilter('Alice', undefined), 'all')
console.log('✓ Test 5 Passed: empty, null, and undefined teamList return "all"')

// Test 6: Unmatched actor returns "all"
assert.strictEqual(resolveActorAssigneeFilter('Unknown User', sampleTeam), 'all')
console.log('✓ Test 6 Passed: unmatched actor returns "all"')

console.log('\n>>> ALL 6 ACTOR ASSIGNEE FILTER TEST GROUPS PASSED 100%! <<<\n')
