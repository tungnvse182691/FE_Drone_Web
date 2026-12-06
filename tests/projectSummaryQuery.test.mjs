import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { QueryClient, queryOptions } from '@tanstack/react-query'

test('report readers share fresh and pending summaries only within the same scope and filters', async () => {
  const source = await readFile(new URL('../src/api/services/projectSummaryQuery.ts', import.meta.url), 'utf8')
  const client = new QueryClient()
  const actor = { id: 'user', role: 'SUPERVISOR' }
  let state = { authEpoch: 1, user: actor, isAuthenticated: true }
  let reads = 0
  const deps = {
    queryOptions, webQueryClient: client, useAuthStore: { getState: () => state },
    projectReportingService: { async summary(project, filters) { return { project, filters, read: ++reads } } },
  }
  const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', ...Object.keys(deps), code)(module, ...Object.values(deps))
  const { projectSummaryOptions, readProjectSummary } = module.exports
  try {
    const options = projectSummaryOptions('p1', {})
    const dashboard = readProjectSummary('p1', {})
    const reporting = client.fetchQuery(options)
    assert.equal((await dashboard).read, 1)
    assert.equal((await reporting).read, 1)
    assert.equal((await readProjectSummary('p1', {})).read, 1)
    assert.equal((await readProjectSummary('p1', {}, undefined, true)).read, 2)
    assert.equal((await readProjectSummary('p1', { routeVersionId: 'route' })).read, 3)
    assert.equal((await readProjectSummary('p2', {})).read, 4)
    state = { ...state, authEpoch: 2, user: { id: 'other', role: 'PROJECT_MANAGER' } }
    assert.equal((await readProjectSummary('p1', {})).read, 5)
    await assert.rejects(client.fetchQuery({ ...options, staleTime: 0 }), /Phiên/)
    assert.equal(reads, 5)
  } finally { client.clear() }
})
