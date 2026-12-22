import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/surveyService.ts', import.meta.url), 'utf8')
const concurrency = await readFile(new URL('../src/utils/mapConcurrent.ts', import.meta.url), 'utf8')
const etagSource = await readFile(new URL('../src/api/versionEtag.ts', import.meta.url), 'utf8')
const { code } = await transform(source
  .replace("import { verifiedVersionEtag } from '../versionEtag'", etagSource)
  .replace("import { mapConcurrent } from '../../utils/mapConcurrent'", concurrency)
  .replace("import { apiClient } from '../client'", 'const apiClient = globalThis.progressiveClient')
  .replace("import { webQueryClient } from '../queryClient'", 'const webQueryClient = {}')
  .replace("import { useAuthStore } from '../../store/authStore'", 'const useAuthStore = globalThis.progressiveAuth')
  .replace("import { defectRecurrenceService, type RecurrenceInput } from './defectRecurrenceService'", 'const defectRecurrenceService = {}')
  .replace("import { SEVERITY_LABEL } from '../../utils/severity'", 'const SEVERITY_LABEL = {}')
  .replace("import { aiApiErrorText } from './aiRunDetailService'", 'const aiApiErrorText = e => e.message')
  .replace("import { projectService } from './projectService'", 'const projectService = {}'), { loader: 'ts', format: 'esm' })
let epoch = 1
const calls = []
let page, facts, work
const dataset = { id: 'dataset', projectId: 'project', surveyTaskId: 'task', dataVersionId: 'dataset-version' }
const mission = { project_id: 'project', task_ids: ['task'], reviewDataset: dataset }
const scope = { datasetId: 'dataset', workId: 'work', jobId: 'job', authEpoch: 1 }
globalThis.progressiveAuth = { getState: () => ({ authEpoch: epoch, user: { id: 'pm', role: 'PROJECT_MANAGER' } }) }
globalThis.progressiveClient = { async get(path, options) {
  calls.push([path, options])
  if (path.endsWith('/ai-videos')) return { data: { items: [work], offset: 0, limit: 50, hasMore: false } }
  if (path.endsWith('/detections')) return { data: page }
  if (path.endsWith('/ai-candidates/detection-0')) return { data: facts }
  if (path === '/projects/project/candidate-decisions') {
    assert.deepEqual(options.params, { sourceKind: 'AI_DETECTION', sourceId: 'detection-0' })
    return { data: { status: 'UNDECIDED', ...options.params } }
  }
  if (path === '/files/video') return { data: { id: 'video', status: 'VERIFIED', mediaType: 'video/mp4', sizeBytes: 123, version: 'video-version' } }
  throw new Error('Unexpected request ' + path)
} }
const { surveyService, AiReviewAttemptChanged } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
const sessionSource = await readFile(new URL('../src/pages/(pm)/drone-review/progressiveDetectionReview.ts', import.meta.url), 'utf8')
globalThis.progressiveReviewDeps = { surveyService, AiReviewAttemptChanged }
const sessionModule = await transform(sessionSource.replace("import { AiReviewAttemptChanged, surveyService } from '../../../api/services/surveyService'",
  'const { surveyService, AiReviewAttemptChanged } = globalThis.progressiveReviewDeps'), { loader: 'ts', format: 'esm' })
const { startMissionDetectionReview } = await import('data:text/javascript;base64,' + Buffer.from(sessionModule.code).toString('base64'))
function reset(size = 100, more = true) {
  epoch = 1; calls.length = 0
  work = { workId: 'work', jobId: 'job', currentAttemptId: 'attempt', sourceVideoFileId: 'video', state: 'Ingested' }
  page = { jobId: 'job', attemptId: 'attempt', offset: 0, limit: 100, hasMore: more,
    items: Array.from({ length: size }, (_, i) => ({ detectionId: 'detection-' + i, typeCode: 'CRACK', confidence: .8 })) }
  facts = { detectionId: 'detection-0', projectId: 'project', mode: 'REAL', runId: 'work', jobId: 'job', attemptId: 'attempt',
    datasetVersionId: 'dataset-version', sourceVideoFileId: 'video', sourceVideoFileVersion: 'video-version',
    frameFileId: 'frame', timestampMs: 1000, boundingBox: { x: .1, y: .2, width: .3, height: .4 },
    typeCode: 'CRACK', confidence: .8, disposition: null }
}

test('first page returns 100 list projections without any candidate or image request', async () => {
  reset()
  const result = await surveyService.getReviewDetectionPage(mission, scope, work, 0)
  assert.equal(result.items.length, 100)
  assert.equal(result.hasMore, true)
  assert.deepEqual(calls.map(([path, opts]) => [path, opts.params]), [['/projects/project/ai-jobs/job/detections', { offset: 0, limit: 100 }]])
  assert.ok(result.items.every(row => row.status === 'UNKNOWN' && row.stateUnknown && !row.rawBbox && row.timestampMs === undefined))
})

test('rejects incomplete pages and a changed job or attempt on a later page', async () => {
  reset(1, true)
  await assert.rejects(surveyService.getReviewDetectionPage(mission, scope, work, 0), /phân trang|tiến triển/)
  for (const field of ['jobId', 'attemptId']) {
    reset(1, false)
    page.offset = 100
    page[field] = 'other'
    await assert.rejects(surveyService.getReviewDetectionPage(mission, scope, work, 100), /job|lần xử lý/i)
  }
})

test('rejects duplicate IDs and malformed IDs before publishing a detection page', async () => {
  for (const id of ['detection-0', '', '   ', 123]) {
    reset(2, false)
    page.items[1].detectionId = id
    await assert.rejects(surveyService.getReviewDetectionPage(mission, scope, work, 0), /ID/)
  }
})

test('a terminal page checks the requested offset, limit echo and hasMore flag', async () => {
  reset(52, false)
  page.offset = 200
  const result = await surveyService.getReviewDetectionPage(mission, scope, work, 200)
  assert.equal(result.items.length, 52)
  assert.equal(result.hasMore, false)
  for (const invalid of [{ offset: 0 }, { limit: 50 }, { hasMore: 'false' }]) {
    reset(52, false)
    Object.assign(page, { offset: 200 }, invalid)
    await assert.rejects(surveyService.getReviewDetectionPage(mission, scope, work, 200), /[Pp]hân trang/)
  }
})

for (const size of [0, 1, 10, 50, 51, 100, 252]) {
  test('publishes the ordered list and completes at the final page for ' + size + ' detections', { timeout: 5000 }, async () => {
    reset()
    const ids = Array.from({ length: size }, (_, i) => 'detection-' + (size - i))
    const offsets = [], partialSizes = new Set()
    const controller = new AbortController()
    const get = globalThis.progressiveClient.get
    globalThis.progressiveClient.get = async (path, options) => {
      if (path.endsWith('/detections')) {
        const { offset, limit } = options.params
        offsets.push(offset)
        assert.equal(limit, 100)
        return { data: { ...page, offset, limit, hasMore: offset + limit < size,
          items: ids.slice(offset, offset + limit).map(detectionId => ({ detectionId, typeCode: 'CRACK', confidence: .8 })),
        } }
      }
      if (path.includes('/ai-candidates/')) return { data: { ...facts, detectionId: path.split('/').at(-1) } }
      if (path.endsWith('/candidate-decisions')) return { data: { ...options.params, status: 'UNDECIDED' } }
      return get(path, options)
    }
    try {
      const complete = await new Promise((resolve, reject) => {
        startMissionDetectionReview(mission, scope, controller.signal, state => {
          if (state.error) reject(new Error(state.error))
          else if (state.listComplete) resolve(state)
          else partialSizes.add(state.items.length)
        })
      })
      assert.deepEqual(complete.items.map(item => item.id), ids)
      assert.equal(complete.selectedId, ids[0] || '')
      assert.deepEqual([...partialSizes], size === 252 ? [0, 100, 200] : [0])
      assert.deepEqual(offsets, size === 252 ? [0, 100, 200] : [0])
    } finally {
      controller.abort()
      globalThis.progressiveClient.get = get
    }
  })
}

test('an attempt change hides stale rows and retry verifies work before reading from offset zero', { timeout: 5000 }, async () => {
  reset()
  const get = globalThis.progressiveClient.get
  const controller = new AbortController()
  const offsets = []
  const snapshots = []
  let workReads = 0, finishOld, oldSignal
  const oldFacts = new Promise(resolve => { finishOld = resolve })
  globalThis.progressiveClient.get = async (path, options) => {
    if (path.endsWith('/ai-videos')) workReads++
    if (path.endsWith('/detections')) {
      offsets.push(options.params.offset)
      if (options.params.offset === 100) {
        work = { ...work, currentAttemptId: 'retry' }
        return { data: { ...page, offset: 100, attemptId: 'retry', items: [], hasMore: false } }
      }
      if (work.currentAttemptId === 'retry') return { data: { ...page, attemptId: 'retry',
        items: [{ detectionId: 'detection-0', typeCode: 'CRACK', confidence: .9 }], hasMore: false } }
    }
    if (path.includes('/ai-candidates/')) {
      if (work.currentAttemptId === 'attempt') {
        oldSignal = options.signal
        return oldFacts
      }
      return { data: { ...facts, attemptId: 'retry' } }
    }
    return get(path, options)
  }
  let session
  const open = (report, wantedId) => {
    session = startMissionDetectionReview(mission, scope, controller.signal, state => {
      snapshots.push(state)
      report(state)
    }, wantedId)
  }
  try {
    const mismatch = await new Promise(resolve => open(state => { if (state.error) resolve(state) }))
    assert.match(mismatch.error, /lần xử lý|attempt/)
    assert.equal(mismatch.items.length, 0)
    assert.equal(mismatch.videoSourceItem, null)
    assert.equal(mismatch.listComplete, false)
    assert.equal(oldSignal.aborted, true)
    const current = await new Promise(resolve => session.retryPage(() => open(state => {
      if (state.listComplete && state.selectedItem?.detailState === 'ready') resolve(state)
    }, 'detection-0')))
    assert.equal(current.selectedItem.attemptId, 'retry')
    assert.deepEqual(offsets, [0, 100, 0])
    assert.equal(workReads, 2)
    const count = snapshots.length
    finishOld({ data: facts })
    await new Promise(resolve => setImmediate(resolve))
    assert.ok(snapshots.slice(count).every(state => state.selectedItem?.attemptId === 'retry'))
  } finally {
    controller.abort()
    finishOld({ data: facts })
    globalThis.progressiveClient.get = get
  }
})

test('real review starts the task read while the dataset is pending and verifies their project', async () => {
  const get = globalThis.progressiveClient.get
  let finishDataset
  const datasetRead = new Promise(resolve => { finishDataset = resolve })
  const requested = []
  globalThis.progressiveClient.get = path => {
    requested.push(path)
    return path === '/datasets/dataset' ? datasetRead : Promise.resolve({
      data: { id: 'task', projectId: 'other-project', status: 'Completed' },
    })
  }
  try {
    const result = surveyService.getRealSurvey('task', 'dataset')
    finishDataset({ data: dataset })
    const started = [...requested]
    await assert.rejects(result, /Nhiệm vụ không thuộc dự án/)
    assert.deepEqual(started, ['/datasets/dataset', '/survey-tasks/task'])
  } finally {
    globalThis.progressiveClient.get = get
  }
})

test('verified dataset work and file metadata start video with no dependency on detections', async () => {
  reset()
  const verified = await surveyService.getReviewWork(mission, scope)
  const video = await surveyService.getReviewVideoSource(mission, scope, verified)
  assert.equal(video.sourceVideoFileId, 'video')
  assert.equal(video.sourceVideoFileVersion, 'video-version')
  assert.deepEqual(calls.map(([path]) => path), ['/projects/project/ai-videos', '/files/video'])
})

test('candidate hydration validates every identity and reads only the requested ID', async () => {
  reset()
  const row = await surveyService.getReviewCandidate(mission, scope, work, 'detection-0')
  assert.equal(row.status, 'PENDING')
  assert.equal(row.detailState, 'ready')
  assert.equal(row.timestampMs, 1000)
  assert.deepEqual(row.rawBbox, facts.boundingBox)
  assert.deepEqual(calls.map(([path]) => path), [
    '/projects/project/ai-candidates/detection-0', '/projects/project/candidate-decisions',
  ])
  for (const key of ['jobId', 'runId', 'attemptId', 'datasetVersionId', 'sourceVideoFileId']) {
    reset(); facts[key] = 'wrong'
    await assert.rejects(surveyService.getReviewCandidate(mission, scope, work, 'detection-0'), /không thuộc/)
  }
})

test('REAL review always reads current candidate decisions for PM regardless of candidate disposition shape', async () => {
  for (const [disposition, dispositionVersion, expectedDecisionReads] of [
    [null, null, 1],
    [null, undefined, 1],
    [undefined, null, 1],
    [null, 'head-version', 1],
    [{ decisionId: 'decision', version: 'head-version' }, 'head-version', 1],
  ]) {
    reset()
    Object.assign(facts, { schemaVersion: 'anh02.ai-candidate.v1', disposition, dispositionVersion })
    const row = await surveyService.getReviewCandidate(mission, scope, work, 'detection-0')
    assert.equal(row.status, 'PENDING')
    assert.equal(calls.filter(([path]) => path.endsWith('/candidate-decisions')).length, expectedDecisionReads)
  }
})

test('old session and cancellation fail before issuing another request', async () => {
  reset(); epoch = 2
  await assert.rejects(surveyService.getReviewDetectionPage(mission, scope, work, 0), /Phiên/)
  assert.equal(calls.length, 0)
  reset(); const controller = new AbortController(); controller.abort()
  await assert.rejects(surveyService.getReviewDetectionPage(mission, scope, work, 0, controller.signal))
  assert.equal(calls.length, 0)
})

test('concurrent candidates share a linked defect read within their review session', async () => {
  reset()
  const originalGet = globalThis.progressiveClient.get
  const controller = new AbortController()
  const version = 'AAAAAAAAAAA='
  const defect = { id: 'defect', projectId: 'project', severity: 'HIGH', version }
  let defectReads = 0
  let finishDefect
  const pending = new Promise(resolve => { finishDefect = resolve })
  globalThis.progressiveClient.get = async (path, options) => {
    if (path.includes('/ai-candidates/')) return { data: { ...facts, detectionId: path.split('/').at(-1) } }
    if (path.endsWith('/candidate-decisions')) return { data: {
      ...options.params, status: 'DECIDED', decision: 'LINK_EXISTING',
      decisionId: options.params.sourceId + '-decision', defectId: defect.id, version,
    } }
    if (path.endsWith('/defects/defect')) {
      defectReads++
      await pending
      return { data: defect, headers: { etag: '"' + version + '"' } }
    }
    return originalGet(path, options)
  }
  const read = (id, signal) => surveyService.getReviewCandidate(mission, scope, work, id, signal)
  try {
    const requests = [read('detection-0', controller.signal), read('detection-1', controller.signal)]
    await new Promise(resolve => setImmediate(resolve))
    const initialReads = defectReads
    finishDefect()
    const rows = await Promise.all(requests)
    assert.equal(initialReads, 1)
    assert.deepEqual(rows.map(row => row.disposition.decisionId), ['detection-0-decision', 'detection-1-decision'])
    assert.ok(rows.every(row => row.defectId === defect.id && row.detailState === 'ready'))
    await read('detection-0', controller.signal)
    assert.equal(defectReads, 2)
  } finally {
    controller.abort()
    globalThis.progressiveClient.get = originalGet
  }
})
