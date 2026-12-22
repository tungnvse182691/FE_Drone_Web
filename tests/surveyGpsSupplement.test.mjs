import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/surveyActions.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'cjs' })
const availability = await readFile(new URL('../src/pages/(pm)/surveys/surveyActionAvailability.ts', import.meta.url), 'utf8')
const actionsModule = { exports: {} }
new Function('module', (await transform(availability, { loader: 'ts', format: 'cjs' })).code)(actionsModule)

const [a, b, c] = [1, 2, 3].map(n => '00000000-0000-0000-0000-00000000000' + n)
const scope = [{ routeVersionId: 'route', segmentSetId: 'set', segmentIds: ['one'], targetBand: 'SURFACE' }]
const input = { operatorId: 'operator', reason: '  GPS chưa phủ đủ  ', scope }

function fixture() {
  const stored = new Map()
  const posts = [], reads = [], versions = new Map([[a, 'A'], [b, 'B']])
  let epoch = 1, key = 0, send = async () => ({ status: 201, data: { supplementTaskId: b }, headers: {} })
  const state = { user: { id: 'pm', role: 'PROJECT_MANAGER' }, isAuthenticated: true }
  const dependencies = {
    useAuthStore: { getState: () => ({ ...state, authEpoch: epoch }) },
    surveyTimeAtVietnam: value => value + '+07:00',
    taskActions: actionsModule.exports.taskActions,
    validateFutureDueAt: () => '',
    isAxiosError: e => !!e.response,
    sessionStorage: { getItem: k => stored.get(k), setItem: (k, value) => stored.set(k, value), removeItem: k => stored.delete(k) },
    crypto: { randomUUID: () => 'key-' + ++key },
    surveyPlanningService: { async detail(projectId, taskId, kind) {
      reads.push([projectId, taskId, kind])
      return { status: 'SUBMITTED', scope, version: versions.get(taskId) }
    } },
    surveyDatasetService: {
      async listDatasets(taskId) { return { items: [{ id: 'dataset-' + taskId }] } },
      async dataset(id, expected) {
        assert.equal(id, 'dataset-' + expected.taskId)
        assert.equal(expected.projectId, 'project')
        return { dataset: { scope } }
      },
    },
    apiClient: { async post(path, body, config) {
      posts.push({ path, body: JSON.parse(config.transformRequest[0](body)), headers: config.headers })
      return send()
    } },
  }
  const module = { exports: {} }
  new Function('module', ...Object.keys(dependencies), code)(module, ...Object.values(dependencies))
  const { surveyActions, pendingSurveySupplement } = module.exports
  return { post: (task = a, data = input, dataset = 'dataset-' + task) => surveyActions.supplementTask('project', task, dataset, data),
    pending: () => pendingSurveySupplement('project', a), posts, reads, versions, state,
    setSend: fn => { send = fn }, changeSession: () => { epoch++ } }
}

test('supplement follows A → B → C with the source task version and confirmed response', async () => {
  const f = fixture()
  assert.deepEqual(await f.post(), { supplementTaskId: b })
  const fromLocation = '/api/v1/survey-tasks/' + c
  f.setSend(async () => ({ status: 201, data: {}, headers: { location: fromLocation } }))
  assert.deepEqual(await f.post(b), { supplementTaskId: c })
  assert.deepEqual(f.posts.map(({ path, headers }) => [path, headers['If-Match']]),
    [['/survey-tasks/' + a + '/supplements', '"A"'], ['/survey-tasks/' + b + '/supplements', '"B"']])
  assert.deepEqual(f.posts[0].body, { operatorId: 'operator', reason: 'GPS chưa phủ đủ', scope })
  assert.notEqual(f.posts[1].headers['Idempotency-Key'], f.posts[0].headers['Idempotency-Key'])
})

for (const [status, code] of [[412, 'precondition_failed'], [409, 'survey_invalid_state_transition'], [422, 'survey_supplement_due_at_required']]) {
  test('supplement rejection ' + status + ' allows a corrected command with fresh version and key', async () => {
    const f = fixture()
    const error = Object.assign(new Error(code), { response: { status, data: { code } } })
    f.setSend(async () => { throw error })
    await assert.rejects(f.post(), error)
    assert.equal(f.pending(), null)
    f.versions.set(a, 'A2')
    f.setSend(async () => ({ status: 201, data: { supplementTaskId: b }, headers: {} }))
    await f.post(a, { ...input, dueAt: '2032-01-01T12:00' })
    assert.equal(f.posts[1].body.dueAt, '2032-01-01T12:00+07:00')
    assert.equal(f.posts[1].headers['If-Match'], '"A2"')
    assert.notEqual(f.posts[0].headers['Idempotency-Key'], f.posts[1].headers['Idempotency-Key'])
  })
}

test('double submit and unknown response retain the exact original intent for replay', async () => {
  const f = fixture()
  f.setSend(async () => { throw new Error('lost response') })
  const first = f.post()
  await assert.rejects(f.post(), /Đang gửi/)
  await assert.rejects(first, /lost response/)
  await assert.rejects(f.post(a, { ...input, reason: 'changed' }), /Giữ nguyên/)
  f.versions.set(a, 'A2')
  f.setSend(async () => ({ status: 201, data: { supplementTaskId: b }, headers: {} }))
  await f.post()
  assert.equal(f.reads.length, 1)
  assert.deepEqual(f.posts[1], f.posts[0])
  assert.equal(f.pending(), null)
})

test('supplement refuses segments outside the submitted scope and rejects a mismatched Location', async () => {
  const f = fixture()
  await assert.rejects(f.post(a, { ...input, scope: [{ ...scope[0], segmentIds: ['other'] }] }), /Phạm vi bổ sung/)
  assert.equal(f.posts.length, 0)
  f.setSend(async () => ({ status: 201, data: { supplementTaskId: b }, headers: { location: '/api/v1/survey-tasks/' + c } }))
  await assert.rejects(f.post(), /không trả nhiệm vụ bổ sung hợp lệ/)
  assert.ok(f.pending())
})

test('a late supplement response cannot publish a result after the session changes', async () => {
  const f = fixture()
  f.setSend(async () => {
    f.changeSession()
    return { status: 201, data: { supplementTaskId: b }, headers: {} }
  })
  await assert.rejects(f.post(), /Phiên khảo sát đã thay đổi/)
  assert.ok(f.pending())
})

test('supplement rejects a Location for another route and retains its command for reconciliation', async () => {
  const f = fixture()
  f.setSend(async () => ({ status: 201, data: { supplementTaskId: b }, headers: { location: '/other/survey-tasks/' + b } }))
  await assert.rejects(f.post(), /không trả nhiệm vụ bổ sung hợp lệ/)
  assert.ok(f.pending())
})

test('supplement journal is only visible to the authenticated PM that sent it', async () => {
  const f = fixture()
  f.setSend(async () => { throw new Error('lost response') })
  await assert.rejects(f.post(), /lost response/)
  const original = f.pending()
  f.state.isAuthenticated = false
  assert.equal(f.pending(), null)
  f.state.isAuthenticated = true
  f.state.user.role = 'SUPERVISOR'
  assert.equal(f.pending(), null)
  f.state.user = { id: 'other-pm', role: 'PROJECT_MANAGER' }
  assert.equal(f.pending(), null)
  f.state.user.id = 'pm'
  assert.deepEqual(f.pending(), original)
})

for (const [status, code] of [[422,'survey_scope_length_exceeded'],[409,'survey_scope_overlap'],[409,'survey_scope_comparison_required'],[409,'survey_source_scope_invalid']]) {
  test('scope rejection '+code+' preserves ProblemDetails and releases only a fresh supplement', async () => {
    const f=fixture(), error=Object.assign(new Error(code),{response:{status,data:{code,taskId:a}}})
    f.setSend(async()=>{throw error})
    await assert.rejects(f.post(),e=>e===error)
    assert.equal(f.pending(),null)
    const busy=Object.assign(new Error('busy'),{response:{status:503,data:{code:'survey_scope_busy'}}})
    f.setSend(async()=>{throw busy})
    await assert.rejects(f.post(),e=>e===busy)
    const saved=f.pending()
    f.setSend(async()=>{throw error})
    await assert.rejects(f.post(),e=>e===error)
    assert.deepEqual(f.pending(),saved)
    assert.deepEqual(f.posts.at(-1),f.posts.at(-2))
  })
}
test('503 supplement retry preserves payload/key and does not block another source task', async()=>{
  const f=fixture(), busy=Object.assign(new Error('busy'),{response:{status:503,data:{code:'survey_scope_busy'}}})
  f.setSend(async()=>{throw busy});await assert.rejects(f.post(),e=>e===busy)
  f.setSend(async()=>({status:201,data:{supplementTaskId:c},headers:{}}))
  await f.post(b)
  assert.ok(f.pending())
  f.setSend(async()=>({status:201,data:{supplementTaskId:b},headers:{}}))
  await f.post()
  assert.deepEqual(f.posts[0],f.posts[2])
})
