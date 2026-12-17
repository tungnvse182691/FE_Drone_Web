import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/supervisorPackageService.ts', import.meta.url), 'utf8')
const etags = await readFile(new URL('../src/api/versionEtag.ts', import.meta.url), 'utf8')
const bindings = 'const { apiClient, useAuthStore, RoleCode, sessionStorage, refreshPackageReportProgress } = globalThis.supervisorPackageTest;'
const storage = new Map()
const refreshes = []
let get, post
const state = { authEpoch: 1, isAuthenticated: true, user: { id: 'supervisor', role: 'SUPERVISOR' } }
globalThis.supervisorPackageTest = {
  apiClient: { get: (...args) => get(...args), post: (...args) => post(...args) },
  useAuthStore: { getState: () => state },
  RoleCode: { SUPERVISOR: 'SUPERVISOR' },
  refreshPackageReportProgress: async (...args) => { refreshes.push(args) },
  sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
}
const { code } = await transform(bindings + '\n' + etags + '\n' + source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
const { supervisorPackageService: service, planDecision, finalConfirmation } =
  await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

const project = '00000000-0000-4000-8000-000000000001'
const id = '00000000-0000-4000-8000-000000000002'
const revision = '00000000-0000-4000-8000-000000000003'
const route = '00000000-0000-4000-8000-000000000004'
const root = '/projects/' + project + '/repair-packages'
const detailPath = root + '/' + id
const listPath = root + '/submissions'
const tag = '"AAAAAAAAAAE="'
const nextTag = '"AAAAAAAAAAI="'

const plan = {
  packageId: id, kind: 'NORMAL', routeId: route, planRevisionId: revision, state: 'SUBMITTED',
  version: tag.slice(1, -1), items: [{ defectId: 'a' }, { defectId: 'b' }],
  fastTrackResultIds: ['fast'], fastTrackSummary: [], defects: [], evidenceRefs: [], comments: [], canConfirm: false,
}
const fastPlan = { ...plan, kind: 'FAST_TRACK_ONLY', items: [], canConfirm: true }
const execution = {
  packageId: id, planRevisionId: revision, state: 'DISPATCHED', version: plan.version,
  round: 2, canConfirm: true, routeReleased: false, rows: [], history: [], rounds: [],
}
const pass = { defectId: 'a', decision: 'PASS', reason: 'Must be omitted' }
const returned = { defectId: 'b', decision: 'RETURN', reason: '  Cần bổ sung  ' }
const decision = () => planDecision({ data: plan, etag: tag }, [pass, returned])
const reply = (data, etag = tag) => ({ data, headers: { etag } })

test.beforeEach(() => {
  storage.clear()
  refreshes.length = 0
  state.user.role = 'SUPERVISOR'
  state.authEpoch = 1
  post = () => assert.fail('Unexpected write')
})

test('W24 preserves the project scope, cursor and AbortSignal; W26 rejects wrong identity and mismatched ETag', async () => {
  const signal = new AbortController().signal
  const cursor = 'cursor+opaque%?'
  get = async (path, options) => {
    assert.equal(path, listPath)
    assert.deepEqual(options, { params: { cursor, limit: 25 }, signal })
    return { data: { items: [plan], nextCursor: null } }
  }
  assert.equal((await service.list(project, cursor, signal)).items[0].planRevisionId, revision)
  get = async () => reply({ ...plan, packageId: route })
  await assert.rejects(service.plan(project, id), /không khớp mã đợt/)
  get = async () => reply(plan, nextTag)
  await assert.rejects(service.plan(project, id), /ETag không khớp/)
})

test('W27 builds one complete NORMAL decision and trims RETURN reason', () => {
  assert.deepEqual(decision(), {
    action: 'decision', etag: tag, state: 'RETURNED', body: {
      planRevisionId: revision,
      items: [{ defectId: 'a', decision: 'PASS' }, { defectId: 'b', decision: 'RETURN', reason: 'Cần bổ sung' }],
    },
  })
  assert.equal(planDecision({ data: plan, etag: tag }, [pass, { defectId: 'b', decision: 'PASS' }]).state, 'APPROVED')
  for (const decisions of [[pass], [pass, pass], [pass, { ...returned, defectId: 'fast' }],
    [pass, { ...returned, reason: '  ' }], [pass, { ...returned, reason: 'x'.repeat(2001) }]]) {
    assert.throws(() => planDecision({ data: plan, etag: tag }, decisions))
  }
  assert.throws(() => planDecision({ data: fastPlan, etag: tag }, [pass, returned]))
})

test('W31 gates NORMAL on the current W29 revision, round, version and canConfirm; Fast Track omits round', () => {
  const active = { data: { ...plan, state: 'DISPATCHED' }, etag: tag }
  const read = { data: execution, etag: tag }
  const normal = finalConfirmation(active, read)
  assert.deepEqual(normal.body, { planRevisionId: revision, round: 2 })
  assert.equal(normal.etag, read.etag)
  assert.equal(normal.routeReleased, true)
  for (const stale of [undefined, { ...read, etag: nextTag }, { ...read, data: { ...execution, planRevisionId: route } },
    { ...read, data: { ...execution, canConfirm: false } }]) {
    assert.throws(() => finalConfirmation(active, stale), /chưa đủ điều kiện/)
  }
  const fast = finalConfirmation({ data: fastPlan, etag: nextTag })
  assert.deepEqual(fast.body, { planRevisionId: revision })
  assert.equal(fast.etag, nextTag)
  assert.equal(fast.routeReleased, false)
})

test('network loss replays the original W27 intent after reading W26', async () => {
  const requests = []
  let stateAfterWrite = false
  const updated = { ...plan, version: nextTag.slice(1, -1), state: 'RETURNED' }
  get = async path => {
    requests.push(path)
    return path === detailPath ? stateAfterWrite ? reply(updated, nextTag) : reply(plan) : { data: { items: [updated] } }
  }
  post = async (...args) => {
    requests.push(args)
    if (!stateAfterWrite) {
      stateAfterWrite = true
      throw new Error('lost response')
    }
    return reply(updated, nextTag)
  }
  await assert.rejects(service.submit(project, id, 'decision', decision()), /lost response/)
  assert.equal(requests[0][0], detailPath + '/decision')
  assert.equal(requests[0][2].headers['If-Match'], tag)
  assert.match(requests[0][2].headers['Idempotency-Key'], /^[a-f0-9-]{36}$/)
  assert.equal(await service.submit(project, id, 'decision'), 'RETURNED')
  assert.equal(requests[1], detailPath)
  const serializedRequest = ([url, body, { transformRequest, ...config }]) => {
    const [serialize] = transformRequest
    assert.equal(transformRequest.length, 1)
    return [url, body, config, serialize(body)]
  }
  assert.deepEqual(serializedRequest(requests[2]), serializedRequest(requests[0]))
  assert.deepEqual(requests.slice(3), [detailPath, listPath])
  assert.equal(service.pending(project, id, 'decision'), undefined)
})

test('W31 keeps its receipt on readback failure and retries only GET', async () => {
  const command = finalConfirmation({ data: { ...plan, state: 'DISPATCHED' }, etag: tag }, { data: execution, etag: tag })
  const closed = { ...plan, state: 'CLOSED', version: nextTag.slice(1, -1), round: 2, routeReleased: true }
  let available = false
  const reads = []
  const requests = []
  post = async (...args) => {
    requests.push(args)
    return reply(closed, nextTag)
  }
  get = async path => {
    reads.push(path)
    if (path === detailPath) return reply(closed, nextTag)
    assert.equal(path, detailPath + '/execution')
    if (!available) throw new Error('W29 unavailable')
    return reply({ ...execution, ...closed }, nextTag)
  }
  await assert.rejects(service.submit(project, id, 'final-confirmation', command), /W29 unavailable/)
  assert.equal(service.pending(project, id, 'final-confirmation').received, true)
  assert.deepEqual(refreshes, [])
  available = true
  assert.equal(await service.submit(project, id, 'final-confirmation'), 'CLOSED')
  assert.equal(requests.length, 1)
  assert.equal(requests[0][0], detailPath + '/final-confirmation')
  assert.deepEqual(requests[0][1], { planRevisionId: revision, round: 2 })
  assert.deepEqual(refreshes, [[project, id, [state.authEpoch, state.user.id, state.user.role]]])
  assert.deepEqual(reads, [detailPath, detailPath + '/execution', detailPath, detailPath + '/execution'])
})

test('Fast Track W31 reads W26 and refreshes linked reports and verifies routeReleased=false from the receipt', async () => {
  const command = finalConfirmation({ data: fastPlan, etag: tag })
  const closed = { ...fastPlan, state: 'CLOSED', version: nextTag.slice(1, -1) }
  post = async (path, body, config) => {
    assert.equal(path, detailPath + '/final-confirmation')
    assert.deepEqual(body, { planRevisionId: revision })
    assert.equal(config.headers['If-Match'], tag)
    return reply({ ...closed, routeReleased: false }, nextTag)
  }
  const paths = []
  get = async path => {
    paths.push(path)
    assert.equal(path, detailPath)
    return reply(closed, nextTag)
  }
  assert.equal(await service.submit(project, id, 'final-confirmation', command), 'CLOSED')
  assert.deepEqual(paths, [detailPath])
  assert.deepEqual(refreshes, [[project, id, [state.authEpoch, state.user.id, state.user.role]]])
})

test('W27 refuses PM and clears a version conflict for an explicit new review', async () => {
  state.user.role = 'PROJECT_MANAGER'
  await assert.rejects(service.submit(project, id, 'decision', decision()), /quyền Giám sát/)
  state.user.role = 'SUPERVISOR'
  post = () => { throw Object.assign(new Error('stale'), { response: { status: 412 } }) }
  await assert.rejects(service.submit(project, id, 'decision', decision()), /stale/)
  assert.equal(service.pending(project, id, 'decision'), undefined)
})


test('an auth epoch change during replay preflight prevents a second POST', async () => {
  post = async () => { throw new Error('lost response') }
  await assert.rejects(service.submit(project, id, 'decision', decision()), /lost response/)
  const saved = service.pending(project, id, 'decision')
  post = () => assert.fail('Replay must stop when the auth epoch changes')
  get = async path => {
    assert.equal(path, detailPath)
    state.authEpoch++
    return reply(plan)
  }
  await assert.rejects(service.submit(project, id, 'decision'), /Phiên Giám sát đã thay đổi/)
  assert.deepEqual(service.pending(project, id, 'decision'), saved)
})

test('W35 opens only signed evidence from the same file and source', async () => {
  const sourceId = revision
  const fileId = route
  const preview = '/projects/' + project + '/evidence/' + fileId
  const signal = new AbortController().signal
  const proofQuery = '?sourceId=' + sourceId + '&proof=signed-test-proof'
  const image = new Blob(['image'], { type: 'image/png' })
  get = async (path, options) => {
    if (path === preview) {
      assert.deepEqual(options, { params: { sourceId }, signal })
      return { data: { contentUrl: '/api/v1' + preview + '/content' + proofQuery, mediaType: 'image/png' } }
    }
    assert.equal(path, preview + '/content' + proofQuery)
    assert.deepEqual(options, { responseType: 'blob', signal })
    return { data: image }
  }
  assert.equal(await service.evidence(project, { fileId, sourceId }, signal), image)
  get = async path => {
    assert.equal(path, preview)
    return { data: { contentUrl: '/api/v1' + preview + '/content' + proofQuery.replace(sourceId, id), mediaType: 'image/png' } }
  }
  await assert.rejects(service.evidence(project, { fileId, sourceId }, signal), /kh.ng kh.p ngu.n/)
})
