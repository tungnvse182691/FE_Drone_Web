import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const id = number => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`
const [caseId, reportId, projectId, routeId, pointId, fileId, sourceId, defectId] = Array.from({ length: 8 }, (_, i) => id(i + 1))
const sup = [1, 'actor', 'SUPERVISOR']
const pm = [1, 'actor', 'PROJECT_MANAGER']
const version = 'AAAAAAAAAAE='
const nextVersion = 'AAAAAAAAAAI='
const snapshot = Buffer.alloc(32, 2).toString('base64')
const strong = value => `"${value}"`
const read = (data, value = data.version) => ({ data, headers: { etag: `W/${strong(value)}` } })
const route = { projectId, routeId, eligible: true }
const routing = { caseId, reportId, version, evaluationVersion: 'evaluation', point: {}, photoFileIds: [], candidates: [route] }
const point = { pointId, resultId: id(9), outcome: 'CONFIRMED', missingReason: 'needs_link', defectIds: [], evidenceRefs: [
  { sourceId, fileId, evidenceId: id(10) }, { sourceId, fileId, evidenceId: id(11) },
] }
const verification = { caseId, projectId, routeId, version: snapshot, ready: true, suggestedOutcome: 'CONFIRMED',
  defectIds: [defectId], evidenceIds: [id(10)], reports: [{ reportId, points: [point] }] }

let session, get, post, query, readRoute
globalThis.verificationCaseTest = {
  apiClient: { get: (...args) => get(...args), post: (...args) => post(...args) },
  readPm12: (...args) => query(...args), selectPm12Session: () => session, useAuthStore: { getState: () => ({}) },
  readFlightRoute: (...args) => readRoute(...args),
  RoleCode: { SUPERVISOR: sup[2], PROJECT_MANAGER: pm[2] },
  isAxiosError: error => error?.isAxiosError,
}
const [source, etag] = await Promise.all(['services/verificationCaseService.ts', 'versionEtag.ts'].map(file =>
  readFile(new URL(`../src/api/${file}`, import.meta.url), 'utf8')))
const bindings = 'const { apiClient, readPm12, selectPm12Session, useAuthStore, RoleCode, isAxiosError, readFlightRoute } = globalThis.verificationCaseTest;'
const { code } = await transform(`${bindings}\n${etag}\n${source.trimStart().replace(/^import .+$/gm, '')}`, { loader: 'ts', format: 'esm' })
const { verificationCaseService: cases, verificationDispatchRoutes } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)

test('W07 requires the Supervisor session and binds the requested report and ETag', async () => {
  session = sup
  get = async (path, config) => {
    assert.equal(path, `/cases/${caseId}/routing`)
    assert.deepEqual(config.params, { reportId })
    return read(routing)
  }
  assert.equal((await cases.routing(sup, caseId, reportId)).etag, strong(version))
  await assert.rejects(cases.routing(pm, caseId, reportId), /quyền/)
  get = async () => read({ ...routing, reportId: id(12) })
  await assert.rejects(cases.routing(sup, caseId, reportId), /không khớp/)
  get = async () => read(routing, nextVersion)
  await assert.rejects(cases.routing(sup, caseId, reportId), /không khớp/)
})

test('W08 submits the exact route and strong tag and replays an uncertain request with the same key', async () => {
  session = sup
  const keys = []
  post = async (path, body, config) => {
    assert.equal(path, `/cases/${caseId}/route`)
    assert.deepEqual(body, { reportId, projectId, routeId, evaluationVersion: routing.evaluationVersion })
    assert.equal(config.headers['If-Match'], strong(version))
    keys.push(config.headers['Idempotency-Key'])
    if (keys.length === 1) throw new Error('connection lost')
    return { data: { caseId, state: 'ROUTED', version: nextVersion } }
  }
  const assessment = { data: routing, etag: strong(version) }
  await assert.rejects(cases.route(sup, assessment, { ...route, routeId: id(12) }), /không khớp/)
  await assert.rejects(cases.route(sup, assessment, route), /connection lost/)
  assert.equal((await cases.route(sup, assessment, route)).state, 'ROUTED')
  assert.ok(keys[0])
  assert.deepEqual(keys, [keys[0], keys[0]])
})

test('W09 asks the selected reporter for evidence and confirms WAITING_REPORTER', async () => {
  session = sup
  post = async (path, body, config) => {
    assert.equal(path, `/cases/${caseId}/supplement-requests`)
    assert.deepEqual(body, { reportId, message: 'Need a location photo', reasonCode: 'NEEDS_LOCATION_EVIDENCE' })
    assert.equal(config.headers['If-Match'], strong(version))
    return { data: { requestId: id(12), reportId, state: 'WAITING_REPORTER', version: nextVersion } }
  }
  assert.equal((await cases.supplement(sup, { data: routing, etag: strong(version) }, ' Need a location photo ')).state, 'WAITING_REPORTER')
})

test('PM verification checks project ownership and active point reads stay scoped to the case', async () => {
  session = pm
  get = async () => read(verification)
  await assert.rejects(cases.verification(pm, id(12), caseId), /không khớp/)
  assert.equal((await cases.verification(pm, projectId, caseId)).etag, strong(snapshot))
  const row = { caseId, reportId, pointId, projectId }
  query = async (operation, input) => {
    assert.equal(operation, 'searchProjectVerificationInbox')
    assert.equal(input.projectId, projectId)
    assert.equal(input.search, caseId)
    assert.equal(input.history, 'ACTIVE')
    return input.cursor ? { items: [row] } : { items: [], nextCursor: 'second' }
  }
  assert.deepEqual(await cases.activePoints(pm, projectId, caseId), [row])
  query = async () => ({ items: [{ ...row, projectId: id(12) }] })
  await assert.rejects(cases.activePoints(pm, projectId, caseId), /không khớp/)
})

test('W11 uses the W10 verification snapshot, while checking the receipt against the W46 case version', async () => {
  session = pm
  const current = { id: caseId, projectId, status: 'OPEN', version }
  post = async (path, body, config) => {
    assert.equal(path, `/cases/${caseId}/conclusions`)
    assert.equal(config.headers['If-Match'], strong(snapshot))
    assert.deepEqual(body, { outcome: 'CONFIRMED', defectIds: [defectId], evidenceIds: [id(10)], reason: 'Reviewed evidence' })
    return { data: { ...current, status: 'CONCLUDED', version: nextVersion, conclusion: { outcome: body.outcome } } }
  }
  const receipt = await cases.conclude(pm, { data: verification, etag: strong(snapshot) }, current, 'Reviewed evidence')
  assert.equal(receipt.version, nextVersion)
})

test('dispatch uses the exact W37 point and requires an explicit candidate with a matching current W39 section', async () => {
  session = pm
  const secondRoute = id(12), roadSectionVersionId = id(13)
  const target = { caseId, reportId, pointId }
  const pendingPoint = { ...point, resultId: null, taskId: null, ready: false, missingReason: 'missing_result' }
  const pending = { ...verification, routeId: null, reports: [{ reportId, points: [pendingPoint] }] }
  const item = { ...target, projectId, routeId: null, roadSectionVersionId, ready: false, missingReason: 'missing_result',
    candidateRouteIds: [routeId, secondRoute, routeId] }
  let row = item
  let current = pending
  let caseState = 'OPEN'
  let pageReads = []
  let routeReads = 0
  let detail = { routeId: secondRoute, geometryVersion: 'v1', sections: [{ roadSectionVersionId }] }
  get = async (path, config) => {
    if (path === `/cases/${caseId}/verification`) return read(current)
    if (path === `/cases/${caseId}`) return read({ id: caseId, projectId, status: caseState, version })
    assert.equal(path, `/projects/${projectId}/verification-inbox`)
    pageReads.push(config.params.cursor)
    if (!config.params.cursor) return read({ items: [{ ...item, reportId: id(14) }], nextCursor: 'next' })
    return read({ items: [row], nextCursor: null })
  }
  readRoute = async (project, selected) => {
    routeReads++
    assert.equal(project, projectId)
    assert.equal(selected, secondRoute)
    return detail
  }
  assert.deepEqual(verificationDispatchRoutes(item), [routeId, secondRoute])
  assert.deepEqual(verificationDispatchRoutes({ ...item, routeId }), [routeId])
  assert.deepEqual(verificationDispatchRoutes({ ...item, isHistorical: true }), [])
  await assert.rejects(cases.dispatchRoute(pm, projectId, target, ''), /không còn đủ điều kiện/)
  await assert.rejects(cases.dispatchRoute(pm, projectId, target, roadSectionVersionId), /không còn đủ điều kiện/)
  assert.equal(routeReads, 0)
  pageReads = []
  assert.equal(await cases.dispatchRoute(pm, projectId, target, secondRoute), detail)
  assert.deepEqual(pageReads, [undefined, 'next'])
  row = { ...item, routeId: secondRoute }
  assert.equal(await cases.dispatchRoute(pm, projectId, target, ''), detail)
  row = { ...item, routeId }
  await assert.rejects(cases.dispatchRoute(pm, projectId, target, secondRoute), /không còn đủ điều kiện/)
  row = { ...item, reportId: id(15) }
  await assert.rejects(cases.dispatchRoute(pm, projectId, target, secondRoute), /không còn trong hàng chờ/)
  row = { ...item, projectId: id(15) }
  await assert.rejects(cases.dispatchRoute(pm, projectId, target, secondRoute), /không khớp/)
  row = item
  current = { ...pending, reports: [{ reportId, points: [{ ...pendingPoint, taskId: id(16) }] }] }
  await assert.rejects(cases.dispatchRoute(pm, projectId, target, secondRoute), /không còn đủ điều kiện/)
  current = pending
  caseState = 'CONCLUDED'
  await assert.rejects(cases.dispatchRoute(pm, projectId, target, secondRoute), /không còn đủ điều kiện/)
  caseState = 'OPEN'
  detail = { ...detail, sourceCurrent: false }
  await assert.rejects(cases.dispatchRoute(pm, projectId, target, secondRoute), /hình học đã thay đổi/)
  detail = { ...detail, sourceCurrent: true, sections: [{ roadSectionVersionId: id(15) }] }
  await assert.rejects(cases.dispatchRoute(pm, projectId, target, secondRoute), /không chứa phiên bản/)
})

test('W15 uses the point ID, W14 route tag, and deduplicated evidence file IDs', async () => {
  session = pm
  const worklist = { data: { version, items: [{ defectId }] }, etag: strong(version) }
  post = async (path, body, config) => {
    assert.equal(path, `/projects/${projectId}/routes/${routeId}/source-decisions`)
    assert.equal(config.headers['If-Match'], strong(version))
    assert.deepEqual(body, { action: 'LINK', targetDefectId: defectId, sourceIds: [pointId], evidenceFileIds: [fileId], reason: 'Same defect' })
    return { data: { defectId, affectedReportIds: [reportId] } }
  }
  const decision = { action: 'LINK', targetDefectId: defectId }
  await assert.rejects(cases.decideSource(pm, verification, sourceId, worklist, decision, 'Same defect'), /không khớp/)
  assert.equal((await cases.decideSource(pm, verification, pointId, worklist, decision, 'Same defect')).defectId, defectId)
})
