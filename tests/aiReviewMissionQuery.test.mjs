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
const { aiReviewMissionQuery } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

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
