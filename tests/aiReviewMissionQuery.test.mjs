import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { QueryClient } from '@tanstack/react-query'

const source = await readFile(new URL('../src/pages/(pm)/drone-review/aiReviewMissionQuery.ts', import.meta.url), 'utf8')
const session = { authEpoch: 1, userId: 'pm', role: 'PROJECT_MANAGER' }
let auth = { authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' }, isAuthenticated: true }
let readMission
globalThis.aiReviewQueryDeps = {
  queryOptions: options => options,
  surveyService: { getRealSurvey: (...args) => readMission(...args) },
  useAuthStore: { getState: () => auth },
}
const { code } = await transform(source.replace(/^import .*$/gm, '').replace(
  /^/, 'const {queryOptions, surveyService, useAuthStore} = globalThis.aiReviewQueryDeps;\n',
), { loader: 'ts', format: 'esm' })
const { aiReviewMissionQuery, aiReviewPageQuery, aiReviewWorkQuery } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

test('detection page reuse is scoped to the verified attempt, source and dataset version', async () => {
  const client = new QueryClient()
  const mission = { project_id: 'project', reviewDataset: { dataVersionId: 'dataset-v1' } }
  const scope = { datasetId: 'dataset', workId: 'work', jobId: 'job', authEpoch: 1 }
  const work = { currentAttemptId: 'attempt', sourceVideoFileId: 'video' }
  auth = { authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' }, isAuthenticated: true }
  let reads = 0
  globalThis.aiReviewQueryDeps.surveyService.getReviewDetectionPage = async () => ({ items: [++reads], hasMore: false })
  try {
    const page = aiReviewPageQuery(session, mission, scope, work, 0)
    assert.equal(await client.fetchQuery(page), await client.fetchQuery(page))
    assert.equal(reads, 1)
    for (const change of [{ currentAttemptId: 'retry' }, { sourceVideoFileId: 'other-video' }]) {
      await client.fetchQuery(aiReviewPageQuery(session, mission, scope, { ...work, ...change }, 0))
    }
    await client.fetchQuery(aiReviewPageQuery(session, { ...mission, reviewDataset: { dataVersionId: 'dataset-v2' } }, scope, work, 0))
    assert.equal(reads, 4)
  } finally { client.clear() }
})

test('work shares an active read but rechecks the attempt after the read completes', async () => {
  const client = new QueryClient()
  const scope = { datasetId: 'dataset', workId: 'work', jobId: 'job', authEpoch: 1 }
  let resolve
  let reads = 0
  globalThis.aiReviewQueryDeps.surveyService.getReviewWork = () => {
    reads++
    return new Promise(done => { resolve = done })
  }
  try {
    const options = aiReviewWorkQuery(session, { project_id: 'project' }, scope)
    const prepared = client.fetchQuery(options)
    const opened = client.fetchQuery(options)
    resolve({ currentAttemptId: 'attempt-1' })
    assert.equal((await prepared).currentAttemptId, 'attempt-1')
    assert.equal((await opened).currentAttemptId, 'attempt-1')
    assert.equal(reads, 1)
    const reopened = client.fetchQuery(options)
    resolve({ currentAttemptId: 'attempt-2' })
    assert.equal((await reopened).currentAttemptId, 'attempt-2')
    assert.equal(reads, 2)
  } finally { client.clear() }
})

test('a late page from the previous attempt cannot replace the page for a retried job', async () => {
  auth = { authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' }, isAuthenticated: true }
  const client = new QueryClient()
  const mission = { project_id: 'project', reviewDataset: { dataVersionId: 'v1' } }
  const scope = { datasetId: 'dataset', workId: 'work', jobId: 'job', authEpoch: 1 }
  const pageFor = attempt => aiReviewPageQuery(session, mission, scope, {
    currentAttemptId: attempt, sourceVideoFileId: 'video',
  }, 0)
  let finishOld
  const oldResponse = new Promise(resolve => { finishOld = resolve })
  const newPage = { items: [{ id: 'new' }], hasMore: false }
  globalThis.aiReviewQueryDeps.surveyService.getReviewDetectionPage = async (_mission, _scope, work) =>
    work.currentAttemptId === 'first' ? oldResponse : newPage
  try {
    const oldRead = client.fetchQuery(pageFor('first'))
    const retry = pageFor('retry')
    assert.deepEqual(await client.fetchQuery(retry), newPage)
    finishOld({ items: [{ id: 'old' }], hasMore: false })
    await oldRead
    assert.deepEqual(client.getQueryData(retry.queryKey), newPage)
  } finally { client.clear() }
})

test('survey intent and review share one verified in-flight read', async () => {
  const client = new QueryClient()
  let resolve
  let reads = 0
  readMission = () => { reads++; return new Promise(done => { resolve = done }) }
  try {
    const intent = client.prefetchQuery(aiReviewMissionQuery(session, 'task', 'dataset'))
    const review = client.fetchQuery(aiReviewMissionQuery(session, 'task', 'dataset'))
    await Promise.resolve()
    resolve({ project_id: 'project' })
    await intent
    assert.equal((await review).project_id, 'project')
    assert.equal(reads, 1)
    assert.notDeepEqual(aiReviewMissionQuery(session, 'task', 'dataset').queryKey,
      aiReviewMissionQuery({ ...session, authEpoch: 2 }, 'task', 'dataset').queryKey)
  } finally { client.clear() }
})

test('session change discards a late task and dataset response', async () => {
  const client = new QueryClient()
  let resolve
  readMission = () => new Promise(done => { resolve = done })
  try {
    const query = aiReviewMissionQuery(session, 'task', 'dataset')
    const read = client.fetchQuery(query)
    await Promise.resolve()
    auth = { ...auth, authEpoch: 2 }
    resolve({ project_id: 'project' })
    await assert.rejects(read, /Phiên/)
    assert.equal(client.getQueryData(query.queryKey), undefined)
  } finally { client.clear() }
})
