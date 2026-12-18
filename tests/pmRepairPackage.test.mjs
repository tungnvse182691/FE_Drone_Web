import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

async function load(path, dependencies = {}) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', 'require', code)(module, name => {
    if (!(name in dependencies)) throw new Error('Unexpected dependency ' + name)
    return dependencies[name]
  })
  return module.exports
}

const uuid = number => '70000000-0000-4000-8000-' + String(number).padStart(12, '0')
const [project, route, pack, revision, attempt, defect, fast, crew] = Array.from({ length: 8 }, (_, index) => uuid(index + 1))
const session = [3, uuid(90), 'PROJECT_MANAGER']
let currentSession = session
let calls = []
let response
let defectPages = []
const servicePath = '../src/api/services/pmRepairPackageService.ts'
const { pmRepairPackageService: api, proposalBody, reviewVersion, reviewBody } = await load(servicePath, {
  axios: { isAxiosError: error => error.isAxiosError },
  '../client': { apiClient: {
    get: async (...args) => { calls.push(['get', ...args]); return response },
    post: async (...args) => { calls.push(['post', ...args]); return response },
  } },
  '../pm12': {
    selectPm12Session: () => currentSession,
    readPm12: async (operation, input) => {
      calls.push([operation, input])
      if (operation === 'SearchOperationsDefects') return defectPages.shift()
      return { items: [{ projectId: project, routeId: route, locked: false }] }
    },
  },
  '../versionEtag': await load('../src/api/versionEtag.ts'),
  '../../store/authStore': { useAuthStore: { getState: () => ({}) } },
  './crewTaskService': { crewTaskService: { policy: async () => ({ ready: true, current: { revisionId: revision } }) } },
})

const item = { defectId: defect, method: ' Vá cục bộ ', feasible: true, checkIds: ['PROOF'] }
const plan = {
  packageId: pack, routeId: route, planRevisionId: revision, kind: 'NORMAL', state: 'RETURNED', version: 'PLAN=',
  items: [item], fastTrackResultIds: [fast], defects: [], fastTrackSummary: [], comments: [], evidenceRefs: [],
}

test('W25 trims methods, preserves the entire returned roster and permits fast-track-only packages', () => {
  assert.deepEqual(proposalBody(plan, plan), {
    routeId: route, items: [{ ...item, method: 'Vá cục bộ' }], fastTrackResultIds: [fast], previousRevisionId: revision,
  })
  assert.throws(() => proposalBody({ ...plan, fastTrackResultIds: [] }, plan), /đầy đủ/)
  assert.throws(() => proposalBody({ ...plan, items: [item, item] }), /hợp lệ/)
  assert.deepEqual(proposalBody({ routeId: route, items: [], fastTrackResultIds: [fast] }), {
    routeId: route, items: [], fastTrackResultIds: [fast],
  })
})

test('W25 requires a projected point even when the verified AI defect already has a segment', async () => {
  currentSession = session
  const row = { defectId: defect, projectId: project, roadSectionVersionId: revision, routeIds: [route],
    segmentIds: [uuid(22)], typeCode: 'LONGITUDINAL_CRACK', status: 'VERIFIED', coordinates: null }
  for (const [change, reason] of [
    [{}, /tọa độ/], [{ coordinates: [106, 120] }, /tọa độ/],
    [{ routeIds: [] }, /tuyến/], [{ typeCode: 'REPAIR_PATCH' }, /vá/],
  ]) {
    defectPages = [{ items: [{ ...row, ...change }] }]
    await assert.rejects(api.checkPlanAnchors(session, project, plan), reason)
  }
  calls = []
  defectPages = [{ items: [], nextCursor: 'next' }, { items: [{ ...row, coordinates: [106, 10] }] }]
  await api.checkPlanAnchors(session, project, plan)
  assert.equal(calls[1][1].cursor, 'next')
  assert.equal(calls[0][1].routeId, route)
  await api.checkPlanAnchors(session, project, { ...plan, items: [] })
  assert.equal(calls.length, 2)
})

test('W25 rejects empty and duplicate checks locally', () => {
  for (const checkIds of [[], [' '], ['PROOF', ' PROOF']]) {
    assert.throws(() => proposalBody({ ...plan, items: [{ ...item, checkIds }] }), /hợp lệ/)
  }
})

test('W30 takes the current reviewable attempt version and applies one set of quotes', () => {
  const row = { defectId: defect, attemptId: attempt, round: 2, state: 'SUBMITTED', version: 'ROW=', canReview: true }
  const execution = { state: 'DISPATCHED', round: 2, normalReviewReady: true, rows: [row], version: 'PACKAGE=' }
  assert.equal(reviewVersion(execution, row), '"ROW="')
  assert.equal(reviewVersion(execution, { ...row, inherited: true }), null)
  assert.equal(reviewVersion(execution, { ...row, version: 'STALE=' }), null)
  assert.equal(reviewVersion({ ...execution, normalReviewReady: false }, row), null)
  assert.equal(reviewVersion({ ...execution, round: 3 }, row), null)
  assert.throws(() => reviewBody('VERIFY_AGAIN', ' '), /lý do/)
  assert.deepEqual(reviewBody('ACCEPT', '', '2027-01-01T00:00:00Z'), {
    decision: 'ACCEPT', nextEndsAt: '2027-01-01T00:00:00Z',
  })
})

test('PM repair reads require matching package, ETag and authenticated PM epoch', async () => {
  calls = []
  response = { data: plan, headers: { etag: '"PLAN="' } }
  assert.equal((await api.plan(session, project, pack)).etag, '"PLAN="')
  assert.equal(calls[0][1], '/projects/' + project + '/repair-packages/' + pack)
  await assert.rejects(api.plan(session, project, uuid(91)), /W26/)
  response.headers.etag = '"OTHER="'
  await assert.rejects(api.plan(session, project, pack), /ETag/)
  currentSession = [4, session[1], 'SUPERVISOR']
  await assert.rejects(api.plan(session, project, pack), /Phiên/)
  assert.equal(calls.length, 3)
  currentSession = session
})

test('dispatch checks W17 route reservation and W02 before handing off to a Crew user', async () => {
  calls = []
  response = { data: { items: [], heldByTaskId: uuid(20) } }
  assert.deepEqual(await api.dispatchContext(session, project, route), { revision, locked: true, holder: uuid(20) })
  assert.deepEqual(calls[0], ['get', '/projects/' + project + '/crew-tasks', { params: { routeId: route, limit: 1 }, signal: undefined }])
  assert.deepEqual(calls[1], ['SearchOperationsRoutes', { projectId: project, search: route, limit: 25 }])
})

test('W25, W28, W43 and W30 send distinct routes and the caller-owned retry identity', async () => {
  calls = []
  const key = uuid(21)
  await api.propose(session, project, { key, body: proposalBody(plan) })
  await api.dispatch(session, project, pack, {
    key, etag: '"PLAN="', body: { planRevisionId: revision, crewId: crew, expectedRevisionId: revision, endsAt: '2027-01-01T00:00:00Z' },
  })
  await api.withdraw(session, project, pack, { key, etag: '"PLAN="', body: { planRevisionId: revision, reason: 'Thu hồi' } })
  const command = { key, etag: '"ROW="', body: reviewBody('REWORK', ' Vá lại ') }
  await api.review(session, project, pack, attempt, command)
  await api.review(session, project, pack, attempt, command)

  const root = '/projects/' + project + '/repair-packages/'
  assert.deepEqual(calls.map(call => call[1]), [
    root + 'submissions', root + pack + '/dispatch', root + pack + '/withdraw',
    root + pack + '/attempts/' + attempt + '/review', root + pack + '/attempts/' + attempt + '/review',
  ])
  assert.equal(calls[0][3].headers['If-Match'], undefined)
  assert.equal(calls[1][2].crewId, crew)
  assert.equal(calls[1][3].headers['If-Match'], '"PLAN="')
  assert.deepEqual(calls[3], calls[4])
  assert.deepEqual(calls[3][3], { webEpoch: 3, headers: { 'Idempotency-Key': key, 'If-Match': '"ROW="' } })
})
