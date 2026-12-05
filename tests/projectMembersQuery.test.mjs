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
