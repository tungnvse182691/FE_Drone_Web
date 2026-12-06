import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import * as query from '@tanstack/react-query'

async function load(path, dependencies = {}) {
  const source = await readFile(new URL('../src/' + path + '.ts', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', 'require', code)(module, name => dependencies[name])
  return module.exports
}

test('proposal and acceptance share current crew names but refresh item history, member edits and actor scope', async t => {
  const auth = { authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }
  let memberName = 'Đội A'
  let forbidden = false
  const memberReads = [], itemReads = []
  const apiClient = { async get(path, options) {
    if (path.endsWith('/members')) {
      memberReads.push([path, options.params.includeHistory])
      if (forbidden) throw Object.assign(new Error(), { response: { status: 403 } })
      return { data: { items: [{ userId: 'crew', displayName: memberName }] } }
    }
    itemReads.push(path)
    if (path.endsWith('/items')) return { data: { items: [{ id: 'item', state: 'Confirmed', mode: 'Normal' }] } }
    if (path.endsWith('/items/item/history')) return { data: { attempts: [{ taskId: 'task', crewId: 'crew' }] } }
    assert.fail(path)
  } }
  const dependencies = {
    '../client': { apiClient },
    '../../store/authStore': { useAuthStore: { getState: () => auth, subscribe: () => () => {} } },
    '@tanstack/react-query': query,
    '../../types/enums': { RoleCode: { SUPERVISOR: 'SUPERVISOR' } },
    '../../utils/mapConcurrent': await load('utils/mapConcurrent'),
    './repairWorkflowService': { repairWorkflowService: { coverage: async () => ({ scopes: [] }) } },
    './triageGeometryService': { triageGeometryService: { routes: async () => [] } },
    './fieldTaskReadService': { fieldTaskReadService: { detail: async () => ({ id: 'task' }) } },
    '../../pages/(sup)/evidence-closeout/acceptanceLabels': await load('pages/(sup)/evidence-closeout/acceptanceLabels'),
    './taskAssigneeService': await load('api/services/taskAssigneeService'),
  }
  dependencies['../queryClient'] = await load('api/queryClient', dependencies)
  const { webQueryClient } = dependencies['../queryClient']
  t.after(() => webQueryClient.clear())
  dependencies['./projectService'] = await load('api/services/projectService', dependencies)
  dependencies['./projectQueries'] = await load('api/services/projectQueries', dependencies)
  const { readProposalCoverage } = await load('api/services/proposalReadModel', dependencies)
  const { acceptanceService } = await load('api/services/acceptanceService', dependencies)
  const closeout = async () => (await acceptanceService.getCloseoutItems({ project_id: 'project', id: 'package' }))[0]

  const [coverage] = await readProposalCoverage([{ id: 'project' }])
  assert.equal(coverage.members[0].displayName, memberName)
  assert.equal((await closeout()).after_crew, memberName)
  assert.deepEqual(memberReads, [['/projects/project/members', false]])

  await webQueryClient.invalidateQueries({ queryKey: ['project-members', 1, 'pm', 'PROJECT_MANAGER', 'project'] })
  memberName = 'Đội B'
  assert.equal((await closeout()).after_crew, memberName)
  assert.equal(memberReads.length, 2)

  auth.user = { id: 'sup', role: 'SUPERVISOR' }
  forbidden = true
  const denied = await closeout()
  assert.match(denied.load_notes.join(' '), /HTTP 403/)
  assert.equal(denied.after_crew, 'Chưa có tên người được giao')
  assert.deepEqual(memberReads.at(-1), ['/projects/project/members', false])
  assert.equal(memberReads.length, 3)
  assert.deepEqual(itemReads, Array(3).fill(['/projects/project/repair-packages/package/items', '/projects/project/repair-packages/package/items/item/history']).flat())
})

test('leaving acceptance detail cancels the private history read and skips the next item', async () => {
  const controller = new AbortController()
  const started = Promise.withResolvers()
  const pending = Promise.withResolvers()
  const requests = []
  const { acceptanceService } = await load('api/services/acceptanceService', {
    '../client': { apiClient: { async get(path, config) {
      requests.push(path)
      if (path.endsWith('/items')) {
        return { data: { items: ['first', 'second'].map(id => ({ id, state: 'Confirmed', mode: 'Normal' })) } }
      }
      started.resolve(config?.signal)
      return pending.promise
    } } },
    '../queryClient': { webQueryClient: { fetchQuery: async () => [] } },
    './projectQueries': { projectMembersQuery: () => ({}) },
    '../../store/authStore': { useAuthStore: { getState: () => ({ authEpoch: 1 }) } },
    './triageGeometryService': { triageGeometryService: { routes: async () => [] } },
    '../../pages/(sup)/evidence-closeout/acceptanceLabels': await load('pages/(sup)/evidence-closeout/acceptanceLabels'),
  })
  const result = acceptanceService.getCloseoutItems({ project_id: 'project', id: 'package' }, undefined, controller.signal)
  const signal = await started.promise
  controller.abort()
  pending.resolve({ data: { attempts: [] } })
  await assert.rejects(result, { name: 'AbortError' })
  assert.equal(signal, controller.signal)
  assert.deepEqual(requests, [
    '/projects/project/repair-packages/package/items',
    '/projects/project/repair-packages/package/items/first/history',
  ])
})
