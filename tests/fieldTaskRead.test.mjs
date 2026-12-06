import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/fieldTaskReadService.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'cjs' })
const root = '/projects/project/field-inspection-tasks/task'

test('FIELD reads history and the pinned submission concurrently after verifying task detail', async () => {
  const history = { assignments: [], events: [] }
  const calls = []
  let detailVerified = false
  const apiClient = {
    async get(path) {
      calls.push(path)
      if (path === root) return { data: { id: 'task', projectId: 'project', version: 'v1', latestSubmissionId: 'submission' }, headers: { etag: '"v1"' } }
      assert.equal(detailVerified, true)
      if (path === `${root}/history`) return { data: history }
      assert.equal(path, `${root}/submissions/submission`)
      assert.deepEqual(calls, [root, `${root}/history`, `${root}/submissions/submission`])
      return { data: { id: 'submission', taskId: 'task' } }
    },
  }
  const module = { exports: {} }
  const auth = { getState: () => ({ authEpoch: 1, user: { id: 'pm', role: 'PM' } }) }
  const verify = (etag, version) => (detailVerified = etag === `"${version}"`)
  new Function('module', 'apiClient', 'useAuthStore', 'RoleCode', 'verifiedVersionEtag', code)(
    module, apiClient, auth, { PROJECT_MANAGER: 'PM', SUPERVISOR: 'SUP' }, verify,
  )
  const read = module.exports.fieldTaskReadService
  const originalHistory = read.history
  const { promise, resolve } = Promise.withResolvers()
  read.history = async (...args) => {
    const result = await originalHistory(...args)
    await promise
    return result
  }
  const pending = read.read('project', 'task')
  await new Promise(resolveTurn => setImmediate(resolveTurn))
  resolve()
  const startedBeforeHistoryResolved = calls.includes(`${root}/submissions/submission`)
  const result = await pending
  assert.equal(startedBeforeHistoryResolved, true)
  assert.equal(result.history, history)
  assert.equal(result.submission.id, 'submission')
})
