import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/surveyService.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
const fixture = `
const SEVERITY_LABEL = {}
const apiClient = { get: (...args) => globalThis.readCurrentCandidate(...args) }
`
const { surveyService } = await import('data:text/javascript;base64,' + Buffer.from(fixture + code).toString('base64'))
const undecided = { status: 'UNDECIDED', sourceKind: 'REPORT', sourceId: 'report' }

test('only explicit UNDECIDED unlocks a source without a decision', async () => {
  const { signal } = new AbortController()
  globalThis.readCurrentCandidate = async (path, options) => {
    assert.equal(path, '/projects/project/candidate-decisions')
    assert.deepEqual(options, { params: { sourceKind: 'REPORT', sourceId: 'report' }, signal })
    return { data: undecided }
  }
  assert.equal(await surveyService.getCurrentCandidateDecision('project', 'REPORT', 'report', signal), null)
})

test('missing, forbidden and failed reads keep the source unresolved', async () => {
  for (const status of [401, 403, 404, 503, undefined]) {
    const failure = Object.assign(new Error('GET failed'), { response: status && { status } })
    globalThis.readCurrentCandidate = async () => { throw failure }
    await assert.rejects(surveyService.getCurrentCandidateDecision('project', 'REPORT', 'report'), error => error === failure)
  }
})

test('rejects a mismatched source and preserves rejection reason for the correct source', async () => {
  const decided = { ...undecided, status: 'DECIDED', sourceId: 'another-report', decisionId: 'decision', decision: 'REJECT',
    reason: 'Ảnh không thể hiện hư hỏng', defectId: null, version: 'version' }
  globalThis.readCurrentCandidate = async () => ({ data: decided })
  await assert.rejects(surveyService.getCurrentCandidateDecision('project', 'REPORT', 'report'), /khớp/)
  const result = await surveyService.getCurrentCandidateDecision('project', 'REPORT', 'another-report')
  assert.deepEqual([result.id, result.defectId, result.reason], ['decision', null, decided.reason])
})
