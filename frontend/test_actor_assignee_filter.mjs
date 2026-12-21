import assert from 'assert'
import {
  ACTOR_ROLE_OPTIONS,
  getActorRoleShortLabel,
  resolveActorAssigneeFilter,
  resolveActorRoleStepFilter,
} from './src/lib/utils.ts'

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

console.log('--- TEST SUITE: Actor Role Step Filter & Short Label ---')

// Test 7: ACTOR_ROLE_OPTIONS contains all expected options
assert.strictEqual(ACTOR_ROLE_OPTIONS.length, 8)
assert.deepStrictEqual(
  ACTOR_ROLE_OPTIONS.map((o) => ({ value: o.value, step: o.step })),
  [
    { value: '', step: 'all' },
    { value: 'Raw Provider/Uploader', step: 'upload' },
    { value: 'Cleaner/Draft', step: 'extract' },
    { value: 'Translator', step: 'translate' },
    { value: 'Editor/Typesetter', step: 'typeset' },
    { value: 'Publisher', step: 'publish' },
    { value: 'Poster', step: 'post' },
    { value: 'Multi-role', step: 'all' },
  ]
)
console.log('✓ Test 7 Passed: ACTOR_ROLE_OPTIONS contains all expected roles and steps')

// Test 8: All 7 standard roles + Multi-role map to expected stepFilter
assert.strictEqual(resolveActorRoleStepFilter('Raw Provider/Uploader'), 'upload')
assert.strictEqual(resolveActorRoleStepFilter('Cleaner/Draft'), 'extract')
assert.strictEqual(resolveActorRoleStepFilter('Translator'), 'translate')
assert.strictEqual(resolveActorRoleStepFilter('Editor/Typesetter'), 'typeset')
assert.strictEqual(resolveActorRoleStepFilter('Publisher'), 'publish')
assert.strictEqual(resolveActorRoleStepFilter('Poster'), 'post')
assert.strictEqual(resolveActorRoleStepFilter('Multi-role'), 'all')
console.log('✓ Test 8 Passed: all standard roles and Multi-role map to expected steps')

// Test 9: Aliases, case-insensitivity, and whitespace trimming
assert.strictEqual(resolveActorRoleStepFilter('  TRANSLATOR  '), 'translate')
assert.strictEqual(resolveActorRoleStepFilter('translate'), 'translate')
assert.strictEqual(resolveActorRoleStepFilter('  typesetter\t'), 'typeset')
assert.strictEqual(resolveActorRoleStepFilter('Editor'), 'typeset')
assert.strictEqual(resolveActorRoleStepFilter('typeset'), 'typeset')
assert.strictEqual(resolveActorRoleStepFilter('uploader'), 'upload')
assert.strictEqual(resolveActorRoleStepFilter('Raw Provider'), 'upload')
assert.strictEqual(resolveActorRoleStepFilter('UPLOAD'), 'upload')
assert.strictEqual(resolveActorRoleStepFilter('Extractor/Draft'), 'extract')
assert.strictEqual(resolveActorRoleStepFilter('cleaner'), 'extract')
assert.strictEqual(resolveActorRoleStepFilter('extractor'), 'extract')
assert.strictEqual(resolveActorRoleStepFilter('extract'), 'extract')
assert.strictEqual(resolveActorRoleStepFilter('  Publish  '), 'publish')
assert.strictEqual(resolveActorRoleStepFilter('POST'), 'post')
assert.strictEqual(resolveActorRoleStepFilter('  multi-role '), 'all')
console.log('✓ Test 9 Passed: aliases, case variants, and whitespace trimming resolve correctly')

// Test 10: Empty, null, undefined, and unknown roles fall back to "all"
assert.strictEqual(resolveActorRoleStepFilter(''), 'all')
assert.strictEqual(resolveActorRoleStepFilter('   '), 'all')
assert.strictEqual(resolveActorRoleStepFilter(null), 'all')
assert.strictEqual(resolveActorRoleStepFilter(undefined), 'all')
assert.strictEqual(resolveActorRoleStepFilter('Unknown Role'), 'all')
console.log('✓ Test 10 Passed: empty, null, undefined, and unknown roles return "all"')

// Test 11: getActorRoleShortLabel returns matching short labels or ""
assert.strictEqual(getActorRoleShortLabel('Raw Provider/Uploader'), 'อัป Raw')
assert.strictEqual(getActorRoleShortLabel('Cleaner/Draft'), 'QC ดึงคำ')
assert.strictEqual(getActorRoleShortLabel('Translator'), 'แปล')
assert.strictEqual(getActorRoleShortLabel('Editor/Typesetter'), 'ลงคำ')
assert.strictEqual(getActorRoleShortLabel('Publisher'), 'Publish')
assert.strictEqual(getActorRoleShortLabel('Poster'), 'โพสต์')
assert.strictEqual(getActorRoleShortLabel('Multi-role'), 'Multi-role')
assert.strictEqual(getActorRoleShortLabel('  translator  '), 'แปล')
assert.strictEqual(getActorRoleShortLabel('extractor/draft'), 'QC ดึงคำ')
assert.strictEqual(getActorRoleShortLabel('typesetter'), 'ลงคำ')
assert.strictEqual(getActorRoleShortLabel(''), '')
assert.strictEqual(getActorRoleShortLabel('   '), '')
assert.strictEqual(getActorRoleShortLabel(null), '')
assert.strictEqual(getActorRoleShortLabel(undefined), '')
assert.strictEqual(getActorRoleShortLabel('Unknown Role'), '')
console.log('✓ Test 11 Passed: getActorRoleShortLabel returns expected labels')

console.log('\n>>> ALL ACTOR ROLE STEP FILTER TEST GROUPS PASSED 100%! <<<\n')
