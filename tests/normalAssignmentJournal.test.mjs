import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/repairService.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import\s+[\s\S]*?from ['"][^'"\n]+['"]\r?\n/gm, ''), { loader: 'ts', format: 'cjs' })
const etagSource = await readFile(new URL('../src/api/versionEtag.ts', import.meta.url), 'utf8')
const etagModule = { exports: {} }
new Function('module', (await transform(etagSource, { loader: 'ts', format: 'cjs' })).code)(etagModule)
const timeSource = await readFile(new URL('../src/utils/fieldDueAt.ts', import.meta.url), 'utf8')
const timeModule = { exports: {} }
new Function('module', (await transform(timeSource, { loader: 'ts', format: 'cjs' })).code)(timeModule)
const codec = {exports:{}}
new Function('module', (await transform(await readFile(new URL('../src/utils/taskLocationInstructions.ts', import.meta.url),'utf8'),{loader:'ts',format:'cjs'})).code)(codec)
const scope = { projectId: 'project', packageId: 'package', itemId: 'item' }
const input = { ...scope, defectId: 'defect', crewId: 'crew', crewName: 'Đội thi công', dueAt: '2027-01-01T12:00:00Z',
  instructions: 'Bảo đảm an toàn', sourceKind: 'REPORTER', pins: { segmentSetId: 'set' } }
const itemPath = '/projects/project/repair-packages/package/items/item'
const taskPath = '/projects/project/field-inspection-tasks/task'
const receipt = { itemId: 'item', obligationId: 'obligation', taskId: 'task', assignmentId: 'assignment' }

const outOfScopeIssue = 'Fixture không có phạm vi chính thức'
function fixture(location = null) {
  const journal = new Map()
  const sessionStorage = {
    get length() { return journal.size }, key: index => [...journal.keys()][index] ?? null,
    getItem: key => journal.get(key) ?? null, setItem: (key, value) => journal.set(key, value),
    removeItem: key => journal.delete(key),
  }
  let state = { user: { id: 'pm', role: 'PROJECT_MANAGER' }, isAuthenticated: true, authEpoch: 1 }
  const posts = [], gets = []
  const item = { id: 'item', projectId: 'project', defectId: 'defect', obligationId: 'obligation',
    mode: 'Normal', version: 'before', state: 'ReadyToAssign', currentBinding: null }
  const task = { id: 'task', projectId: 'project', defectId: 'defect', assignedToUserId: 'crew', assignmentId: 'assignment' }
  const commit = () => { item.state = 'Assigned'; item.version = 'after'; item.currentBinding = { taskId: 'task', assignmentId: 'assignment' } }
  let send = async () => { commit(); return { data: receipt } }
  let taskRead = async () => ({ data: { ...task } })
  let keys = 0
  const apiClient = {
    async get(path) {
      gets.push(path)
      if (path === itemPath) return { data: { ...item }, headers: { etag: `W/"${item.version}"` } }
      if (path === taskPath) return taskRead()
      assert.equal(path, '/projects/project/defects/defect')
      return { data: { id: 'defect', version: 'defect-version', roadSectionVersionId: 'route' } }
    },
    async post(path, body, config) {
      const wireBody = config.transformRequest?.[0](body) ?? JSON.stringify(body)
      posts.push({ path, body: JSON.parse(wireBody), headers: config.headers, journal: [...journal.values()].map(JSON.parse) })
      return send()
    },
  }
  const reload = () => {
    const mod = { exports: {} }
    new Function('module', 'apiClient', 'parseFieldDueAt', 'formatFieldDueAt', 'sessionStorage', 'crypto', 'useAuthStore', 'verifiedVersionEtag', 'readRepairLocation', 'serializeTaskLocation', 'parseTaskLocation', code)(
      mod, apiClient, timeModule.exports.parseFieldDueAt, timeModule.exports.formatFieldDueAt, sessionStorage, { randomUUID: () => `command-${++keys}` }, { getState: () => state }, etagModule.exports.verifiedVersionEtag, async () => ({location,issue: outOfScopeIssue}), codec.exports.serializeTaskLocation, codec.exports.parseTaskLocation)
    return mod.exports.repairService
  }
  return { reload, posts, gets, journal, item, task, commit,
    switchAccount: id => { state = { ...state, authEpoch: state.authEpoch + 1, user: { ...state.user, id } } },
    setSend: fn => { send = fn }, setTaskRead: fn => { taskRead = fn } }
}

test('persists the command before sending and clears it after verifying item, task and assignee', async () => {
  const f = fixture()
  const result = await f.reload().assignNormalItem(input)
  assert.equal(result.taskId, 'task')
  assert.equal(result.taskAssignee, 'crew')
  assert.equal(f.posts.length, 1)
  const [post] = f.posts
  assert.equal(post.path, `${itemPath}/assign`)
  assert.equal(post.body.task.dueAt, '2027-01-01T19:00:00.000+07:00')
  assert.equal(post.headers['If-Match'], '"before"')
  assert.equal(post.journal[0].version, post.headers['If-Match'])
  assert.equal(post.journal[0].key, post.headers['Idempotency-Key'])
  assert.deepEqual(post.journal[0].body, post.body)
  assert.deepEqual(f.gets.slice(-2), [itemPath, taskPath])
  assert.equal(f.journal.size, 0)
})

test('a definitive backend rejection releases the journal and permits a new command', async () => {
  const f = fixture(), service = f.reload()
  const rejection = Object.assign(new Error('stale'), { response: { status: 409, data: { code: 'concurrency_conflict' } } })
  f.setSend(async () => { throw rejection })
  await assert.rejects(service.assignNormalItem(input), error => error === rejection)
  assert.equal(f.journal.size, 0)
  f.item.version = 'fresh'
  f.setSend(async () => { f.commit(); return { data: receipt } })
  await service.assignNormalItem(input)
  assert.equal(f.posts[1].headers['If-Match'], '"fresh"')
  assert.notEqual(f.posts[1].headers['Idempotency-Key'], f.posts[0].headers['Idempotency-Key'])
})

test('lost POST response survives reload and replays only on explicit reconciliation, with identical headers and body', async () => {
  const f = fixture()
  f.setSend(async () => { f.commit(); throw new Error('network') })
  await assert.rejects(f.reload().assignNormalItem(input))
  const service = f.reload()
  assert.equal(service.pendingNormalAssignments().length, 1)
  assert.equal(service.pendingNormalAssignments()[0].taskId, null)
  assert.equal(f.posts.length, 1)
  f.switchAccount('other')
  assert.deepEqual(service.pendingNormalAssignments(), [])
  await assert.rejects(service.reconcileNormalAssignment(scope))
  f.switchAccount('pm')
  await assert.rejects(service.assignNormalItem({ ...input, crewId: 'another-crew' }))
  assert.equal(f.posts.length, 1)
  f.setSend(async () => ({ data: receipt }))
  assert.equal((await service.reconcileNormalAssignment(scope)).taskId, 'task')
  assert.equal(f.posts.length, 2)
  assert.deepEqual(f.posts[0], f.posts[1])
  assert.equal(f.journal.size, 0)
})

test('a denied replay before receipt access keeps the original pending command', async () => {
  const f = fixture()
  f.setSend(async () => { throw new Error('network') })
  await assert.rejects(f.reload().assignNormalItem(input))
  f.setSend(async () => { throw Object.assign(new Error('forbidden'), { response: { status: 403 } }) })
  await assert.rejects(f.reload().reconcileNormalAssignment(scope))
  assert.equal(f.reload().pendingNormalAssignments().length, 1)
  assert.deepEqual(f.posts[0], f.posts[1])
})

test('lost readback persists the receipt and reload reconciles with GET only', async () => {
  const f = fixture()
  f.setTaskRead(async () => { throw new Error('read timeout') })
  await assert.rejects(f.reload().assignNormalItem(input))
  const service = f.reload()
  assert.equal(service.pendingNormalAssignments()[0].taskId, 'task')
  f.setTaskRead(async () => ({ data: f.task }))
  assert.equal((await service.reconcileNormalAssignment(scope)).taskId, 'task')
  assert.equal(f.posts.length, 1)
  assert.equal(f.journal.size, 0)
})

test('rejects wrong item binding, task assignment and crew while keeping the receipt', async () => {
  const f = fixture()
  f.setSend(async () => { f.commit(); f.item.currentBinding.taskId = 'different-task'; return { data: receipt } })
  const service = f.reload()
  await assert.rejects(service.assignNormalItem(input))
  f.item.currentBinding.taskId = 'task'
  f.task.assignmentId = 'different-assignment'
  await assert.rejects(service.reconcileNormalAssignment(scope))
  f.task.assignmentId = 'assignment'
  f.task.assignedToUserId = 'different-crew'
  await assert.rejects(service.reconcileNormalAssignment(scope))
  assert.equal(f.journal.size, 1)
  assert.equal(f.posts.length, 1)
})

test('double-clicking submit or reconcile only sends one POST per operation', async () => {
  const f = fixture(), service = f.reload()
  f.setSend(async () => { throw new Error('network') })
  await Promise.allSettled([service.assignNormalItem(input), service.assignNormalItem(input)])
  assert.equal(f.posts.length, 1)
  f.setSend(async () => { f.commit(); return { data: receipt } })
  const outcomes = await Promise.allSettled([service.reconcileNormalAssignment(scope), service.reconcileNormalAssignment(scope)])
  assert.deepEqual(outcomes.map(outcome => outcome.status).sort(), ['fulfilled', 'rejected'])
  assert.equal(f.posts.length, 2)
})


test('new Normal location instructions survive lost response and mismatched readback without changing journal', async () => {
  const location = {kind:'repair',itemId:'11111111-1111-4111-8111-111111111111',routeVersionId:'22222222-2222-4222-8222-222222222222',segmentSetId:null,frame:'UNKNOWN',fromMeters:201,toMeters:221,fromOffset:null,toOffset:null,offsetFromMeters:2,offsetToMeters:3}
  const f = fixture(location)
  f.setSend(async () => {f.commit();throw Error('response lost')})
  await assert.rejects(f.reload().assignNormalItem(input),/response lost/)
  const original = f.posts[0]
  assert.equal(codec.exports.parseTaskLocation(original.body.task.instructions,'NORMAL').location.fromMeters,201)
  assert.equal(original.body.reason,input.instructions)
  assert.deepEqual(JSON.parse(original.body.task.measurementScope),{})
  f.setSend(async () => ({data:receipt}))
  await assert.rejects(f.reload().reconcileNormalAssignment(scope),/Chỉ dẫn vị trí/)
  assert.equal(f.journal.size,1)
  assert.deepEqual(f.posts[1],original)
  Object.assign(f.task,{instructions:original.body.task.instructions,routeVersionId:original.body.task.routeVersionId,segmentSetId:original.body.task.segmentSetId})
  await f.reload().reconcileNormalAssignment(scope)
  assert.equal(f.posts.length,2)
  assert.equal(f.journal.size,0)
})
