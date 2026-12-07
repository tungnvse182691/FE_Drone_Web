import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const component = await readFile(new URL('../src/pages/(pm)/repair-proposals/PackageExecutionTimes.tsx', import.meta.url), 'utf8')
const pool = await readFile(new URL('../src/utils/mapConcurrent.ts', import.meta.url), 'utf8')
const bindings = 'const { useState, useAuthStore, useQueryClient, useQuery, React, repairWorkflowService } = globalThis.packageExecutionFixture\n'
const { code } = await transform(bindings + pool + component.replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'esm' })

test('execution history overlaps two item reads and keeps item numbers and performed attempts', async () => {
  const requests = []
  const first = Promise.withResolvers()
  const second = Promise.withResolvers()
  const controller = new AbortController()
  let queryFn
  globalThis.packageExecutionFixture = {
    useState: () => [false, () => {}],
    useAuthStore: select => select({ authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }),
    useQueryClient: () => ({}),
    useQuery: options => { queryFn = options.queryFn },
    React: { createElement: () => null },
    repairWorkflowService: {
      items: async () => ['item-1', 'item-2', 'item-3'].map(id => ({ id })),
      async history(projectId, packageId, id, signal) {
        assert.equal(projectId, 'project')
        assert.equal(packageId, 'package')
        assert.equal(signal, controller.signal)
        requests.push(id)
        const attempt = { id, performed: true, startedAt: '2026-12-06T00:00:00Z' }
        if (id === 'item-1') await first.promise
        if (id === 'item-2') await second.promise
        if (id === 'item-3') return { attempts: [{ ...attempt, performed: false }, { ...attempt, startedAt: null }] }
        return { attempts: [attempt] }
      },
    },
  }

  const { PackageExecutionTimes } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
  PackageExecutionTimes({ projectId: 'project', packageId: 'package' })
  const loading = queryFn({ signal: controller.signal })
  try {
    await new Promise(setImmediate)
    assert.deepEqual(requests, ['item-1', 'item-2'])
    second.resolve()
    await new Promise(setImmediate)
    assert.deepEqual(requests, ['item-1', 'item-2', 'item-3'])
  } finally {
    first.resolve()
    second.resolve()
    await loading
    delete globalThis.packageExecutionFixture
  }
  assert.deepEqual((await loading).map(attempt => [attempt.id, attempt.itemNumber]), [['item-1', 1], ['item-2', 2]])
})
