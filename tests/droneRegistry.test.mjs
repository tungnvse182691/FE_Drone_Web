import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const url = new URL('../src/api/services/droneRegistryService.ts', import.meta.url)
const source = (await readFile(url, 'utf8')).replace(/^import .+$/gm, '')
const { code } = await transform((await readFile(new URL('../src/api/versionEtag.ts', import.meta.url), 'utf8')) + '\n' + source, { loader: 'ts', format: 'cjs' })
const journal = new Map()
const intentJournal = {
  get: key => JSON.parse(journal.get(key) ?? 'null'),
  set: (key, value) => journal.set(key, JSON.stringify(value)),
  clear: key => journal.delete(key),
}
let auth, responder
const useAuthStore = { getState: () => auth }
const RoleCode = { SUPERVISOR: 'SUPERVISOR' }
const apiClient = Object.fromEntries(['get', 'post', 'patch'].map(method =>
  [method, (...args) => responder(method, ...args)]))
const module = { exports: {} }
new Function('module', 'exports', 'useAuthStore', 'RoleCode', 'apiClient', 'intentJournal', code)(
  module, module.exports, useAuthStore, RoleCode, apiClient, intentJournal)
const { droneRegistryService: service, droneError, logDroneError } = module.exports

const version = 'a'.repeat(64)
const nextVersion = 'b'.repeat(64)
const drone = { id: 'd1', serialNo: 'Drone-A', model: 'Model A', checklistVersion: 'v1', status: 'ACTIVE', version }
const latest = { ...drone, status: 'RETIRED', model: null, version: nextVersion }
const form = { serialNo: ' Drone-A ', model: ' ', checklistVersion: '', status: 'ACTIVE', reason: ' Đăng ký ' }
const result = (data, status = 200, etag = '"' + data.version + '"') => ({ data, status, headers: { etag } })
const problem = (status, code) => Object.assign(new Error(code), { response: { status, data: { code, correlationId: 'cid' } } })
const patch = { model: '', checklistVersion: '', status: 'RETIRED', reason: 'Bảo trì' }

function setup(handler) {
  journal.clear()
  auth = { user: { id: 's1', role: 'SUPERVISOR' }, isAuthenticated: true, authEpoch: 1 }
  const calls = []
  responder = (method, path, ...args) => {
    calls.push([method, path, ...args])
    return handler(method, path, ...args)
  }
  return calls
}

test('list preserves opaque cursors and status, and distinguishes a valid empty page', async () => {
  const cursor = 'opaque+/= %'
  const calls = setup((_method, _path, { params }) => ({ data: !params.cursor && params.status
    ? { items: [drone], nextCursor: cursor }
    : { items: [], nextCursor: null } }))
  assert.deepEqual(await service.list(), { items: [], nextCursor: null })
  const first = await service.list('ACTIVE')
  assert.equal(first.nextCursor, cursor)
  assert.deepEqual(await service.list('ACTIVE', first.nextCursor), { items: [], nextCursor: null })
  assert.deepEqual(calls.map(call => call[2].params), [{ limit: 25 }, { status: 'ACTIVE', limit: 25 },
    { status: 'ACTIVE', cursor, limit: 25 }])
  assert.ok(calls.every(([method, path]) => method === 'get' && path === '/drones'))
})

test('only Supervisor can read and write', async () => {
  const calls = setup(() => {})
  auth.user.role = 'PROJECT_MANAGER'
  await assert.rejects(service.list(), /Giám sát/)
  await assert.rejects(service.detail(drone.id), /Giám sát/)
  await assert.rejects(service.create(form), /Giám sát/)
  assert.equal(calls.length, 0)
})

test('create normalizes fields, then reads current detail for both 201 and replay 200', async () => {
  for (const status of [201, 200]) {
    const calls = setup(method => method === 'post' ? result(drone, status) : result(latest))
    assert.deepEqual((await service.create(form)).detail.drone, latest)
    assert.deepEqual(calls[0].slice(0, 3), ['post', '/drones', {
      serialNo: 'Drone-A', model: null, checklistVersion: null, status: 'ACTIVE', reason: 'Đăng ký',
    }])
    assert.match(calls[0][3].headers['Idempotency-Key'], /^[!-~]{1,150}$/)
    assert.deepEqual(calls[1].slice(0, 2), ['get', '/drones/d1'])
    assert.deepEqual(calls[1][2].fetchOptions, { cache: 'no-store' })
    assert.equal(service.pending(), null)
  }
})

test('invalid create fields do not dispatch and duplicate serial reports its own error', async () => {
  const error = problem(409, 'drone_serial_conflict')
  const calls = setup(() => { throw error })
  for (const fields of [{ serialNo: 'Đ-01' }, { checklistVersion: 'é' }, { model: 'ồ'.repeat(121) },
    { reason: ' ' }, { status: 'INACTIVE' }]) {
    await assert.rejects(service.create({ ...form, ...fields }))
  }
  assert.equal(calls.length, 0)
  await assert.rejects(service.create(form), error)
  assert.equal(droneError(error), 'Serial thiết bị đã tồn tại.')
  assert.equal(service.pending(), null)
})

test('PATCH sends a strong If-Match after a weak read and clears metadata with null', async () => {
  const calls = setup(method => method === 'patch' ? result(latest) : result(drone, 200, 'W/"' + version + '"'))
  const detail = await service.detail('d1')
  await service.update(detail, { ...patch, checklistVersion: 'v1' })
  assert.deepEqual(calls[1].slice(0, 3), ['patch', '/drones/d1', { model: null, status: 'RETIRED', reason: 'Bảo trì' }])
  assert.equal(calls[1][3].headers['If-Match'], '"' + version + '"')
  await service.update({ drone: latest, etag: '"' + nextVersion + '"' }, {
    model: '', checklistVersion: '', status: 'ACTIVE', reason: 'Hoạt động lại',
  })
  assert.deepEqual(calls[3][2], { checklistVersion: null, status: 'ACTIVE', reason: 'Hoạt động lại' })
})

test('missing, unquoted, uppercase or mismatched ETag permits viewing but prevents PATCH', async () => {
  for (const header of ['', version, '"' + version.toUpperCase() + '"', '"' + nextVersion + '"']) {
    const calls = setup(() => result(drone, 200, header))
    const detail = await service.detail('d1')
    assert.equal(detail.etag, null)
    await assert.rejects(service.update(detail, patch), /Chưa xác minh được phiên bản thiết bị/)
    assert.equal(calls.length, 1)
  }
})

test('conflict requires a new detail read and later explicit save with a new key', async () => {
  const error = problem(409, 'concurrency_conflict')
  const calls = setup(method => {
    if (method === 'patch' && calls.length === 2) throw error
    return result(calls.length === 1 ? drone : { ...drone, model: 'New model', version: nextVersion })
  })
  await assert.rejects(service.update(await service.detail('d1'), patch), error)
  assert.equal(droneError(error), 'Thông tin thiết bị đã thay đổi. Vui lòng kiểm tra lại.')
  assert.equal(service.pending(), null)
  const detail = await service.detail('d1')
  assert.equal(calls.length, 3)
  await service.update(detail, patch)
  assert.notEqual(calls[1][3].headers['Idempotency-Key'], calls[3][3].headers['Idempotency-Key'])
  assert.equal(calls[3][3].headers['If-Match'], '"' + nextVersion + '"')
})

test('timeout retries the exact PATCH, and a stored receipt only retries GET', async () => {
  const calls = setup(method => {
    if (method === 'patch' && calls.length === 2) throw new Error('timeout')
    if (method === 'get' && calls.length === 4) throw new Error('readback unavailable')
    if (method === 'patch') return result({ ...drone, version: nextVersion })
    return result(calls.length === 1 ? drone : latest)
  })
  await assert.rejects(service.update(await service.detail('d1'), patch), /timeout/)
  const held = service.pending()
  assert.ok(held?.key)
  await assert.rejects(service.update({ drone, etag: '"' + version + '"' }, patch), /đang chờ/)
  auth.authEpoch++
  await assert.rejects(service.resume(), /readback unavailable/)
  assert.deepEqual(calls[1], calls[2])
  assert.equal(service.pending().receipt.id, drone.id)
  assert.deepEqual((await service.resume()).detail.drone, latest)
  assert.equal(calls.filter(call => call[0] === 'patch').length, 2)
  assert.equal(service.pending(), null)
})

test('pending registration survives a denied retry and is scoped to the original Supervisor', async () => {
  const forbidden = problem(403, 'access_forbidden')
  const calls = setup(() => {
    if (calls.length === 1) throw new Error('timeout')
    if (calls.length === 2) throw forbidden
    return result(drone)
  })
  await assert.rejects(service.create(form), /timeout/)
  const held = service.pending()
  auth.user.id = 's2'
  assert.equal(service.pending(), null)
  await assert.rejects(service.resume(), /Không có yêu cầu/)
  auth.user.id = 's1'
  await assert.rejects(service.resume(), forbidden)
  assert.equal(droneError(forbidden), 'Bạn không có quyền quản lý thiết bị Drone.')
  assert.deepEqual(service.pending(), held)
  await service.resume()
  assert.deepEqual(calls.slice(0, 3), Array(3).fill(calls[0]))
})

test('a successful write with weak ETag is reported without repeating the mutation', async () => {
  const calls = setup(method => method === 'post' ? result(drone, 201, 'W/"' + version + '"') : result(drone))
  const outcome = await service.create(form)
  assert.equal(outcome.strongWriteEtag, true)
  assert.equal(outcome.detail.etag, '"' + version + '"')
  assert.equal(service.pending(), null)
  assert.deepEqual(calls.map(([method]) => method), ['post', 'get'])
})

test('user messages hide unknown HTTP errors and raw transport messages while preserving local validation', async () => {
  const fallback = 'Không thể lưu thiết bị. Vui lòng thử lại.'
  assert.equal(droneError(problem(502, 'upstream_internal_failure')), fallback)
  assert.equal(droneError(problem(400, 'constructor')), fallback)
  assert.equal(droneError(new Error('Network Error: GET /drones/d1')), fallback)
  assert.equal(droneError(problem(403, 'csrf_failed')), 'Phiên làm việc không còn hợp lệ. Vui lòng đăng nhập lại.')
  await assert.rejects(service.create({ ...form, reason: ' ' }), error => {
    assert.equal(droneError(error), 'Nhập lý do từ 1 đến 1.000 ký tự.')
    return true
  })
})

test('debug logging keeps technical error details in the console', ({ mock }) => {
  const log = mock.method(console, 'error', () => {})
  logDroneError('Load detail', problem(502, 'upstream_internal_failure'))
  assert.deepEqual(log.mock.calls[0].arguments, ['[Drone registry] Load detail', {
    status: 502,
    code: 'upstream_internal_failure',
    correlationId: 'cid',
    detail: undefined,
    message: 'upstream_internal_failure',
  }])
})
