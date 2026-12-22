
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

const project = '11111111-1111-4111-8111-111111111111'
const groupId = '22222222-2222-4222-8222-222222222222'
const batchId = '33333333-3333-4333-8333-333333333333'
const defectId = '44444444-4444-4444-8444-444444444444'
const groupTag = '"AAAAAAAAAAE="'
const groupPath = '/projects/' + project + '/defect-groups/' + groupId
const body = {
  assignedToUserId: '55555555-5555-4555-8555-555555555555',
  dueAt: '2099-01-01T09:00:00+07:00',
  instructions: null,
  parentBatchId: null,
  items: [{ defectId, defectVersion: 'AAAAAAAAAAI=', measurementScope: '{}' }],
}

const js = ts.transpileModule(readFileSync(new URL('../src/api/services/defectGroupService.ts', import.meta.url), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText

function load(apiClient) {
  const saved = new Map()
  const user = { id: 'pm-one', role: 'PROJECT_MANAGER' }
  const dep = {
    '../client': { apiClient },
    '../problemDetails': { parseProblemDetails: error => ({ ...error.response?.data, status: error.response?.status ?? 0 }) },
    '@/store/authStore': { useAuthStore: { getState: () => ({ user, authEpoch: 1 }) } },
    '@/types/enums': { RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER' } },
    '@/utils/fieldDueAt': { parseFieldDueAt: Date.parse },
    '@/utils/mapConcurrent': { mapConcurrent: (items, _limit, read) => Promise.all(items.map(read)) },
    '@/utils/taskLocationInstructions': { serializeTaskLocation: (_loc, human) => human },
    '@/utils/proposalMapChainage': { chainageReference: () => null, chainageAtStation: () => null },
    './fieldCreateCommands': {},
    './fieldTaskReadService': { fieldTaskReadService: { detail: apiClient.detail } },
    './triageGeometryService': {},
    './fieldMeasurementTypes': {},
    './surveyService': {},
  }
  const exports = {}
  const storage = { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) }
  new Function('exports', 'require', 'sessionStorage', js)(exports, path => dep[path], storage)
  return { service: exports.defectGroupService, user }
}

const dispatch = { action: 'dispatch', groupId, ifMatch: groupTag, body }
const outcome = { data: { id: batchId, groupId, projectId: project, items: [], progress: {} } }

test('preview uses group precondition, returns blocked points and records no write intent', async () => {
  const { service } = load({ post: async (route, sent, config) => {
    assert.equal(route, groupPath + '/measurement-batches/preview')
    assert.deepEqual(config.headers, { 'If-Match': groupTag })
    assert.deepEqual(sent, body)
    return { data: { groupId, groupVersion: 'AAAAAAAAAAE=', items: [{ defectId, eligible: false }] } }
  } })
  const preview = await service.preview(project, groupId, groupTag, body)
  assert.equal(preview.items[0].eligible, false)
  assert.equal(service.pending(project), null)
})

test('R2 checks the actual task and only repeats GET after a mismatched policy or failed read', async () => {
  const mode = { measurementExecutionMode: 'MEASURE_ONLY', policySetRevisionId: null }
  const item = { ...mode, defectId, fieldTaskId: batchId }
  let writes = 0, reads = 0
  const { service } = load({
    post: async () => { writes++; return { data: { ...outcome.data, items: [item] } } },
    detail: async (p, id) => {
      assert.equal(p, project)
      assert.equal(id, item.fieldTaskId)
      reads++
      if (reads === 1) throw Object.assign(new Error('not found'), { response: { status: 404 } })
      return reads === 2 ? { ...item, policySetRevisionId: groupId } : item
    },
  })
  await assert.rejects(service.send(project, { ...dispatch, body: { ...body, ...mode } }), /not found/)
  await assert.rejects(service.send(project), /không khớp/)
  assert.equal((await service.send(project)).batchId, batchId)
  assert.equal(writes, 1)
  assert.equal(reads, 3)
  assert.equal(service.pending(project), null)
})

test('dispatch retries frozen body, group If-Match and key after lost acknowledgement', async () => {
  const requests = []
  const { service, user } = load({ post: async (...request) => {
    requests.push(structuredClone(request))
    if (requests.length === 1) throw new Error('timeout')
    return outcome
  } })
  await assert.rejects(service.send(project, dispatch), /timeout/)
  assert.equal(service.pending(project).route, groupPath + '/measurement-batches')
  user.id = 'another-pm'
  assert.equal(service.pending(project), null)
  user.id = 'pm-one'
  await assert.rejects(service.send(project, dispatch), /đối soát/)
  assert.deepEqual(await service.send(project), { action: 'dispatch', groupId, batchId })
  assert.deepEqual(requests[0], requests[1])
  assert.equal(service.pending(project), null)
})

test('a known stale group response retires the intent, leaving the next change to the PM', async () => {
  const { service } = load({ post: async () => {
    throw Object.assign(new Error('conflict'), { response: { status: 412, data: { code: 'concurrency_conflict' } } })
  } })
  await assert.rejects(service.send(project, dispatch), /conflict/)
  assert.equal(service.pending(project), null)
})

test('group reads refuse weak If-Match and group pagination uses afterId', async () => {
  const calls = []
  const { service } = load({ get: async (route, config) => {
    calls.push({ route, config })
    if (route.endsWith('/defect-groups')) return { data: { items: [], nextCursor: null } }
    return { data: { id: groupId, projectId: project, version: 'AAAAAAAAAAE=', status: 'ACTIVE', members: [], batchIds: [] },
      headers: { etag: 'W/' + groupTag } }
  } })
  await service.groups(project, groupId)
  assert.equal(calls[0].config.params.afterId, groupId)
  assert.equal((await service.group(project, groupId)).ifMatch, null)
})

test('SUP cannot preview or send a mutation', async () => {
  const { service, user } = load({ post: async () => assert.fail('Unexpected POST') })
  user.role = 'SUPERVISOR'
  await assert.rejects(service.preview(project, groupId, groupTag, body), /Chỉ PM/)
  await assert.rejects(service.send(project, dispatch), /Chỉ PM/)
})


test('membership scans every page and unlocks a defect after removal', async () => {
  const secondGroup = '66666666-6666-4666-8666-666666666666'
  const closedGroup = '77777777-7777-4777-8777-777777777777'
  const withoutGroup = '88888888-8888-4888-8888-888888888888'
  const summary = (id, status = 'ACTIVE') => ({ id, projectId: project, status, displayName: id })
  let removal = null
  const { service } = load({ get: async (route, config) => {
    if (route === groupPath) {
      return { data: { ...summary(groupId), version: 'A', batchIds: [], members: [] }, headers: {} }
    }
    if (route === groupPath.replace(groupId, secondGroup)) {
      return { data: { ...summary(secondGroup), version: 'A', batchIds: [], members: [
        { defectId: defectId.toUpperCase(), removedAt: removal },
        { defectId: withoutGroup, removedAt: '2026-12-20T10:00:00Z' },
      ] }, headers: {} }
    }
    assert.equal(route, '/projects/' + project + '/defect-groups')
    return { data: config.params.afterId === groupId
      ? { items: [summary(secondGroup)], nextCursor: null }
      : { items: [summary(groupId), summary(closedGroup, 'CLOSED')], nextCursor: groupId } }
  } })

  const before = await service.activeMemberships(project)
  assert.equal(before.get(defectId)?.[0].id, secondGroup)
  assert.equal(before.has(withoutGroup), false)

  removal = '2026-12-20T10:00:00Z'
  assert.equal((await service.activeMemberships(project)).has(defectId), false)
})

test('membership rejects incomplete pagination instead of exposing a partial list', async () => {
  const { service } = load({ get: async () => ({ data: { items: [], nextCursor: groupId } }) })
  await assert.rejects(service.activeMemberships(project), /Không tải được đầy đủ danh sách nhóm/)
})
