import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/repairService.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import\s+[\s\S]*?from ['"][^'"\n]+['"]\r?\n/gm, ''), { loader: 'ts', format: 'cjs' })
const facts = { projectId: 'project', detectionId: 'e9372f99', datasetVersionId: 'dataset' }
const accepted = { id: 'decision', sourceKind: 'AI_DETECTION', sourceId: facts.detectionId, defectId: 'defect', decision: 'KEEP_NEW' }
function fixture({ decision = accepted, candidate = facts, dataset = { id: 'dataset', projectId: 'project', dataVersionId: 'dataset', surveyId: 'survey' }, error } = {}) {
  const calls = []
  const surveyService = {
    async getAiCandidateFacts(project, detection) { calls.push(['facts', project, detection]); return candidate },
    async getCurrentCandidateDecision(...args) { calls.push(['current', ...args]); if (error) throw error; return decision },
    async getCandidateDecision(...args) { calls.push(['byId', ...args]); if (error) throw error; return decision },
  }
  const apiClient = { async get(path) { calls.push(['dataset', path]); return { data: dataset } } }
  const mod = { exports: {} }
  new Function('module', 'apiClient', 'surveyService', 'useAuthStore', 'aiApiErrorText', code)(mod, apiClient, surveyService, {}, (e, path) => `${path}: ${e.message}`)
  return { calls, resolve: supplied => mod.exports.repairService.surveyIdForRepairDetection('project', 'defect', facts.detectionId, supplied) }
}
for (const decision of ['KEEP_NEW', 'LINK_EXISTING']) {
  for (const flow of ['Normal', 'Fast Track']) {
    test(`${flow}: missing disposition uses current ${decision} matching the AI source and Defect`, async () => {
      const f = fixture({ decision: { ...accepted, decision } })
      assert.equal(await f.resolve(flow === 'Fast Track' ? facts : undefined), 'survey')
      assert.deepEqual(f.calls, [...(flow === 'Normal' ? [['facts', 'project', facts.detectionId]] : []), ['current', 'project', 'AI_DETECTION', facts.detectionId], ['dataset', '/datasets/dataset']])
    })
  }
}
test('explicit disposition still uses and verifies the exact decision ID', async () => {
  const f = fixture()
  assert.equal(await f.resolve({ ...facts, disposition: { decisionId: 'decision' } }), 'survey')
  assert.deepEqual(f.calls, [['byId', 'project', 'decision'], ['dataset', '/datasets/dataset']])
  await assert.rejects(f.resolve({ ...facts, disposition: { decisionId: 'other' } }), /không khớp Defect/)
})
for (const decision of [null, { ...accepted, decision: 'REJECT' }, { ...accepted, defectId: 'other' }, { ...accepted, sourceId: 'other' }, { ...accepted, sourceKind: 'REPORT' }]) {
  test(`unverified current decision is blocked: ${JSON.stringify(decision)}`, async () => {
    const f = fixture({ decision })
    await assert.rejects(f.resolve(facts), /chưa có quyết định|không khớp Defect/)
    assert.ok(!f.calls.some(call => call[0] === 'dataset'))
  })
}
test('current decision API failure is surfaced without reading dataset', async () => {
  const f = fixture({ error: new Error('403 forbidden') })
  await assert.rejects(f.resolve(facts), /GET \/projects\/project\/candidate-decisions.*403 forbidden/)
  assert.ok(!f.calls.some(call => call[0] === 'dataset'))
})
for (const dataset of [{ id: 'other' }, { id: 'dataset', projectId: 'other', dataVersionId: 'dataset' }, { id: 'dataset', projectId: 'project', dataVersionId: 'other' }, { id: 'dataset', projectId: 'project', dataVersionId: 'dataset' }]) {
  test(`verified decision does not bypass dataset/survey guards: ${JSON.stringify(dataset)}`, async () => {
    await assert.rejects(fixture({ dataset }).resolve(facts), /Dataset không khớp|không trả surveyId/)
  })
}
