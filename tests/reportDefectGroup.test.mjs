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
let members
let keepPending
let failure
const keepWrites = []
const target = { id: 'target', projectId: 'project', version: 'target-version' }
const decision = (sourceId, defectId = 'target') => ({
  id: sourceId, sourceKind: 'REPORT', sourceId, decision: sourceId === 'primary' ? 'KEEP_NEW' : 'LINK_EXISTING', defectId,
})
globalThis.reportGroupFixture = {
  useAuthStore: { getState: () => ({ authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }) },
  RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER' },
  aiApiErrorText: error => error.message,
  sessionStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
  caseReportService: { read: async () => members.map(reportId => ({ reportId })) },
  reportKeepNewCommands: {
    pending: (_, id) => id === 'primary' ? keepPending : null,
    reference: (_, id) => references.get(id) ?? null, recordReference: () => {},
    readDecisionDefect: async (_, value) => ({ decision: value, defect: target }),
    async run(_, body, beforeWrite) {
      await beforeWrite()
      keepWrites.push(body)
      keepPending = null
      decisions.set('primary', decision('primary'))
      return { decision: decisions.get('primary'), defect: target }
    },
  },
  surveyService: {
    async getCurrentCandidateDecision(project, kind, id) {
      assert.deepEqual([project, kind], ['project', 'REPORT'])
      reads.push(id)
      const result = decisions.get(id)
      if (result instanceof Error) throw result
      return result ?? null
    },
    hasPendingCandidate: (_, id) => pending.has(id),
    async resumeCandidate(project, kind, id, expected, beforeWrite) {
      await beforeWrite()
      retries.push([project, kind, id, expected])
      return decision(id)
    },
    getCandidateMatches: async () => ({ source: { version: 'source-version' }, geometryVersion: 'geometry-version' }),
    getDefectById: async () => ({ defect: { id: 'target', projectId: 'project', version: 'target-version' } }),
    async decideCandidate(_, payload, resume, beforeWrite) {
      await beforeWrite()
      writes.push(payload)
      failure?.(payload.sourceId)
      const result = { ...decision(payload.sourceId), decision: payload.decision }
      decisions.set(payload.sourceId, result)
      return result
    },
  },
}
const { linkReportSources, readReportDefectGroup, reportDefectGroupKey, saveReportDefectGroup } =
  await import('data:text/javascript;base64,' + Buffer.from(fixture + code).toString('base64'))
const key = reportDefectGroupKey('project', 'case', 'primary')
const run = () => linkReportSources('project', 'case', 'primary', 'target')
function reset(linked = ['first']) {
  storage.clear(); decisions.clear(); pending.clear(); references.clear()
  members = ['primary', 'first', 'second', 'other']
  keepPending = null; failure = null; keepWrites.length = 0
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
  assert.deepEqual(readReportDefectGroup(key).linked, ['first', 'second', 'primary'])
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

test('returns the exact current decisions for the source and linked members for immediate readback', async () => {
  reset([])
  decisions.set('first', decision('first'))
  decisions.set('second', decision('second', 'different-target'))
  const result = await run()
  assert.deepEqual(result.decisions, { primary: decision('primary'), first: decision('first') })
  assert.deepEqual(writes, [])
})

test('reopening a group inspects related sources without replaying or creating commands', async () => {
  reset([])
  decisions.set('first', decision('first'))
  pending.add('first')
  const result = await linkReportSources('project', 'case', 'primary', undefined, {
    members: ['primary', 'first', 'second'], signal: new AbortController().signal,
  })
  assert.deepEqual(reads, ['primary', 'first', 'second'])
  assert.deepEqual(result.linked, ['primary', 'first'])
  assert.equal(result.pending, true)
  assert.deepEqual(writes, [])
  assert.deepEqual(retries, [])
  assert.deepEqual(readReportDefectGroup(key).linked, [])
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

test('explicit recovery of a lost KEEP_NEW response keeps a single primary and links only frozen members', async () => {
  reset([])
  const plan = readReportDefectGroup(key)
  saveReportDefectGroup(key, { ...plan, targetId: undefined })
  decisions.delete('primary')
  keepPending = { key: 'initial-key', body: { sourceId: 'primary', reason: plan.reason } }
  const inspection = await linkReportSources('project', 'case', 'primary', undefined,
    { members, signal: new AbortController().signal })
  assert.equal(inspection.pending, true)
  assert.deepEqual(keepWrites, [])
  const result = await linkReportSources('project', 'case', 'primary')
  assert.equal(keepWrites.length, 1)
  assert.deepEqual(result.linked, ['primary', 'first', 'second'])
  assert.deepEqual(writes.map(body => [body.sourceId, body.targetDefectId]), [['first', 'target'], ['second', 'target']])
})

test('a group LINK_EXISTING records an existing target once per eligible source', async () => {
  reset([])
  saveReportDefectGroup(key, { ...readReportDefectGroup(key), kind: 'LINK_EXISTING' })
  decisions.delete('primary')
  const result = await run()
  assert.equal(result.targetId, 'target')
  assert.deepEqual(writes.map(body => [body.sourceId, body.decision, body.targetDefectId]),
    ['primary', 'first', 'second'].map(id => [id, 'LINK_EXISTING', 'target']))
})

test('per-write membership checks protect a detached source and preserve partial results', async () => {
  reset([])
  failure = id => {
    if (id === 'first') {
      members = ['primary', 'first', 'other', 'late-arrival']
      throw new Error('Đã từ chối nguồn này.')
    }
  }
  const result = await run()
  assert.deepEqual(result.linked, ['primary'])
  assert.match(result.errors.first, /Đã từ chối/)
  assert.match(result.errors.second, /đã rời hồ sơ/)
  assert.deepEqual(writes.map(body => body.sourceId), ['first'])
})

test('the group writer serializes duplicate actions', async () => {
  reset([])
  const inFlight = run()
  await assert.rejects(run(), /Đang xử lý/)
  assert.deepEqual((await inFlight).linked, ['primary', 'first', 'second'])
})
