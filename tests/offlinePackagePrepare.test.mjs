import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/offlineCoordinationService.ts', import.meta.url), 'utf8')
const setupCode = `const apiClient = { get: (...args) => globalThis.offlineClient.get(...args), post: (...args) => globalThis.offlineClient.post(...args) }
const useAuthStore = { getState: () => globalThis.offlineAuth }
const RoleCode = { SUPERVISOR: 'SUPERVISOR', PROJECT_MANAGER: 'PROJECT_MANAGER' }`
const { code } = await transform(setupCode + '\n' + source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
const service = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
const project = '11111111-1111-4111-8111-111111111111'
const packageId = '22222222-2222-4222-8222-222222222222'
const sourceBatchId = '33333333-3333-4333-8333-333333333333'
const sourceDeviceRegistrationId = '44444444-4444-4444-8444-444444444444'
const originId = '55555555-5555-4555-8555-555555555555'
const payloadHash = 'a'.repeat(64)
const body = JSON.stringify({
  package: { header: { projectId: project, packageId, payloadSha256: payloadHash, originIds: [originId] },
    ciphertext: 'cipher', recipients: [{}], signature: 'package-signature' },
  manifest: { sourceBatchId, sourceDeviceRegistrationId, signature: 'manifest-signature', items: [{ originId }] },
})

test('package prepare preserves the original request and only reads after receiving a receipt', async () => {
  const storage = new Map()
  globalThis.sessionStorage = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) }
  globalThis.offlineAuth = { authEpoch: 1, user: { id: 'supervisor', role: 'SUPERVISOR' } }
  const posts = []
  const view = { id: packageId, projectId: project, sourceBatchId, sourceDeviceRegistrationId, payloadHash, sourceSignature: 'manifest-signature' }
  let drop = true
  let readFails = true
  globalThis.offlineClient = {
    async post(path, raw, options) {
      posts.push({ path, raw, headers: options.headers })
      if (drop) throw new Error('lost response')
      return { data: view }
    },
    async get(path) {
      assert.equal(path, `/projects/${project}/offline/packages/${packageId}`)
      if (readFails) throw new Error('readback failed')
      return { data: view, headers: {} }
    },
  }
  assert.equal(typeof service.prepareOfflinePackage, 'function')
  await assert.rejects(service.prepareOfflinePackage(project, body), /lost response/)
  assert.equal(service.pendingOfflinePackage(project)?.hasReceipt, false)
  await assert.rejects(service.prepareOfflinePackage(project, body + '\n'), /tệp ban đầu/)
  drop = false
  await assert.rejects(service.prepareOfflinePackage(project, body), /readback failed/)
  assert.equal(service.pendingOfflinePackage(project)?.hasReceipt, true)
  assert.deepEqual(posts[0], posts[1])
  assert.equal(posts[0].raw, body)
  assert.equal(posts[0].path, `/projects/${project}/offline/packages/prepare`)
  readFails = false
  await service.prepareOfflinePackage(project)
  assert.equal(posts.length, 2)
  assert.equal(service.pendingOfflinePackage(project), null)
})

test('a selected package from a different project is rejected before POST', () => {
  assert.equal(typeof service.readOfflinePackageInput, 'function')
  assert.throws(() => service.readOfflinePackageInput('another-project', body), /dự án/)
})

test('a definite rejection allows a new prepare while rejection during replay preserves the original request', async () => {
  const storage = new Map()
  globalThis.sessionStorage = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) }
  globalThis.offlineAuth = { authEpoch: 2, user: { id: 'supervisor', role: 'SUPERVISOR' } }
  const keys = []
  const deny = Object.assign(new Error('revoked device'), { response: { status: 403, data: { code: 'offline_key_revoked' } } })
  let failure = deny
  globalThis.offlineClient = {
    async post(path, raw, options) { keys.push(options.headers['Idempotency-Key']); throw failure },
    async get() { assert.fail('unconfirmed prepare must not claim a receipt') },
  }
  await assert.rejects(service.prepareOfflinePackage(project, body), /revoked device/)
  assert.equal(service.pendingOfflinePackage(project), null)
  failure = new Error('lost response')
  await assert.rejects(service.prepareOfflinePackage(project, body), /lost response/)
  failure = deny
  await assert.rejects(service.prepareOfflinePackage(project, body), /revoked device/)
  assert.equal(service.pendingOfflinePackage(project)?.hasReceipt, false)
  assert.notEqual(keys[0], keys[1])
  assert.equal(keys[1], keys[2])
})

test('PM reads only matching batch and origin results within their own admission', async () => {
  const actorId = 'pm'
  globalThis.offlineAuth = { authEpoch: 2, user: { id: actorId, role: 'PROJECT_MANAGER' } }
  const states = ['COMMITTED', 'REPLAYED', 'PENDING_DEPENDENCY', 'STALE_SNAPSHOT', 'CONFLICT', 'REJECTED']
  const items = states.map((state, index) => {
    const id = index === 0 ? originId : `${originId.slice(0, -1)}${index}`
    return { originId: id, state, durableAcknowledgment: index < 2, serverReceivedAt: '2026-12-04T07:00:00Z',
      admission: { projectId: project, batchId: sourceBatchId, originId: id, currentImporterId: actorId } }
  })
  const requests = []
  globalThis.offlineClient = {
    async get(path) {
      requests.push(path)
      return { headers: {}, data: path.includes('/origins/') ? items[0] : { batchId: sourceBatchId, items } }
    },
    async post() { assert.fail('readback must never POST') },
  }
  assert.deepEqual(await service.readOwnOfflineResults(project, 'batches', sourceBatchId), items)
  assert.deepEqual(await service.readOwnOfflineResults(project, 'origins', originId), [items[0]])
  assert.deepEqual(requests, [`/projects/${project}/offline/batches/${sourceBatchId}`, `/projects/${project}/offline/origins/${originId}`])
  items[0].admission.currentImporterId = 'another-user'
  await assert.rejects(service.readOwnOfflineResults(project, 'batches', sourceBatchId), /không khớp/)
  globalThis.offlineAuth.user.role = 'SUPERVISOR'
  await assert.rejects(service.readOwnOfflineResults(project, 'batches', sourceBatchId), /Chỉ Chỉ huy trưởng/)
  assert.equal(requests.length, 3)
})

test('PM can explicitly reconcile only a single unacknowledged FIELD_START from their batch', async () => {
  const storage = new Map()
  globalThis.sessionStorage = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) }
  globalThis.offlineAuth = { authEpoch: 3, user: { id: 'pm', role: 'PROJECT_MANAGER' } }
  const batchId = '66666666-6666-4666-8666-666666666666'
  const item = {
    originId, kind: 'FIELD_START', state: 'PENDING_DEPENDENCY', durableAcknowledgment: false,
    serverReceivedAt: '2026-12-04T07:00:00Z',
    admission: { projectId: project, batchId, originId, currentImporterId: 'pm', sourceBatchId },
  }
  const posted = []
  let loseResponse = true
  globalThis.offlineClient = {
    async post(path, body, options) {
      posted.push({ path, body, key: options.headers['Idempotency-Key'] })
      if (loseResponse) throw new Error('lost response')
      return { data: { batchId, items: [{ ...item, admission: undefined, state: 'CONFLICT', code: 'origin_content_conflict' }] } }
    },
  }
  await assert.rejects(service.reconcileOfflineStart(project, batchId, [{ ...item, kind: 'FIELD_SUBMISSION' }]))
  await assert.rejects(service.reconcileOfflineStart(project, batchId, [item, item]))
  await assert.rejects(service.reconcileOfflineStart(project, sourceBatchId, [item]))
  await assert.rejects(service.reconcileOfflineStart(project, batchId, [{ ...item, admission: { ...item.admission, currentImporterId: 'another-user' } }]))
  assert.equal(posted.length, 0)
  await assert.rejects(service.reconcileOfflineStart(project, batchId, [item]), /lost response/)
  loseResponse = false
  const [result] = await service.reconcileOfflineStart(project, batchId, [item])
  assert.equal(result.state, 'CONFLICT')
  assert.equal(result.durableAcknowledgment, false)
  assert.deepEqual(posted[0], posted[1])
  assert.equal(posted[0].path, `/projects/${project}/offline/starts/reconcile`)
  assert.deepEqual(posted[0].body, { batchId, originId })
  assert.equal(storage.size, 0)
})

test('artifact lookup requires the requested artifact and project and does not return encrypted payloads', async () => {
  globalThis.offlineAuth = { authEpoch: 4, user: { id: 'sup', role: 'SUPERVISOR' } }
  const data = { id: originId, projectId: project, parentPackageId: packageId, taskId: sourceBatchId,
    captureOriginId: sourceDeviceRegistrationId, chunkIndex: 0, cipherEnvelopeJson: 'encrypted' }
  globalThis.offlineClient = {
    async get(path) {
      assert.equal(path, `/projects/${project}/offline/artifacts/${originId}`)
      return { data, headers: {} }
    },
  }
  assert.deepEqual(await service.readOfflineArtifact(project, originId), {
    id: originId, parentPackageId: packageId, taskId: sourceBatchId,
    captureOriginId: sourceDeviceRegistrationId, chunkIndex: 0,
  })
  delete data.projectId
  await assert.rejects(service.readOfflineArtifact(project, originId), /không khớp/)
})

test('registering a signed artifact keeps exact contents and reads an accepted receipt without another write', async () => {
  const storage = new Map()
  globalThis.sessionStorage = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) }
  globalThis.offlineAuth = { authEpoch: 5, user: { id: 'sup', role: 'SUPERVISOR' } }
  const receipt = { id: originId, parentPackageId: packageId, taskId: sourceBatchId,
    captureOriginId: sourceDeviceRegistrationId, chunkIndex: 0, envelopeFingerprint: payloadHash }
  const raw = JSON.stringify({
    manifest: { projectId: project, parentPackageId: packageId, taskId: sourceBatchId, captureOriginId: sourceDeviceRegistrationId,
      chunks: [{ artifactId: originId, index: 0, envelopeFingerprint: payloadHash }] },
    manifestSignature: 'manifest-signature', chunkIndex: 0,
    envelope: { header: { projectId: project, packageId: originId }, ciphertext: 'cipher', signature: 'envelope-signature' },
  })
  const posts = []
  let loseResponse = true
  let readFails = true
  globalThis.offlineClient = {
    async post(path, body, options) {
      posts.push({ path, body, key: options.headers['Idempotency-Key'] })
      if (loseResponse) throw new Error('lost response')
      return { data: receipt }
    },
    async get(path) {
      assert.equal(path, `/projects/${project}/offline/artifacts/${originId}`)
      if (readFails) throw new Error('readback failed')
      return { data: { ...receipt, projectId: project }, headers: {} }
    },
  }
  await assert.rejects(service.registerOfflineArtifact('another-project', raw), /dự án/)
  assert.equal(posts.length, 0)
  await assert.rejects(service.registerOfflineArtifact(project, raw), /lost response/)
  await assert.rejects(service.registerOfflineArtifact(project, raw + '\n'), /tệp ban đầu/)
  loseResponse = false
  await assert.rejects(service.registerOfflineArtifact(project, raw), /readback failed/)
  readFails = false
  assert.equal(await service.registerOfflineArtifact(project, raw), originId)
  assert.equal(posts.length, 2)
  assert.deepEqual(posts[0], posts[1])
  assert.equal(posts[0].path, `/projects/${project}/offline/artifacts`)
  assert.equal(posts[0].body, raw)
  assert.equal(storage.size, 0)
})
