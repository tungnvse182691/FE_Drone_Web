import { businessLabel } from '../src/lib/businessLabel.ts'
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
  new Function('module', 'businessLabel', ...Object.keys(dependencies), code)(module, businessLabel, ...Object.values(dependencies))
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

const evidenceFileId = '1f3519e0-2315-4d71-90da-1cae0e0cf5e1'
const evidenceSourceId = '57bc0d6e-67ba-41ce-b8af-566be218b54b'
const secondSourceId = '32eee1bd-e447-4d5f-b484-8fdd00ee0860'

test('PM13 task, route and result lists retain display codes and delegate search before pagination', async () => {
  const captured = []
  const photo = { fileId: evidenceFileId, sourceId: evidenceSourceId }
  const measurements = { lengthMm: 0, volumeM3: '0.0180' }
  const { crewTaskService } = await load('api/services/crewTaskService.ts', {
    readPm12: async (operation, input) => {
      captured.push([operation, input])
      return {
        nextCursor: operation === 'SearchOperationsRoutes' ? null : 'server-token',
        items: [{
          projectId: 'project', taskId: 'task', taskCode: 'K7M3P', routeId: 'route', locked: true,
          heldByTaskId: 'task', heldByTaskCode: 'K7M3P', holds: [{ taskId: 'task', taskCode: 'K7M3P' }],
          resultId: 'result', resultCode: 'A2B3C', code: 'POTHOLE', revisionId: 'pinned', measurements,
          before: [{ fileId: evidenceFileId, captureOriginId: secondSourceId }, photo], after: [],
        }],
      }
    },
  })
  const routes = await crewTaskService.routes('project')
  assert.equal(routes[0].heldByTaskCode, 'K7M3P')
  assert.deepEqual(routes[0].holds, [{ taskId: 'task', taskCode: 'K7M3P' }])
  const tasks = await crewTaskService.tasks('project', { search: 'k7m3p' })
  assert.equal(tasks.items[0].taskCode, 'K7M3P')
  assert.equal(tasks.nextCursor, 'server-token')
  const results = await crewTaskService.resultList('project', { search: 'a2b3c', canReview: true, cursor: 'server-token' })
  assert.equal(results.items[0].resultCode, 'A2B3C')
  assert.equal(results.items[0].revisionId, 'pinned')
  assert.deepEqual(results.items[0].measurements, measurements)
  assert.deepEqual(results.items[0].before, [photo])
  assert.deepEqual(results.items[0].after, [])
  assert.deepEqual(captured.slice(1), [
    ['SearchOperationsTasks', { projectId: 'project', search: 'k7m3p', limit: 25 }],
    ['SearchOperationsResults', { projectId: 'project', search: 'a2b3c', canReview: true, cursor: 'server-token', limit: 25 }],
  ])
})

test('a canReview deep link loads all reviewable kinds and search clears the existing server cursor', async () => {
  const params = new URLSearchParams({ projectId: 'project', canReview: 'true', cursor: 'old-token' })
  let nextParams
  let read
  let query
  const nullComponent = () => null
  const { CrewResults } = await load('pages/(pm)/fast-track/CrewResults.tsx', {
    React, useSearchParams: () => [params, value => { nextParams = value }],
    useCrewProjects: () => ({ allowed: true, catalog: {}, scope: 'session' }),
    useQuery: value => {
      query = value
      return { isSuccess: true, data: { items: [], nextCursor: null } }
    },
    crewTaskService: { resultList: (...args) => { read = args } },
    crewInput: 'crew-input', crewPanel: 'panel', CrewError: nullComponent, Link: nullComponent,
    crewTaskUrl: () => '', crewPolicyUrl: () => '', SlidersHorizontal: nullComponent,
  })
  function findSearch(node) {
    if (!React.isValidElement(node)) return undefined
    if (node.props.onSearch) return node
    return React.Children.toArray(node.props.children).map(findSearch).find(Boolean)
  }
  const view = CrewResults()
  assert.equal(query.enabled, true)
  const signal = new AbortController().signal
  query.queryFn({ signal })
  assert.deepEqual(read, ['project', {
    kind: undefined, taskId: undefined, cursor: 'old-token', search: undefined, canReview: true,
  }, signal])
  findSearch(view).props.onSearch('k7m3p')
  assert.equal(nextParams.get('search'), 'k7m3p')
  assert.equal(nextParams.get('canReview'), 'true')
  assert.equal(nextParams.has('cursor'), false)
})

test('W22 photos resolve only through a unique exact-file evidence reference', async () => {
  const { resultDetailPhoto } = await load('api/services/crewTaskService.ts')
  const raw = { fileId: evidenceFileId, captureOriginId: secondSourceId }
  const ref = { fileId: evidenceFileId, sourceId: evidenceSourceId }
  assert.equal(resultDetailPhoto(raw), null)
  assert.equal(resultDetailPhoto(raw, [{ ...ref, fileId: secondSourceId }]), null)
  assert.equal(resultDetailPhoto(raw, [ref, { ...ref, sourceId: secondSourceId }]), null)
  assert.deepEqual(resultDetailPhoto(raw, [ref]), { ...raw, sourceId: evidenceSourceId })
})

test('W35 reauthorizes thumbnail retry and original through the same exact source', async () => {
  const path = '/projects/project/evidence/' + evidenceFileId
  const photo = { fileId: evidenceFileId, sourceId: evidenceSourceId }
  const signal = new AbortController().signal
  const calls = []
  let grants = 0
  const { crewTaskService } = await load('api/services/crewTaskService.ts', {
    window: { location: { origin: 'https://roadguard.example' } }, isAxiosError,
    apiClient: {
      defaults: { baseURL: '/api/v1' },
      get: async (url, options) => {
        calls.push([url, options])
        assert.equal(options.signal, signal)
        if (url === path) return { data: {
          contentUrl: '/api/v1' + path + '/content?sourceId=' + evidenceSourceId + '&proof=proof%2B' + (++grants),
          mediaType: 'image/jpeg',
        } }
        if (grants === 1) throw new AxiosError('Unavailable', undefined, undefined, undefined, {
          status: 503, data: new Blob([JSON.stringify({ code: 'thumbnail_unavailable' })], { type: 'application/problem+json' }),
        })
        return { data: new Blob(['image body'], { type: url.includes('thumbnail=true') ? 'image/webp' : 'image/jpeg' }) }
      },
    },
  })
  await assert.rejects(crewTaskService.resultPhoto('project', photo, true, signal), /thu nhỏ/)
  assert.equal((await crewTaskService.resultPhoto('project', photo, true, signal)).type, 'image/webp')
  assert.equal((await crewTaskService.resultPhoto('project', photo, false, signal)).type, 'image/jpeg')
  assert.equal(calls.length, 6)
  for (const [index, [url, options]] of calls.entries()) {
    if (index % 2 === 0) assert.deepEqual(options.params, { sourceId: evidenceSourceId })
    else assert.equal(url, path + '/content?sourceId=' + evidenceSourceId + '&proof=proof%2B' +
      Math.ceil(index / 2) + (index === 5 ? '' : '&thumbnail=true'))
  }
})

test('W35 rejects a content grant for another source or project and does not fall back', async () => {
  const path = '/projects/project/evidence/' + evidenceFileId
  const photo = { fileId: evidenceFileId, sourceId: evidenceSourceId }
  const signal = new AbortController().signal
  for (const contentUrl of [
    '/api/v1' + path + '/content?sourceId=' + secondSourceId + '&proof=ok',
    '/api/v1' + path.replace('/project/', '/another-project/') + '/content?sourceId=' + evidenceSourceId + '&proof=ok',
    'https://different.example/api/v1' + path + '/content?sourceId=' + evidenceSourceId + '&proof=ok',
    '/api/v1' + path + '/content?sourceId=' + evidenceSourceId + '&sourceId=' + secondSourceId + '&proof=ok',
  ]) {
    const { crewTaskService } = await load('api/services/crewTaskService.ts', {
      window: { location: { origin: 'https://roadguard.example' } },
      apiClient: {
        defaults: { baseURL: '/api/v1' },
        get: async url => {
          assert.equal(url, path)
          return { data: { contentUrl, mediaType: 'image/jpeg' } }
        },
      },
    })
    await assert.rejects(crewTaskService.resultPhoto('project', photo, true, signal), /không khớp nguồn/)
  }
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
  React, crewProblem, ...fieldIdentity, CrewActionDialog: 'dialog', CrewDialogActions: 'footer', crewTaskUrl: () => '/task',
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
    detail: async () => draftDetail(),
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
    data: queryKey.at(-2) === 'detail' ? form.draft && draftDetail()
      : queryKey.includes('verification-dispatch') ? { routeId: 'route', geometryVersion: 'reviewed' }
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
function draftDetail() {
  const { expected } = form.draft
  return {
    task: { ...expected, taskId: 'task', verificationTargets: savedTargets ?? expected.verificationTargets,
      state: 'DRAFT', defects: expected.kind === 'FIELD' ? [] : rows, actions: ['ASSIGN'] },
    etag: '"crew-1"',
  }
}
const settleDispatch = () => new Promise(resolve => setImmediate(resolve))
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
    React, crewProblem, ...fieldIdentity, CrewActionDialog: 'dialog', CrewDialogActions: 'footer', crewTaskUrl: () => '/task',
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
      blocked: false, onError: async error => errors.push(error), onAssigned: () => {} }).props.children(() => {})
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
  const create = find(render(), node => node.type === 'button' && node.props.children === 'Tạo bản nháp')
  assert.equal(create.props.disabled, false)
  create.props.onClick()
  await settleDispatch()
  assert.equal(form.draft?.taskId, 'task')
  assert.equal(cleared, false)
  const dialog = find(render(), node => node.type === 'dialog')
  const assignment = dialog.props.children(() => {})
  assert.equal(find(assignment, node => node.props.type === 'submit').props.disabled, false)
  assignment.props.onSubmit({ preventDefault() {} })
  await settleDispatch()
  assert.equal(offers, 1)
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
    onAssigned: id => assert.equal(id, 'task') }), node => node.type === 'button' && node.props.children === 'Tạo bản nháp')
  freshGeometry = 'changed'
  assert.equal(dispatch().props.disabled, false)
  dispatch().props.onClick()
  await settleDispatch()
  assert.equal(submitted, undefined)
  freshGeometry = 'reviewed'
  dispatch().props.onClick()
  await settleDispatch()
  assert.deepEqual(dispatchReads.splice(0), Array(2).fill({ session: reporter.session, projectId: 'project', target, routeId: 'route' }))
  assert.deepEqual(submitted, { kind: 'FIELD', routeId: 'route', defectIds: [], verificationTargets: [target], endsAt: submitted.endsAt })
  await crewTaskService.create('project', { body: submitted, key: 'reporter-field' })
  assert.deepEqual(calls.splice(0), [['/projects/project/crew-tasks', submitted, { 'Idempotency-Key': 'reporter-field' }]])
})

test('W19 Crew FIELD follow-up preserves its source-result target', async () => {
  form = { picks: {}, due: endsAt, crewId: 'crew', revisionId: 'policy' }
  const [followUp] = w18Cases.followUp
  const button = find(CrewMeasureForm({ projectId: 'project', scope: 'pm', route: { routeId: 'route' }, followUp,
    onAssigned: id => assert.equal(id, 'task') }), node => node.type === 'button' && node.props.children === 'Tạo bản nháp')
  assert.equal(button.props.disabled, false)
  button.props.onClick()
  await settleDispatch()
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
    const render = () => CrewMeasureForm({ projectId: 'project', scope: 'b09-mismatch', route: { routeId: 'route' },
      reporter: { session: [1, 'actor', 'PROJECT_MANAGER'], target }, onAssigned: () => assert.fail('unexpected assignment') })
    const button = find(render(), node => node.type === 'button' && node.props.children === 'Tạo bản nháp')
    button.props.onClick()
    await settleDispatch()
    assert.equal(form.draft.taskId, 'task')
    assert.deepEqual(fieldIdentity.readFieldDraft('b09-mismatch', 'project', 'task').verificationTargets, [target])
    assert.equal(find(render(), node => node.type === 'dialog'), undefined)
    assert.ok(find(render(), node => node.props.role === 'alert'))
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
