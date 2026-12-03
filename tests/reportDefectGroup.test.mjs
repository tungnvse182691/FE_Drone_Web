import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/reportDefectGroup.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
const fixture = `
const { useAuthStore, RoleCode, aiApiErrorText, caseReportService, reportKeepNewCommands, surveyService, sessionStorage } =
  globalThis.reportGroupFixture
`
const storage = new Map()
const decisions = new Map()
const references = new Map()
const reads = [], writes = [], retries = []
const pending = new Set()
const decision = (sourceId, defectId = 'target') => ({
  id: sourceId, sourceKind: 'REPORT', sourceId, decision: sourceId === 'primary' ? 'KEEP_NEW' : 'LINK_EXISTING', defectId,
})
globalThis.reportGroupFixture = {
  useAuthStore: { getState: () => ({ authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }) },
  RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER' },
  aiApiErrorText: error => error.message,
  sessionStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
  caseReportService: { read: async () => ['primary', 'first', 'second', 'other'].map(reportId => ({ reportId })) },
  reportKeepNewCommands: { pending: () => false, reference: (_, id) => references.get(id) ?? null, recordReference: () => {} },
  surveyService: {
    async getCurrentCandidateDecision(project, kind, id) {
      assert.deepEqual([project, kind], ['project', 'REPORT'])
      reads.push(id)
      const result = decisions.get(id)
      if (result instanceof Error) throw result
      return result ?? null
    },
    hasPendingCandidate: (_, id) => pending.has(id),
    async resumeCandidate(project, kind, id, expected) {
      retries.push([project, kind, id, expected])
      return decision(id)
    },
    getCandidateMatches: async () => ({ source: { version: 'source-version' }, geometryVersion: 'geometry-version' }),
    getDefectById: async () => ({ defect: { id: 'target', projectId: 'project', version: 'target-version' } }),
    async decideCandidate(_, payload) { writes.push(payload); return decision(payload.sourceId) },
  },
}
const { linkReportSources, readReportDefectGroup, reportDefectGroupKey, saveReportDefectGroup } =
  await import('data:text/javascript;base64,' + Buffer.from(fixture + code).toString('base64'))
const key = reportDefectGroupKey('project', 'case', 'primary')
const run = () => linkReportSources('project', 'case', 'primary', 'target')
function reset(linked = ['first']) {
  storage.clear(); decisions.clear(); pending.clear(); references.clear()
  reads.length = writes.length = retries.length = 0
  decisions.set('primary', decision('primary'))
  saveReportDefectGroup(key, { reportIds: ['first', 'second'], kind: 'KEEP_NEW', reason: 'Cùng hư hỏng', targetId: 'target', linked, errors: {} })
}

test('rechecks all selected sources and never overwrites a journaled source now decided elsewhere', async () => {
  reset(['first', 'second'])
  decisions.set('first', decision('first', 'other-target'))
  decisions.set('second', decision('second'))
  pending.add('first')
  const result = await run()
  assert.deepEqual(reads, ['primary', 'first', 'second'])
  assert.deepEqual(result.linked, ['primary', 'second'])
  assert.match(result.errors.first, /Xung đột/)
  assert.deepEqual(writes, [])
  assert.deepEqual(retries, [])
})

test('an undecided or unreadable source previously confirmed by the journal is not counted or rewritten', async () => {
  reset(['first', 'second'])
  decisions.set('second', new Error('Network Error'))
  const result = await run()
  assert.deepEqual(result.linked, ['primary'])
  assert.match(result.errors.first, /Xung đột/)
  assert.equal(result.errors.second, 'Network Error')
  assert.deepEqual(writes, [])
  assert.deepEqual(readReportDefectGroup(key).linked, ['first', 'second'])
})

test('continues a pending link through the existing retry and only writes sources still undecided', async () => {
  reset()
  decisions.set('first', decision('first'))
  pending.add('second')
  assert.deepEqual((await run()).linked, ['primary', 'first', 'second'])
  assert.deepEqual(retries, [['project', 'REPORT', 'second', { targetDefectId: 'target', reason: 'Cùng hư hỏng' }]])
  assert.deepEqual(writes, [])

  reset()
  decisions.set('first', decision('first'))
  assert.deepEqual((await run()).linked, ['primary', 'first', 'second'])
  assert.deepEqual(writes.map(({ sourceId, targetDefectId, targetVersion }) => [sourceId, targetDefectId, targetVersion]),
    [['second', 'target', 'target-version']])
})

test('a changed primary decision prevents writes but still checks decisions for the open group', async () => {
  reset()
  decisions.set('primary', { ...decision('primary', null), decision: 'REJECT' })
  decisions.set('first', decision('first'))
  const result = await run()
  assert.deepEqual(reads, ['primary', 'first', 'second'])
  assert.deepEqual(result.linked, ['first'])
  assert.match(result.errors.primary, /Xung đột/)
  assert.deepEqual(writes, [])
})

test('a matching defect from the wrong source cannot confirm a link', async () => {
  reset()
  decisions.set('first', decision('other'))
  decisions.set('second', decision('second'))
  const result = await run()
  assert.deepEqual(result.linked, ['primary', 'second'])
  assert.match(result.errors.first, /Xung đột/)
  assert.deepEqual(writes, [])
})

test('recovery preserves the original KEEP_NEW target and verifies it against the current primary', async () => {
  reset([])
  saveReportDefectGroup(key, { ...readReportDefectGroup(key), targetId: undefined })
  references.set('primary', { commandKey: 'keep-new-key', defectId: 'target', decisionId: 'old' })
  decisions.set('primary', decision('primary', 'different-target'))
  const retry = () => linkReportSources('project', 'case', 'primary')
  assert.match((await retry()).errors.primary, /Xung đột/)
  assert.deepEqual(writes, [])
  assert.equal(readReportDefectGroup(key).targetId, 'target')
  decisions.set('primary', decision('primary'))
  assert.deepEqual((await retry()).linked, ['primary', 'first', 'second'])
  assert.deepEqual(writes.map(body => body.targetDefectId), ['target', 'target'])
})
