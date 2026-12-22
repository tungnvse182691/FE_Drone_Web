import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const requests = []
const responses = new Map()
const decisions = new Map()
const caseReports = new Map()
const journal = new Map()
const writes = []
const report = (id, caseId, evidence = []) => ({
  sourceKind: 'REPORT', sourceId: id, reportId: id, caseId, evidence,
})
const ai = { sourceKind: 'AI_DETECTION', sourceId: 'detection', detectionId: 'detection' }
const current = (source, decision, defectId = 'defect') => ({
  sourceKind: source.sourceKind, sourceId: source.sourceId, decision, defectId,
})
globalThis.fieldSourceFixture = {
  apiClient: {
    async get(path, config) {
      const request = path + (config?.params?.cursor ? '?' + config.params.cursor : '')
      requests.push(request)
      assert.ok(responses.has(request), 'Unexpected GET ' + request)
      const data = responses.get(request)
      if (data instanceof Error) throw data
      return { data }
    },
    async post(path, body, config) {
      writes.push({ path, body, headers: config.headers })
      return { data: { id: 'receipt', taskId: 'task', fileId: body.fileId, sourceKind: body.sourceKind, fileChecksum: body.expectedChecksum, reason: body.reason, occurredAt: '2026-12-04T00:00:00Z' } }
    },
  },
  useAuthStore: { getState: () => ({ authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }) },
  RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER' },
  sessionStorage: { length: 0, getItem: key => journal.get(key) ?? null, setItem: (key, value) => journal.set(key, value), removeItem: key => journal.delete(key) },
  reportKeepNewCommands: { references: () => [], read: async () => assert.fail('Read a stored reference') },
  workflowCollection: async () => assert.fail('Scanned project survey tasks'),
  surveyService: {
    async getCurrentCandidateDecision(project, kind, id) {
      assert.equal(project, 'project')
      requests.push(kind + ':' + id)
      return decisions.get(id) ?? null
    },
    async getAiCandidateFacts(projectId, detectionId) {
      assert.deepEqual([projectId, detectionId], ['project', 'detection'])
      requests.push('ai-candidate')
      return { projectId, detectionId, datasetVersionId: 'dataset' }
    },
  },
  fieldTaskReadService: {
    async detail(projectId, taskId) {
      assert.deepEqual([projectId, taskId], ['project', 'task'])
      return { defectId: 'defect', status: 'ASSIGNED', version: 'task-version' }
    },
  },
  caseReportService: {
    async image() { return new Blob(['report image']) },
    async read(caseId) {
      requests.push('case:' + caseId)
      assert.ok(caseReports.has(caseId), 'Unexpected Case ' + caseId)
      return caseReports.get(caseId)
    },
  },
}

async function loadService(name) {
  const text = await readFile(new URL('../src/api/services/' + name + '.ts', import.meta.url), 'utf8')
  const { code } = await transform(text.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
  const sourceImports = name === 'defectSourcesService' ? '' : ', defectEvidencePath, defectSourcesService'
  const fixture = 'const { apiClient, useAuthStore, RoleCode, sessionStorage, reportKeepNewCommands, workflowCollection, surveyService, fieldTaskReadService, caseReportService' + sourceImports + ' } = globalThis.fieldSourceFixture\n'
  return import('data:text/javascript;base64,' + Buffer.from(fixture + code).toString('base64'))
}
Object.assign(globalThis.fieldSourceFixture, await loadService('defectSourcesService'))
const { fieldCreateCommands } = await loadService('fieldCreateCommands')
const { fieldEvidenceReuseCommands } = await loadService('fieldEvidenceReuseCommands')
const path = '/projects/project/defects/defect/sources'
const page = (items, nextCursor) => ({ defectId: 'defect', location: {}, items, measurementEvidence: [], nextCursor })
const resolveSource = () => fieldCreateCommands.source('project', 'defect')
const reuseSources = () => fieldEvidenceReuseCommands.sources('project', 'task')

function reset() {
  requests.length = 0
  decisions.clear()
  responses.clear()
  caseReports.clear()
  journal.clear()
  writes.length = 0
}

test('resolves REPORT KEEP_NEW after signing in with empty storage, across source pages', async () => {
  reset()
  const linked = report('linked', 'case')
  const creator = report('creator', 'case')
  responses.set(path, page([linked], 'next'))
  responses.set(path + '?next', page([creator, ai]))
  decisions.set('linked', current(linked, 'LINK_EXISTING'))
  decisions.set('creator', current(creator, 'KEEP_NEW'))
  decisions.set('detection', current(ai, 'LINK_EXISTING'))
  assert.deepEqual(await resolveSource(), { sourceKind: 'REPORTER' })
  assert.deepEqual(requests, [path, path + '?next', 'REPORT:linked', 'REPORT:creator', 'AI_DETECTION:detection'])
})

test('reads only the creating detection and its dataset to get the actual SurveyId', async () => {
  reset()
  const linked = report('linked', 'case')
  responses.set(path, page([linked, ai]))
  responses.set('/datasets/dataset', { id: 'dataset', dataVersionId: 'dataset', projectId: 'project', surveyId: 'survey', surveyTaskId: 'task' })
  decisions.set('linked', current(linked, 'LINK_EXISTING'))
  decisions.set('detection', current(ai, 'KEEP_NEW'))
  assert.deepEqual(await resolveSource(), { sourceKind: 'SURVEY', surveyId: 'survey' })
  assert.deepEqual(requests, [path, 'REPORT:linked', 'AI_DETECTION:detection', 'ai-candidate', '/datasets/dataset'])
  responses.set('/datasets/dataset', { id: 'dataset', dataVersionId: 'dataset', projectId: 'project', surveyTaskId: 'task' })
  await assert.rejects(resolveSource(), /surveyId/i)
})

test('requires a current Crew KEEP_NEW source to create native FIELD from that source', async () => {
  reset()
  const crewSource = { sourceKind: 'FIELD_OBSERVATION', sourceId: 'observation' }
  responses.set(path, page([crewSource]))
  const observation = '/projects/project/field-observations/observation'
  responses.set(observation, { id: 'observation', projectId: 'project', state: 'KEEP_NEW', defectId: 'defect' })
  assert.deepEqual(await resolveSource(), { sourceKind: 'FIELD_OBSERVATION', fieldDiscoveryId: 'observation' })
  responses.set(observation, { id: 'observation', projectId: 'project', state: 'LINK_EXISTING', defectId: 'defect' })
  await assert.rejects(resolveSource(), /nguồn KEEP_NEW/)
})

test('rejects ambiguous KEEP_NEW and a source whose decision now targets another Defect', async () => {
  reset()
  const creator = report('creator', 'case')
  responses.set(path, page([creator, ai]))
  decisions.set('creator', current(creator, 'KEEP_NEW'))
  decisions.set('detection', current(ai, 'KEEP_NEW'))
  await assert.rejects(resolveSource(), /nhiều nguồn KEEP_NEW/)
  decisions.set('creator', current(creator, 'LINK_EXISTING', 'another-defect'))
  await assert.rejects(resolveSource(), /không còn liên kết/)
  assert.ok(!requests.includes('ai-candidate'))
})

test('distinguishes a successful empty list from HTTP authorization and pagination failures', async () => {
  reset()
  responses.set(path, page([]))
  await assert.rejects(resolveSource(), /nguồn KEEP_NEW/)
  assert.deepEqual(await reuseSources(), [])
  const forbidden = Object.assign(new Error('Forbidden'), { response: { status: 403 } })
  responses.set(path, forbidden)
  await assert.rejects(resolveSource(), error => error === forbidden)
  await assert.rejects(reuseSources(), error => error === forbidden)
  responses.set(path, page([], 'next'))
  responses.set(path + '?next', page([], 'next'))
  await assert.rejects(reuseSources(), /[Cc]ursor/)
})

test('reuse reads each scoped Case once and matches original and supplemental evidence and versions', async () => {
  reset()
  const image = (reportId, id, kind, supplementId = null) => ({
    kind, supplementId, evidenceId: id, fileId: 'file-' + id, fileVersion: 'v-' + id,
    contentPath: '/api/v1/cases/case/reports/' + reportId + '/evidence/' + id + '/content',
  })
  const original = image('creator', 'original', 'REPORT_ORIGINAL')
  const supplement = image('linked', 'supplement', 'REPORT_SUPPLEMENT', 'addition')
  responses.set(path, page([report('creator', 'case', [original])], 'next'))
  responses.set(path + '?next', page([report('linked', 'case', [supplement]), ai]))
  caseReports.set('case', [
    { caseId: 'case', reportId: 'creator', originalEvidence: [original], supplements: [] },
    { caseId: 'case', reportId: 'linked', originalEvidence: [], supplements: [{ id: 'addition', evidence: [supplement] }] },
    { caseId: 'case', reportId: 'unrelated', originalEvidence: [image('unrelated', 'extra', 'REPORT_ORIGINAL')], supplements: [] },
  ])
  const rows = await reuseSources()
  assert.deepEqual(rows.map(row => [row.caseId, row.report.reportId, row.evidence.evidenceId, row.evidence.fileVersion]), [
    ['case', 'creator', 'original', 'v-original'], ['case', 'linked', 'supplement', 'v-supplement'],
  ])
  assert.deepEqual(requests, [path, path + '?next', 'case:case'])
  const choice = rows[1]
  const { checksum } = await fieldEvidenceReuseCommands.image(choice)
  responses.set('/projects/project/field-inspection-tasks/task/evidence/file-supplement', { fileId: 'file-supplement', state: 'VERIFIED', checksum })
  const saved = await fieldEvidenceReuseCommands.request('project', 'task', choice, checksum, 'Bổ sung ảnh đối chứng', choice.taskVersion)
  assert.equal(saved.receipt.id, 'receipt')
  assert.equal(writes.length, 1)
  assert.equal(writes[0].path, '/projects/project/field-inspection-tasks/task/evidence-reuse')
  assert.equal(writes[0].headers['If-Match'], '"task-version"')
  assert.ok(writes[0].headers['Idempotency-Key'])
  assert.deepEqual(writes[0].body, { fileId: 'file-supplement', sourceEvidenceId: 'supplement', sourceKind: 'REPORTER', expectedChecksum: checksum, reason: 'Bổ sung ảnh đối chứng' })
  assert.equal(fieldEvidenceReuseCommands.pending('project', 'task'), null)
  supplement.fileId = 'changed'
  caseReports.get('case')[1].supplements[0].evidence = [{ ...supplement, fileId: 'file-supplement' }]
  await assert.rejects(reuseSources(), /không khớp/)
})
