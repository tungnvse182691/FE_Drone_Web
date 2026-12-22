import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const file = new URL('../src/api/services/publicationAcceptance.ts', import.meta.url)
const code = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText
const confirmed = { projectId: 'p', defectId: 'd', state: 'CONFIRMED', flowVersion: 3,
  authorityMode: 'PROJECT_POLICY', latestReviewId: 'review', latestSubmissionId: 'submission', confirmedAt: '2026-12-23' }

function check(points, items = []) {
  const exports = {}
  const repairWorkflowService = { defectProfiles: async () => new Map([['d', [{ items }]]]) }
  new Function('exports', 'require', code)(exports, () => ({ repairWorkflowService, unifiedField: { points } }))
  return exports.readPublicationAcceptance('p', 'd', new AbortController().signal)
}

test('PM confirmation without package is found across pages despite an older recorded point', async () => {
  assert.equal(await check(async (project, params, signal) => {
    assert.equal(project, 'p')
    assert.equal(params.state, 'CONFIRMED')
    assert.equal(params.flowVersion, 3)
    assert.ok(signal instanceof AbortSignal)
    return params.cursor ? { items: [confirmed] } : { items: [{ ...confirmed, state: 'RECORDED' }], nextCursor: 'next' }
  }), true)
})

test('unrelated or incomplete field results cannot authorize acceptance', async () => {
  for (const change of [{ projectId: 'other' }, { defectId: 'other' }, { flowVersion: 2 },
    { authorityMode: 'other' }, { state: 'PENDING_REVIEW' }, { confirmedAt: null },
    { latestReviewId: null }, { latestSubmissionId: null }]) {
    assert.equal(await check(async () => ({ items: [{ ...confirmed, ...change }] })), false)
  }
})

test('a field confirmation cannot override an unfinished package item', async () => {
  const unexpected = () => assert.fail('unexpected field lookup')
  assert.equal(await check(unexpected, [{ state: 'Confirmed' }, { state: 'Assigned' }]), false)
  assert.equal(await check(unexpected, [{ state: 'Confirmed' }, { state: 'Cancelled' }]), true)
})

test('failed or looping readers never return a positive result', async () => {
  await assert.rejects(check(async () => { throw Error('403') }), /403/)
  await assert.rejects(check(async () => ({ items: [], nextCursor: 'same' })), /trang tiếp theo/)
  assert.equal(await check(async () => ({ items: [] })), false)
})
