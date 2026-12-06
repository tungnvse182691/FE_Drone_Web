import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { QueryClient, queryOptions } from '@tanstack/react-query'

test('member queries join only identical effective project and history scopes', async () => {
  const source = await readFile(new URL('../src/api/services/projectQueries.ts', import.meta.url), 'utf8')
  const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  const calls = []
  const projectService = {
    async fetchProjectMembers(project, history) {
      calls.push([project, history])
      return []
    },
  }
  new Function('module', 'queryOptions', 'projectService', 'RoleCode', code)(
    module, queryOptions, projectService, { SUPERVISOR: 'SUPERVISOR' },
  )
  const { projectMembersQuery } = module.exports
  const pm = [1, 'user', 'PROJECT_MANAGER']
  const sup = [1, 'user', 'SUPERVISOR']
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
  try {
    const options = projectMembersQuery(pm, 'p1')
    await Promise.all([client.fetchQuery(options), client.fetchQuery(projectMembersQuery(pm, 'p1', true))])
    assert.deepEqual(calls, [['p1', false]])
    await client.fetchQuery(projectMembersQuery(sup, 'p1'))
    await client.fetchQuery(projectMembersQuery(sup, 'p1', true))
    await client.fetchQuery(projectMembersQuery(pm, 'p2'))
    await client.fetchQuery(projectMembersQuery([2, 'user', 'PROJECT_MANAGER'], 'p1'))
    await client.fetchQuery(projectMembersQuery([1, 'other', 'PROJECT_MANAGER'], 'p1'))
    await client.fetchQuery({ ...options, staleTime: 0 })
    assert.deepEqual(calls, [
      ['p1', false], ['p1', false], ['p1', true], ['p2', false],
      ['p1', false], ['p1', false], ['p1', false],
    ])
  } finally {
    client.clear()
  }
})

test('the enriched project list is reused across screens and isolated per verified actor and epoch', async () => {
  const source = await readFile(new URL('../src/api/services/projectQueries.ts', import.meta.url), 'utf8')
  const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  const rows = [{ id: 'p', stationing_text: 'Km1–Km2', length_km: 1 }]
  let reads = 0
  const projectService = { async fetchProjectsUncached(project, signal) {
    assert.equal(project, undefined)
    assert.ok(signal instanceof AbortSignal)
    reads++
    return rows
  } }
  new Function('module', 'queryOptions', 'projectService', code)(module, queryOptions, projectService)
  const options = module.exports.projectListQuery
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } })
  try {
    const sup = [1, 'a', 'SUPERVISOR']
    await Promise.all([client.fetchQuery(options(...sup)), client.fetchQuery(options(...sup))])
    assert.deepEqual(await client.fetchQuery(options(...sup)), rows)
    assert.equal(reads, 1)
    for (const scope of [[1, 'b', 'SUPERVISOR'], [1, 'a', 'PROJECT_MANAGER'], [2, 'a', 'SUPERVISOR']]) {
      await client.fetchQuery(options(...scope))
    }
    await client.invalidateQueries({ queryKey: options(...sup).queryKey, exact: true })
    await client.fetchQuery(options(...sup))
    assert.equal(reads, 5)
  } finally {
    client.clear()
  }
})
