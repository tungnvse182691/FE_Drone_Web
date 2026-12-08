import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/aiRunDetailService.ts', import.meta.url), 'utf8')
const pool = await readFile(new URL('../src/utils/mapConcurrent.ts', import.meta.url), 'utf8')
const { code } = await transform(source
  .replace("import { mapConcurrent } from '../../utils/mapConcurrent'", pool)
  .replace("import { apiClient } from '../client'", 'const apiClient = globalThis.ft95TrackerClient'), { loader: 'ts', format: 'esm' })
const calls = []
let blocked = false
globalThis.ft95TrackerClient = { async get(path, options) {
  calls.push([path, options?.params])
  if (path === '/datasets/dataset') return { data: { id: 'dataset', projectId: 'project', surveyTaskId: 'task' } }
  if (path === '/projects/project/ai-videos') {
    if (blocked) throw Object.assign(new Error('cookie ineligible'), { response: { status: 401 } })
    const offset = options.params.offset
    return { data: { items: [{ workId: `work-${offset}`, jobId: `job-${offset}`, state: offset ? 'Running' : 'Ingested' }], hasMore: offset === 0 } }
  }
  if (path.startsWith('/processing-jobs/job-')) return { data: { id: path.split('/').at(-1), status: path.endsWith('-0') ? 'SUCCEEDED' : 'RUNNING', resultId: path.endsWith('-0') ? 'detection' : null } }
  throw new Error(`Unexpected request ${path}`)
} }
const { aiRunDetailService } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

test('FT95 discovery preserves dataset/work/job/detection identities and follows offset pagination', async () => {
  const rows = await aiRunDetailService.listForDataset('project', 'task', 'dataset')
  assert.deepEqual(rows.map(r => [r.datasetId, r.workId, r.processingJobId, r.firstDetectionId, r.status]), [
    ['dataset', 'work-0', 'job-0', 'detection', 'SUCCEEDED'],
    ['dataset', 'work-50', 'job-50', null, 'RUNNING'],
  ])
  assert.deepEqual(calls.filter(c => c[0].endsWith('/ai-videos')).map(c => c[1]), [0, 50].map(offset => ({ datasetId: 'dataset', offset, limit: 50 })))
  assert.equal(calls.some(c => c[0].includes('mock')), false)
})

test('cookie 401 is propagated and a different dataset scope fails before work discovery', async () => {
  calls.length = 0; blocked = true
  await assert.rejects(aiRunDetailService.listForDataset('project', 'task', 'dataset'), e => e.response.status === 401)
  calls.length = 0
  await assert.rejects(aiRunDetailService.listForDataset('other-project', 'task', 'dataset'), /không thuộc/)
  assert.deepEqual(calls.map(c => c[0]), ['/datasets/dataset'])
})

test('a verified work page overlaps at most three job reads and retains server order', async t => {
  const works = Array.from({ length: 5 }, (_, i) => ({ workId: 'work-' + i, jobId: 'job-' + i, state: 'Ingested' }))
  const started = []
  const firstJob = Promise.withResolvers()
  const others = Promise.withResolvers()
  let active = 0, peak = 0
  const originalGet = globalThis.ft95TrackerClient.get
  t.mock.method(globalThis.ft95TrackerClient, 'get', async (path, options) => {
    if (path.endsWith('/ai-videos')) return { data: { items: works, hasMore: false } }
    if (!path.startsWith('/processing-jobs/')) return originalGet(path, options)
    const id = path.split('/').at(-1)
    started.push(id)
    peak = Math.max(peak, ++active)
    await (id === 'job-0' ? firstJob.promise : others.promise)
    active--
    return { data: { id, status: 'SUCCEEDED' } }
  })
  const read = aiRunDetailService.listForDataset('project', 'task', 'dataset')
  try {
    await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual([...started], ['job-0', 'job-1', 'job-2'])
    others.resolve()
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(started.length, 5)
    firstJob.resolve()
    assert.deepEqual((await read).map(item => item.processingJobId), works.map(work => work.jobId))
    assert.equal(peak, 3)
  } finally {
    firstJob.resolve()
    others.resolve()
    await read
  }
})

test('job failure or leaving the tracker stops queued work and rejects the partial page', async t => {
  for (const mode of ['request failure', 'abort']) {
    await t.test(mode, async sub => {
      const controller = new AbortController()
      const works = Array.from({ length: 5 }, (_, i) => ({ workId: 'work-' + i, jobId: 'job-' + i, state: 'Running' }))
      const started = [], pending = []
      const originalGet = globalThis.ft95TrackerClient.get
      sub.mock.method(globalThis.ft95TrackerClient, 'get', async (path, options) => {
        if (path.endsWith('/ai-videos')) return { data: { items: works, hasMore: false } }
        if (!path.startsWith('/processing-jobs/')) return originalGet(path, options)
        assert.equal(options.signal, controller.signal)
        const result = Promise.withResolvers()
        started.push(path)
        pending.push(result)
        return result.promise
      })
      const read = aiRunDetailService.listForDataset('project', 'task', 'dataset', controller.signal)
      await new Promise(resolve => setImmediate(resolve))
      const error = new Error(mode)
      if (mode === 'abort') controller.abort(error)
      else pending[0].reject(error)
      for (const [i, result] of pending.entries()) result.resolve({ data: { id: works[i].jobId, status: 'RUNNING' } })
      await assert.rejects(read, err => err === error)
      assert.equal(started.length, 3)
    })
  }
})
