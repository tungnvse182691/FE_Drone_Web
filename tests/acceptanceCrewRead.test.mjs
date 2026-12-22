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
    './acceptanceExecutionTime': await load('api/services/acceptanceExecutionTime'),
  }
  dependencies['../queryClient'] = await load('api/queryClient', dependencies)
  const { webQueryClient } = dependencies['../queryClient']
  t.after(() => webQueryClient.clear())
  dependencies['./projectService'] = await load('api/services/projectService', dependencies)
  dependencies['./projectQueries'] = await load('api/services/projectQueries', dependencies)
  const { readProposalCoverage } = await load('api/services/proposalReadModel', dependencies)
  const { acceptanceService } = await load('api/services/acceptanceService', dependencies)
  const detail = { pkg: { project_id: 'project', id: 'package' }, items: [{ id: 'item', state: 'Confirmed', mode: 'Normal' }] }
  const closeout = async () => (await acceptanceService.getCloseoutItems(detail)).items[0]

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
  assert.deepEqual(itemReads, Array(3).fill('/projects/project/repair-packages/package/items/item/history'))
})

test('leaving acceptance detail cancels the private history read and skips the next item', async () => {
  const controller = new AbortController()
  const started = Promise.withResolvers()
  const pending = Promise.withResolvers()
  const requests = []
  const { acceptanceService } = await load('api/services/acceptanceService', {
    '../client': { apiClient: { async get(path, config) {
      requests.push(path)
      started.resolve(config?.signal)
      return pending.promise
    } } },
    '../queryClient': { webQueryClient: { fetchQuery: async () => [] } },
    './projectQueries': { projectMembersQuery: () => ({}) },
    '../../store/authStore': { useAuthStore: { getState: () => ({ authEpoch: 1 }) } },
    './triageGeometryService': { triageGeometryService: { routes: async () => [] } },
    '../../pages/(sup)/evidence-closeout/acceptanceLabels': await load('pages/(sup)/evidence-closeout/acceptanceLabels'),
  })
  const detail = {
    pkg: { project_id: 'project', id: 'package' },
    items: ['first', 'second'].map(id => ({ id, state: 'Confirmed', mode: 'Normal' })),
  }
  const result = acceptanceService.getCloseoutItems(detail, undefined, controller.signal)
  const signal = await started.promise
  controller.abort()
  pending.resolve({ data: { attempts: [] } })
  await assert.rejects(result, { name: 'AbortError' })
  assert.equal(signal, controller.signal)
  assert.deepEqual(requests, [
    '/projects/project/repair-packages/package/items/first/history',
  ])
})

test('closeout lineage shares the verified history and current submission within one detail load', async () => {
  const calls = []
  const auth = { authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }
  const submission = { id: 'current', taskId: 'task', revision: 2, evidence: [], measurements: [{ value: 12 }] }
  const history = {
    item: { id: 'item', projectId: 'origin-project', currentBinding: { taskId: 'task', assignmentId: 'assignment' } },
    intakeSubmissions: [
      { submissionId: 'current', taskId: 'task', effective: true },
      { submissionId: 'previous', taskId: 'previous-task', effective: false },
    ],
  }
  const { acceptanceService } = await load('api/services/acceptanceService', {
    '../client': { apiClient: { async get(path) {
      calls.push(path)
      return { data: history }
    } } },
    '../queryClient': { webQueryClient: { fetchQuery: async () => [] } },
    '../../store/authStore': { useAuthStore: { getState: () => auth } },
    '../../utils/mapConcurrent': await load('utils/mapConcurrent'),
    './projectQueries': { projectMembersQuery: () => ({}) },
    './taskAssigneeService': await load('api/services/taskAssigneeService'),
    './acceptanceExecutionTime': await load('api/services/acceptanceExecutionTime'),
    './triageGeometryService': { triageGeometryService: { routes: async () => [] } },
    './fieldTaskReadService': { fieldTaskReadService: {
      detail: async () => null,
      history: async () => ({ assignments: [], events: [] }),
      submission: async (projectId, taskId, id, signal, repair) => {
        calls.push([projectId, repair.packageId, repair.itemId, taskId, id])
        return id === 'current' ? submission : { id, taskId, revision: 1, evidence: [], measurements: [] }
      },
    } },
    '../../pages/(sup)/evidence-closeout/acceptanceLabels': await load('pages/(sup)/evidence-closeout/acceptanceLabels'),
  })
  const historyPath = '/projects/project/repair-packages/package/items/item/history'
  const currentPath = ['project', 'package', 'item', 'task', 'current']
  const previousPath = ['project', 'package', 'item', 'previous-task', 'previous']
  const detail = { pkg: { project_id: 'project', id: 'package' }, items: [{ id: 'item', mode: 'FastTrack', state: 'Reviewed' }] }
  const closeout = await acceptanceService.getCloseoutItems(detail)
  const source = closeout.lineageSources?.get('item')
  const read = await acceptanceService.getSubmissionLineage('project', 'package', 'item', undefined, true, source)
  assert.deepEqual(calls, [historyPath, currentPath, previousPath])
  assert.equal(read.originProjectId, 'origin-project')
  assert.deepEqual(read.versions.find(row => row.effective).measurements, submission.measurements)
  const refreshed = await acceptanceService.getSubmissionLineage('project', 'package', 'item')
  assert.deepEqual(refreshed, read)
  assert.deepEqual(calls.slice(3), [historyPath, currentPath, previousPath])
  calls.length = 0
  await acceptanceService.getSubmissionLineage('other-project', 'package', 'item', undefined, false, source)
  assert.deepEqual(calls, ['/projects/other-project/repair-packages/package/items/item/history'])
  calls.length = 0
  auth.user = { id: 'sup', role: 'SUPERVISOR' }
  await acceptanceService.getSubmissionLineage('project', 'package', 'item', undefined, false, source)
  assert.deepEqual(calls, [historyPath])
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(acceptanceService.getSubmissionLineage('project', 'package', 'item', controller.signal, true, source), { name: 'AbortError' })
  assert.deepEqual(calls, [historyPath])
})

test('each acceptance detail reload reads one complete item collection for the summary and the detail', async () => {
  const projectId = '12753989-6f39-4bb7-9c8e-47b651360c2f'
  const packageId = '96ca4214-ddea-4abd-a456-61055d3cd33e'
  const path = '/projects/' + projectId + '/repair-packages/' + packageId
  const auth = { authEpoch: 1, user: { id: 'sup', role: 'SUPERVISOR' } }
  const cursors = []
  let version = 'first'
  const dependencies = {
    '../client': { apiClient: { async get(url, config) {
      if (url === '/projects') return { data: { items: [{ projectId, name: 'Dự án' }] } }
      if (url === '/projects/' + projectId + '/repair-packages') return { data: { items: [{ id: packageId, projectId }] } }
      if (url === path + '/planning') return { data: { id: packageId, name: 'Kế hoạch' } }
      if (url === path + '/items') {
        const cursor = config?.params?.cursor
        cursors.push(cursor ?? null)
        const item = { id: cursor ? 'second' : 'first', projectId, obligationId: 'o-' + cursor, state: 'Confirmed', mode: 'Normal', version }
        return { data: { items: [item], nextCursor: cursor ? null : 'next' } }
      }
      if (url.endsWith('/history')) return { data: { attempts: [] } }
      assert.fail(url)
    } } },
    '../queryClient': { webQueryClient: { fetchQuery: async () => [] } },
    '../../store/authStore': { useAuthStore: { getState: () => auth } },
    '../../utils/mapConcurrent': await load('utils/mapConcurrent'),
    './projectQueries': { projectMembersQuery: () => ({}) },
    './taskAssigneeService': await load('api/services/taskAssigneeService'),
    './acceptanceExecutionTime': await load('api/services/acceptanceExecutionTime'),
    './triageGeometryService': { triageGeometryService: { routes: async () => [] } },
    '../../pages/(sup)/evidence-closeout/acceptanceLabels': await load('pages/(sup)/evidence-closeout/acceptanceLabels'),
  }
  dependencies['./workflowCollection'] = await load('api/services/workflowCollection', dependencies)
  dependencies['./repairWorkflowService'] = await load('api/services/repairWorkflowService', dependencies)
  const { acceptanceService } = await load('api/services/acceptanceService', dependencies)
  const readDetail = async () => {
    const detail = await acceptanceService.getAcceptancePackageById(packageId, projectId)
    return { pkg: detail.pkg, items: (await acceptanceService.getCloseoutItems(detail)).items }
  }

  const first = await readDetail()
  assert.deepEqual(cursors, [null, 'next'])
  assert.equal(first.pkg.total_items, 2)
  assert.deepEqual(first.items.map(item => [item.id, item.item_version]), [['first', 'first'], ['second', 'first']])
  version = 'refreshed'
  const refreshed = await readDetail()
  assert.deepEqual(cursors, [null, 'next', null, 'next'])
  assert.deepEqual(refreshed.items.map(item => item.item_version), ['refreshed', 'refreshed'])
})

test('explicit acceptance detail distinguishes ineligible, missing, mixed states and transport failure without widening queue', async () => {
  const projectId = '12753989-6f39-4bb7-9c8e-47b651360c2f'
  const packageId = '96ca4214-ddea-4abd-a456-61055d3cd33e'
  const path = '/projects/' + projectId + '/repair-packages/' + packageId
  const auth = { authEpoch: 1, user: { id: 'sup', role: 'SUPERVISOR' } }
  const cursors = []
  let version = 'first', state = 'Assigned', missing = false, failure = false
  const dependencies = {
    '../client': { apiClient: { async get(url, config) {
      if (url === '/projects') return { data: { items: [{ projectId, name: 'Dự án' }] } }
      if (url === '/projects/' + projectId + '/repair-packages') return { data: { items: missing ? [] : [{ id: packageId, projectId }] } }
      if (url === path + '/planning') return { data: { id: packageId, name: 'Kế hoạch' } }
      if (url === path + '/items') {
        if (failure) throw new Error('Transport unavailable')
        const cursor = config?.params?.cursor
        cursors.push(cursor ?? null)
        const item = { id: cursor ? 'second' : 'first', projectId, obligationId: 'o-' + cursor, state: cursor ? state : 'Assigned', mode: 'Normal', version }
        return { data: { items: [item], nextCursor: cursor ? null : 'next' } }
      }
      if (url.endsWith('/history')) return { data: { attempts: [] } }
      assert.fail(url)
    } } },
    '../queryClient': { webQueryClient: { fetchQuery: async () => [] } },
    '../../store/authStore': { useAuthStore: { getState: () => auth } },
    '../../utils/mapConcurrent': await load('utils/mapConcurrent'),
    './projectQueries': { projectMembersQuery: () => ({}) },
    './taskAssigneeService': await load('api/services/taskAssigneeService'),
    './acceptanceExecutionTime': await load('api/services/acceptanceExecutionTime'),
    './triageGeometryService': { triageGeometryService: { routes: async () => [] } },
    '../../pages/(sup)/evidence-closeout/acceptanceLabels': await load('pages/(sup)/evidence-closeout/acceptanceLabels'),
  }
  dependencies['./workflowCollection'] = await load('api/services/workflowCollection', dependencies)
  dependencies['./repairWorkflowService'] = await load('api/services/repairWorkflowService', dependencies)
  const { acceptanceService } = await load('api/services/acceptanceService', dependencies)
  assert.deepEqual(await acceptanceService.getAcceptancePackages({projectId}), [])
  await assert.rejects(acceptanceService.getAcceptancePackageById(packageId,projectId), /chưa đủ điều kiện/)
  missing=true
  assert.equal(await acceptanceService.getAcceptancePackageById(packageId,projectId), null)
  missing=false;failure=true
  await assert.rejects(acceptanceService.getAcceptancePackageById(packageId,projectId), /Transport unavailable/)
  failure=false;state='Confirmed'
  const detail=await acceptanceService.getAcceptancePackageById(packageId,projectId)
  assert.deepEqual(detail.items.map(item=>item.state), ['Assigned','Confirmed'])
  assert.deepEqual((await acceptanceService.getCloseoutItems(detail)).items.map(item=>item.id), ['second'])
})
