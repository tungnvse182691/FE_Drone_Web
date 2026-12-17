import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { AxiosError, isAxiosError } from 'axios'
import React from 'react'

async function load(path, dependencies = {}) {
  const source = await readFile(new URL('../src/' + path, import.meta.url), 'utf8')
  const { code } = await transform(source.replace(/^import .*$/gm, ''), {
    loader: path.endsWith('tsx') ? 'tsx' : 'ts', format: 'cjs',
  })
  const module = { exports: {} }
  new Function('module', ...Object.keys(dependencies), code)(module, ...Object.values(dependencies))
  return module.exports
}

const calls = []
const { crewTaskService, crewProblem, resultETag } = await load('api/services/crewTaskService.ts', {
  isAxiosError,
  apiClient: {
    post: async (path, body, options) => {
      calls.push([path, body, options.headers])
      return { data: {} }
    },
    get: async (path, { params }) => {
      assert.equal(path, '/projects/project/results')
      assert.equal(params.taskId, 'task')
      return { data: params.cursor
        ? { items: [{ resultId: 'target', taskId: 'task', version: 'crew-6' }], nextCursor: null }
        : { items: [{ resultId: 'target', taskId: 'other-task', version: 'wrong' }], nextCursor: 'next' } }
    },
  },
})

const endsAt = '2099-01-10T01:00:00.000Z'
const ids = ['a', 'b', 'c', 'd', 'e']
const body = { kind: 'MEASURE', routeId: 'route', defectIds: ids, verificationTargets: [], endsAt }

test('W19 sends five same-route defects, and W20 sends the W18 ETag and pinned policy', async () => {
  await crewTaskService.create('project', { body, key: 'draft-key' })
  await crewTaskService.assign('project', 'task', {
    body: { crewId: 'crew-user-id', expectedRevisionId: 'policy' }, key: 'offer-key', etag: '"crew-3"',
  })
  assert.deepEqual(calls.splice(0), [
    ['/projects/project/crew-tasks', body, { 'Idempotency-Key': 'draft-key' }],
    ['/projects/project/crew-tasks/task/assign', { crewId: 'crew-user-id', expectedRevisionId: 'policy' },
      { 'Idempotency-Key': 'offer-key', 'If-Match': '"crew-3"' }],
  ])
})

test('W23 reads the matching task and result before using the per-result version', async () => {
  const result = await crewTaskService.result('project', 'task', 'target')
  const decision = { decision: 'VERIFY_AGAIN', reason: 'Confirm current site condition' }
  await crewTaskService.review('project', result.resultId, {
    body: decision, key: 'review-key', etag: resultETag(result.version),
  })
  assert.deepEqual(calls.splice(0), [
    ['/projects/project/results/target/review', decision, { 'Idempotency-Key': 'review-key', 'If-Match': '"crew-6"' }],
  ])
})

test('W28 dispatches the entire plan with both revision IDs and the package ETag', async () => {
  const packageBody = { crewId: 'crew', planRevisionId: 'plan', expectedRevisionId: 'policy', endsAt }
  await crewTaskService.dispatch('project', 'package', { body: packageBody, key: 'dispatch-key', etag: '"plan-2"' })
  assert.deepEqual(calls.splice(0), [
    ['/projects/project/repair-packages/package/dispatch', packageBody,
      { 'Idempotency-Key': 'dispatch-key', 'If-Match': '"plan-2"' }],
  ])
})

test('W20 recovery preserves the holder and exact defect row from problem details', () => {
  const problem = crewProblem(new AxiosError('Conflict', undefined, undefined, undefined, {
    status: 409,
    data: {
      code: 'route_busy', heldByTaskId: 'holder', correlationId: 'corr',
      issues: [{ section: 'defects', field: 'version', reason: 'snapshot_outdated', defectId: 'b' }],
    },
  }))
  assert.equal(problem.holder, 'holder')
  assert.equal(problem.issues[0].defectId, 'b')
  assert.match(problem.message, /route_busy.*corr/)
  assert.equal(problem.uncertain, false)
})

const draftStore = new Map()
const fieldIdentity = await load('pages/(pm)/field-tasks/fieldDraftIdentity.ts', {
  sessionStorage: {
    setItem: (key, value) => draftStore.set(key, value),
    getItem: key => draftStore.get(key) ?? null,
    removeItem: key => draftStore.delete(key),
  },
})
// W18.cases.json from the B09 backend handoff.
const w18Id = suffix => '00000000-0000-0000-0000-' + suffix.padStart(12, '0')
const reporterPoint = (report, point) => ({ caseId: w18Id('c9'), reportId: w18Id(report), pointId: w18Id(point) })
const w18Cases = {
  expected: [reporterPoint('12d', '191'), reporterPoint('12e', '192')],
  differentReport: [reporterPoint('12d', '191'), reporterPoint('12f', '193')],
  followUp: [{ sourceResultId: w18Id('1f5'), pointId: w18Id('191') }],
}
const upperTarget = target => Object.fromEntries(Object.entries(target).map(([key, value]) => [key, value.toUpperCase()]))
const w18Task = { routeId: 'route', projectId: 'p', taskId: 't', endsAt, kind: 'FIELD', state: 'DRAFT', actions: ['ASSIGN'],
  verificationTargets: w18Cases.expected }

test('B09 W18 reconciles exact Reporter and follow-up UUID keys from the handoff', () => {
  const { saveFieldDraft, readFieldDraft, fieldDraftIssue, clearFieldDraft, fieldTargets } = fieldIdentity
  saveFieldDraft('1:pm', 'p', 't', w18Task)
  assert.equal(readFieldDraft('1:pm', 'other', 't'), undefined)
  assert.equal(readFieldDraft('2:pm', 'p', 't'), undefined)
  const draft = readFieldDraft('1:pm', 'p', 't')
  assert.equal(fieldDraftIssue(draft, { ...w18Task, verificationTargets: [...w18Cases.expected].reverse().map(upperTarget) }), null)
  const difference = fieldDraftIssue(draft, { ...w18Task, verificationTargets: w18Cases.differentReport })
  assert.match(difference, /Thiếu .*00000000012e.*Thừa .*00000000012f/u)
  const [a, b] = w18Cases.expected
  const [followUp] = w18Cases.followUp
  assert.ok(fieldDraftIssue(draft, { ...w18Task, verificationTargets: [a, { ...b, reportId: followUp.sourceResultId }] }))
  assert.match(fieldDraftIssue(draft, { ...w18Task, verificationTargets: [a, { ...b, pointId: a.pointId.toUpperCase() }] }), /Trùng điểm/u)
  for (const verificationTargets of [undefined, [], [a], [a, b, reporterPoint('130', '194')], [a, { pointId: b.pointId }], [b, followUp], [a, { ...followUp, caseId: a.caseId }], w18Cases.followUp]) {
    assert.ok(fieldDraftIssue(draft, { ...w18Task, verificationTargets }))
  }
  assert.equal(fieldDraftIssue({ ...draft, verificationTargets: w18Cases.followUp },
    { ...w18Task, verificationTargets: w18Cases.followUp.map(upperTarget) }), null)
  assert.match(fieldTargets(w18Cases.followUp).rows[0], /Kết quả nguồn .*0000000001f5/u)
  for (const changes of [{ kind: 'MEASURE' }, { state: 'OFFERED' }, { actions: [] }, { routeId: 'other' }, { endsAt: '2000-01-01T00:00:00Z' }]) {
    assert.ok(fieldDraftIssue(draft, { ...w18Task, ...changes }))
  }
  clearFieldDraft('1:pm', 'p', 't')
  assert.equal(readFieldDraft('1:pm', 'p', 't'), undefined)
  assert.equal(fieldDraftIssue(undefined, w18Task), null)
  assert.ok(fieldDraftIssue(null, w18Task))
})

const { matchesDraft, selectableDefect, CrewMeasureForm } = await load('pages/(pm)/field-tasks/CrewMeasureForm.tsx', {
  React, crewProblem, ...fieldIdentity,
  verificationCaseService: { dispatchRoute: async (session, projectId, target, routeId) => {
    dispatchReads.push({ session, projectId, target, routeId })
    return { routeId, geometryVersion: freshGeometry }
  } },
  confirmCrewOffer: async (_project, _task, _route, command, receipt) => {
    assert.equal(command.etag, '"crew-1"')
    assert.equal(command.body.crewId, 'crew')
    assert.equal(receipt.state, 'OFFERED')
  },
  crewTaskService: {
    ...crewTaskService,
    detail: async () => ({
      task: { ...form.draft.expected, verificationTargets: savedTargets ?? form.draft.expected.verificationTargets, state: 'DRAFT', defects: form.draft.expected.kind === 'FIELD' ? [] : rows, actions: ['ASSIGN'] },
      etag: '"crew-1"',
    }),
  },
  useRef: current => ({ current }), useLayoutEffect: effect => { effect() },
  useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
  useCrewSession: () => ({
    get value() { return form }, update: update => { form = update(form) }, clear: () => { cleared = true },
  }),
  useCrewCommand: scope => ({ run: async (request, _send, readback) => {
    const creating = scope.endsWith(':create')
    if (creating) submitted = request.body
    else offers++
    const finish = await readback({ taskId: 'task', state: creating ? 'DRAFT' : 'OFFERED' }, request)
    finish()
  } }),
  useQueryClient: () => ({ invalidateQueries: async () => {} }),
  useQuery: ({ queryKey }) => ({
    data: queryKey.includes('verification-dispatch') ? { routeId: 'route', geometryVersion: 'reviewed' }
      : queryKey.at(-2) === 'route' ? { routeId: 'route', sourceCurrent: true }
      : queryKey.at(-2) === 'crews' ? [{ userId: 'crew' }] : { ready: true, current: { revisionId: 'policy' } },
    refetch: async () => {},
  }),
  useInfiniteQuery: () => ({
    data: { pages: [{ items: rows.slice(0, 2) }, { items: [...rows.slice(2), rows[0], invalid] }] },
  }),
  Link: () => null, CrewError: () => null, routeName: () => 'Route', parseFieldDueAt: () => Date.now() + 10000,
  fieldTimeInput: () => '', crewInput: '', crewPanel: '',
})
const rows = ids.map(defectId => ({
  defectId, version: '1', state: 'VERIFIED', canAssignMeasurement: true, point: { latitude: 10.3, longitude: 106 },
}))
const invalid = { ...rows[0], defectId: 'invalid', point: { latitude: 91, longitude: 106 } }
let form = { picks: {}, due: endsAt, crewId: 'crew', revisionId: 'policy' }
let submitted
let cleared = false
let freshGeometry = 'reviewed'
let savedTargets
let offers = 0
const dispatchReads = []

function find(node, predicate) {
  if (!React.isValidElement(node)) return undefined
  if (predicate(node)) return node
  return React.Children.toArray(node.props.children).map(child => find(child, predicate)).find(Boolean)
}

test('B09 reopened FIELD drafts require manual review and reject a local mismatch', async () => {
  const selections = []
  let stateIndex = 0
  let fresh = { task: w18Task, etag: 'W/"crew-9"' }
  const sent = []
  const errors = []
  const { CrewAssignment } = await load('pages/(pm)/field-tasks/CrewTaskDetail.tsx', {
    React, crewProblem, ...fieldIdentity,
    CrewError: () => null, crewInput: '', crewPanel: '',
    crewTaskService: {
      detail: async (projectId, taskId) => {
        assert.equal(projectId, 'p')
        assert.equal(taskId, 't')
        return fresh
      },
      assign: async (_projectId, _taskId, command) => sent.push(command),
    },
    confirmCrewOffer: async () => {},
    useCrewCommand: () => ({ run: async (request, send) => send({ ...request, key: 'w20-key' }) }),
    useState: initial => {
      const index = stateIndex++
      if (!(index in selections)) selections[index] = initial
      return [selections[index], value => { selections[index] = value }]
    },
    useQuery: ({ queryKey }) => ({
      data: queryKey.includes('policy') ? { ready: true, current: { revisionId: 'policy' } } : [{ userId: 'crew' }],
      refetch: async () => {},
    }),
  })
  const render = () => {
    stateIndex = 0
    return CrewAssignment({ projectId: 'p', scope: 'cross-device', detail: { task: w18Task, etag: 'W/"crew-9"' },
      blocked: false, onError: async error => errors.push(error), onAssigned: () => {} })
  }
  const submit = panel => panel.props.onSubmit({ preventDefault() {} })
  const button = panel => find(panel, node => node.type === 'button' && node.props.type === 'submit')
  const checkbox = panel => find(panel, node => node.type === 'input' && node.props.type === 'checkbox')
  find(render(), node => node.type === 'select').props.onChange({ target: { value: 'crew' } })
  assert.equal(button(render()).props.disabled, true)
  await submit(render())
  assert.equal(sent.length, 0)

  checkbox(render()).props.onChange({ target: { checked: true } })
  assert.equal(button(render()).props.disabled, false)
  assert.equal(sent.length, 0)
  fresh = { ...fresh, task: { ...w18Task, verificationTargets: w18Cases.differentReport } }
  await submit(render())
  assert.match(errors.pop().message, /Điểm đã lưu khác/u)
  assert.equal(sent.length, 0)

  fieldIdentity.saveFieldDraft('cross-device', 'p', 't', fresh.task)
  assert.equal(checkbox(render()), undefined)
  assert.equal(button(render()).props.disabled, true)
  await submit(render())
  assert.equal(sent.length, 0)

  fieldIdentity.clearFieldDraft('cross-device', 'p', 't')
  fresh = { task: w18Task, etag: 'W/"crew-10"' }
  checkbox(render()).props.onChange({ target: { checked: true } })
  await submit(render())
  assert.match(errors.pop().message, /Bản nháp đã thay đổi/u)
  assert.equal(button(render()).props.disabled, true)
  assert.equal(sent.length, 0)

  fresh = { task: w18Task, etag: 'W/"crew-9"' }
  checkbox(render()).props.onChange({ target: { checked: true } })
  await submit(render())
  assert.deepEqual(sent, [{ body: { crewId: 'crew', expectedRevisionId: 'policy' }, etag: 'W/"crew-9"', key: 'w20-key' }])
})

test('one dispatch submits five unique rows, reads W18 and offers to the selected crew', async () => {
  const render = () => CrewMeasureForm({ projectId: 'project', scope: 'pm', route: { routeId: 'route' }, onAssigned: id => assert.equal(id, 'task') })
  find(render(), node => node.type === 'button' && /^Chọn tất cả/u.test(node.props.children)).props.onClick()
  const create = find(render(), node => node.type === 'button' && /Giao đo đạc/u.test(String(node.props.children)))
  assert.equal(create.props.disabled, false)
  await create.props.onClick()
  assert.equal(form.draft?.taskId, 'task')
  assert.equal(cleared, true)
  assert.deepEqual(submitted.defectIds, ids)
  assert.equal(submitted.routeId, 'route')
  assert.deepEqual(submitted.verificationTargets, [])
  assert.equal(selectableDefect(invalid), false)
  assert.equal(selectableDefect({ ...rows[0], canAssignMeasurement: false }), false)
})

test('W18 reconciliation compares the exact defect set, route and deadline', () => {
  const detail = { ...body, state: 'DRAFT', defects: rows }
  assert.equal(matchesDraft(body, { ...detail, defects: [...rows].reverse() }), true)
  assert.equal(matchesDraft(body, { ...detail, defects: [...rows.slice(0, 4), rows[0]] }), false)
  assert.equal(matchesDraft(body, { ...detail, state: 'OFFERED' }), false)
  assert.equal(matchesDraft(body, { ...detail, routeId: 'other' }), false)
  assert.equal(matchesDraft(body, { ...detail, endsAt: '2027-01-11T01:00:00Z' }), false)
})

test('W19 Reporter FIELD rechecks the selected route and sends only the Reporter tuple', async () => {
  form = { picks: {}, due: endsAt, crewId: 'crew', revisionId: 'policy' }
  submitted = undefined
  const [target] = w18Cases.expected
  const reporter = { session: [1, 'actor', 'PROJECT_MANAGER'], target }
  const dispatch = () => find(CrewMeasureForm({ projectId: 'project', scope: 'pm', route: { routeId: 'route' }, reporter,
    onAssigned: id => assert.equal(id, 'task') }), node => node.type === 'button' && String(node.props.children).includes('Giao xác minh'))
  freshGeometry = 'changed'
  assert.equal(dispatch().props.disabled, false)
  await dispatch().props.onClick()
  assert.equal(submitted, undefined)
  freshGeometry = 'reviewed'
  await dispatch().props.onClick()
  assert.deepEqual(dispatchReads.splice(0), Array(2).fill({ session: reporter.session, projectId: 'project', target, routeId: 'route' }))
  assert.deepEqual(submitted, { kind: 'FIELD', routeId: 'route', defectIds: [], verificationTargets: [target], endsAt: submitted.endsAt })
  await crewTaskService.create('project', { body: submitted, key: 'reporter-field' })
  assert.deepEqual(calls.splice(0), [['/projects/project/crew-tasks', submitted, { 'Idempotency-Key': 'reporter-field' }]])
})

test('W19 Crew FIELD follow-up preserves its source-result target', async () => {
  form = { picks: {}, due: endsAt, crewId: 'crew', revisionId: 'policy' }
  const [followUp] = w18Cases.followUp
  const button = find(CrewMeasureForm({ projectId: 'project', scope: 'pm', route: { routeId: 'route' }, followUp,
    onAssigned: id => assert.equal(id, 'task') }), node => node.type === 'button' && String(node.props.children).includes('Giao xác minh'))
  assert.equal(button.props.disabled, false)
  await button.props.onClick()
  assert.equal(submitted.kind, 'FIELD')
  assert.deepEqual(submitted.defectIds, [])
  assert.deepEqual(submitted.verificationTargets, [followUp])
  assert.deepEqual(dispatchReads, [])
})

test('B09 W19 preserves a FIELD draft when W18 has a different source tuple', async () => {
  form = { picks: {}, due: endsAt, crewId: 'crew', revisionId: 'policy' }
  const offerCount = offers
  const [target] = w18Cases.expected
  savedTargets = [w18Cases.differentReport[1]]
  try {
    const button = find(CrewMeasureForm({ projectId: 'project', scope: 'b09-mismatch', route: { routeId: 'route' },
      reporter: { session: [1, 'actor', 'PROJECT_MANAGER'], target }, onAssigned: () => assert.fail('unexpected assignment') }),
    node => node.type === 'button' && String(node.props.children).includes('Giao xác minh'))
    await button.props.onClick()
    assert.equal(form.draft.taskId, 'task')
    assert.deepEqual(fieldIdentity.readFieldDraft('b09-mismatch', 'project', 'task').verificationTargets, [target])
    assert.equal(offers, offerCount)
  } finally {
    savedTargets = undefined
  }
})

const session = new Map()
let cleanup = () => {}
let sequence = 0
const { useCrewCommand } = await load('pages/(pm)/field-tasks/crewWorkflow.tsx', {
  crewProblem,
  sessionStorage: { getItem: key => session.get(key), setItem: (key, value) => session.set(key, value), removeItem: key => session.delete(key) },
  crypto: { randomUUID: () => 'key-' + ++sequence },
  useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
  useRef: current => ({ current }),
  useLayoutEffect: effect => { cleanup = effect() },
})

test('an uncertain write replays the original body, ETag and key, then retries only failed readback', async () => {
  const original = { body: { crewId: 'first' }, etag: '"crew-1"' }
  const changed = { body: { crewId: 'other' }, etag: '"crew-2"' }
  const received = []
  const start = () => useCrewCommand('0:pm:ambiguous')
  const send = async command => {
    received.push(command)
    if (received.length === 1) throw new Error('connection lost')
    return { assignmentId: 'assignment' }
  }
  await assert.rejects(start().run(original, send, async () => {}), /connection lost/)
  await assert.rejects(start().run(changed, send, async () => { throw new Error('readback failed') }), /readback failed/)
  assert.deepEqual(received[0], received[1])
  assert.equal(received[1].body.crewId, 'first')
  await start().run(changed, send, async receipt => assert.equal(receipt.assignmentId, 'assignment'))
  assert.equal(received.length, 2)
  assert.equal(start().entry, null)
})

test('leaving during readback suppresses navigation and preserves the receipt without a second write', async () => {
  const original = { body: { crewId: 'first' } }
  const start = () => useCrewCommand('navigation')
  const command = start()
  const unmount = cleanup
  let release
  let started
  const reading = new Promise(resolve => { started = resolve })
  let navigations = 0
  const write = command.run(original, async () => 'receipt', async () => {
    started()
    await new Promise(resolve => { release = resolve })
    return () => { navigations++ }
  })
  await reading
  unmount()
  await start().run(original, async () => assert.fail('duplicate write'), async () => assert.fail('duplicate readback'))
  release()
  await write
  assert.equal(navigations, 0)
  await start().run(original, async () => assert.fail('receipt already recorded'), async receipt => {
    assert.equal(receipt, 'receipt')
    return () => { navigations++ }
  })
  assert.equal(navigations, 1)
  assert.equal(start().entry, null)
})
