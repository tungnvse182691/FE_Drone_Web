import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/surveyDatasetService.ts', import.meta.url), 'utf8')
const etagSource = await readFile(new URL('../src/api/versionEtag.ts', import.meta.url), 'utf8')
const { code } = await transform(source
  .replace("import { verifiedVersionEtag } from '../versionEtag'", etagSource)
  .replace("import { apiClient } from '../client'", 'const apiClient = globalThis.surveyAiTestClient')
  .replace("import { useAuthStore } from '../../store/authStore'", 'const useAuthStore = { getState: () => globalThis.surveyDatasetTestSession }'),
{ loader: 'ts', format: 'esm' })
const scope = { routeVersionId: 'route', segmentSetId: 'set', segmentIds: ['segment'], targetBand: 'SURFACE' }
const version = 'ab'.repeat(32)
const geometry = { projectId: 'project', route: { routeVersionId: 'route', metadataStatus: 'COMPLETE' }, segmentSet: { id: 'set', routeVersionId: 'route', metadataStatus: 'COMPLETE' } }
const calls = []
let response = { data: geometry, headers: { etag: `"${version}"` } }
let listResponse
let datasetResponse
let retryResponse
globalThis.surveyAiTestClient = {
  async get(path, config) { calls.push(['GET', path, config?.params]); if (path.endsWith('/ai-mock-runs')) return { data: { items: [{ fixtureVersion: 'fixture' }] } }; if (path.endsWith('/geometry-package')) return response; if (path.endsWith('/datasets')) return listResponse; if (path.includes('/datasets/')) return datasetResponse; if (path.includes('/processing-jobs/')) return { data: { id: path.split('/').at(-1), version: 'YWJj', status: 'FAILED' }, headers: { etag: '"YWJj"' } }; throw new Error(`Unexpected API: ${path}`) },
  async post(path, body) { calls.push(['POST', path, body]); if (path.endsWith('/retry')) return retryResponse; return { data: { id: 'run' } } },
}
const { surveyDatasetService } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
const input = { scopeIndex: 0, stage: 'VIDEO_ANALYSIS', modelVersionId: '00000000-0000-0000-0000-000000000001', preprocessingVersion: 'pre', configVersion: 'config', fixtureVersion: 'fixture' }
const dataset = { id: 'dataset', projectId: 'project', scope: [scope] }

test('AI run uses the exact geometry-package ETag for selected dataset scope', async () => {
  assert.deepEqual(await surveyDatasetService.aiRunHints('project', scope), { fixtures: ['fixture'], geometryVersion: version })
  response.headers.etag = 'W/' + response.headers.etag
  await surveyDatasetService.createAiRun('project', dataset, input)
  assert.deepEqual(calls.filter(x => x[1].endsWith('/geometry-package')).map(x => x[2]), [scope, scope].map(({ routeVersionId, segmentSetId }) => ({ routeVersionId, segmentSetId })))
  assert.equal(calls.find(x => x[0] === 'POST')?.[2].expectedGeometryVersion, version)
})

test('missing ETag or mismatched geometry scope prevents AI run submission', async () => {
  calls.length = 0
  response = { data: geometry, headers: {} }
  await assert.rejects(surveyDatasetService.createAiRun('project', dataset, input), /ETag/)
  response = { data: { ...geometry, projectId: 'other' }, headers: { etag: `"${version}"` } }
  await assert.rejects(surveyDatasetService.createAiRun('project', dataset, input), /phạm vi/)
  assert.equal(calls.some(x => x[0] === 'POST'), false)
})

test('concurrent dataset reads share only the matching scope and do not retain settled results', async () => {
  calls.length = 0
  const session = { user: { id: 'pm', role: 'PROJECT_MANAGER' }, authEpoch: 1 }
  globalThis.surveyDatasetTestSession = session
  const page = { items: [{ id: 'dataset', surveyTaskId: 'task' }], nextCursor: 'next' }
  let complete
  listResponse = new Promise(resolve => { complete = resolve })
  const first = surveyDatasetService.listDatasets('task')
  const shared = surveyDatasetService.listDatasets('task')
  const next = surveyDatasetService.listDatasets('task', 'next')
  assert.equal(calls.length, 2)
  globalThis.surveyDatasetTestSession = { ...session, authEpoch: 2 }
  const current = surveyDatasetService.listDatasets('task')
  assert.equal(calls.length, 3)
  complete({ data: page })
  for (const read of [first, shared, next]) await assert.rejects(read, /Phiên khảo sát đã thay đổi/)
  assert.equal(await current, page)
  assert.equal(await surveyDatasetService.listDatasets('task'), page)
  assert.equal(calls.length, 4)
})

test('dataset GPS reads keep business ETag and accept asynchronous GPS changes for the same version', async () => {
  const id = '00000000-0000-0000-0000-000000000001'
  const expect = { taskId: 'task', projectId: 'project' }
  datasetResponse = { data: { id, surveyTaskId: 'task', projectId: 'project', version: 'YWJj' }, headers: { etag: 'W/"YWJj"', 'x-correlation-id': 'gps-request' } }
  const first = await surveyDatasetService.dataset(id, expect)
  assert.equal(first.correlationId, 'gps-request')
  for (const [status, reasonCode] of [
    ['PENDING', null], ['PASSED', null], ['SUPPLEMENT_REQUIRED', 'NO_SUBTITLE_STREAM'],
    ['SUPPLEMENT_REQUIRED', 'INVALID_TELEMETRY'], ['SUPPLEMENT_REQUIRED', 'GPS_COVERAGE_GAP'],
    ['SYSTEM_RETRY', 'SRT_CHECK_RETRY'], ['SYSTEM_ERROR', 'SRT_CHECK_FAILED'],
  ]) {
    datasetResponse = { ...datasetResponse, data: { ...datasetResponse.data, videoGpsChecks: [{ videoFileId: 'first', status, reasonCode }, { videoFileId: 'second', status: 'PASSED', reasonCode: null }] } }
    const latest = await surveyDatasetService.dataset(id, expect)
    assert.equal(latest.etag, '"YWJj"')
    assert.deepEqual(latest.dataset.videoGpsChecks, datasetResponse.data.videoGpsChecks)
  }
  await assert.rejects(surveyDatasetService.dataset(id, { ...expect, taskId: 'other' }), /không thuộc/)
})

test('accepted retry returns the exact GPS recheck dataset and video', async () => {
  const datasetId = '00000000-0000-0000-0000-000000000001'
  const videoFileId = '00000000-0000-0000-0000-000000000002'
  const jobId = '00000000-0000-0000-0000-000000000003'
  retryResponse = { status: 202, data: { gpsRecheckDatasetId: datasetId, gpsRecheckVideoFileId: videoFileId }, headers: { location: '/api/v1/datasets/' + datasetId } }
  assert.deepEqual(await surveyDatasetService.retryJob(jobId, 'Kiểm tra lại'), { kind: 'gps-recheck', datasetId, videoFileId })
  retryResponse.headers.location = '/api/v1/datasets/' + jobId
  await assert.rejects(surveyDatasetService.retryJob(jobId, 'Kiểm tra lại'), /Location/)
  retryResponse = { status: 200, data: {} }
  assert.deepEqual(await surveyDatasetService.retryJob(jobId, 'Chạy lại'), { kind: 'processing' })
})
