import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/retentionService.ts', import.meta.url), 'utf8')
const etag = await readFile(new URL('../src/api/versionEtag.ts', import.meta.url), 'utf8')
const dependencies = `
const apiClient = { get: (...args) => globalThis.holdApi.get(...args), post: (...args) => globalThis.holdApi.post(...args), put: (...args) => globalThis.holdApi.put(...args) }
const useAuthStore = { getState: () => globalThis.holdAuth }
const RoleCode = { SUPERVISOR: 'SUPERVISOR' }
`
const { code } = await transform(dependencies + etag + '\n' + source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
const { retentionService } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

function setup() {
  const storage = () => {
    const rows = new Map()
    return { getItem: key => rows.get(key) ?? null, setItem: (key, value) => rows.set(key, value), removeItem: key => rows.delete(key) }
  }
  globalThis.sessionStorage = storage()
  globalThis.localStorage = storage()
  globalThis.holdAuth = { authEpoch: 1, user: { id: 'sup', role: 'SUPERVISOR' } }
  const holds = new Map()
  const posts = []
  let readFails = false
  let loseResponse = false
  globalThis.holdApi = {
    async get(path) {
      if (readFails) throw new Error('read interrupted')
      const data = holds.get(path.split('/').at(-1))
      return { data, headers: { etag: `W/"${data.version}"` } }
    },
    async post(path, body, options) {
      const key = options.headers['Idempotency-Key']
      const first = posts.find(post => post.key === key)
      posts.push({ path, body, headers: options.headers, key })
      if (first) return { data: first.data }
      const id = body.scopeId ? `hold-${holds.size + 1}` : path.split('/').at(-2)
      const data = { id, scopeType: 'PROJECT', scopeId: 'project', createdBy: 'sup', createdAt: '2026-12-04T04:00:00Z',
        state: body.scopeId ? 'ACTIVE' : 'RELEASED', reason: body.scopeId ? body.reason : holds.get(id).reason,
        releasedBy: body.scopeId ? null : 'sup', releasedAt: body.scopeId ? null : '2026-12-04T05:00:00Z', version: body.scopeId ? 'v1' : 'v2' }
      posts.at(-1).data = data
      holds.set(id, data)
      if (loseResponse) throw new Error('response interrupted')
      return { data }
    },
  }
  return { holds, posts, interruptRead(value) { readFails = value }, interruptResponse(value) { loseResponse = value } }
}

test('a release uses the selected hold version and leaves the other hold active', async () => {
  const { posts } = setup()
  const first = await retentionService.setLegalHold('project', { enabled: true, reason: 'First' })
  const second = await retentionService.setLegalHold('project', { enabled: true, reason: 'Second' })
  const { holds: known } = await retentionService.readProjectHolds('project')
  assert.deepEqual(known.map(row => row.id), [first.id, second.id])
  await retentionService.setLegalHold('project', { enabled: false, reason: 'Release first', hold: known[0] })
  assert.equal(posts[2].headers['If-Match'], '"v1"')
  assert.deepEqual((await retentionService.readProjectHolds('project')).holds.map(row => row.state), ['RELEASED', 'ACTIVE'])
})

test('retention basis submits the reviewed versions after a weak read and propagates 412', async () => {
  const file = { fileId: 'file', basisHeadId: 'head', basisVersion: 'AAAAAAAAAAA=', inventoryVersion: 'inventory' }
  const stale = Object.assign(new Error('stale'), { response: { status: 412 } })
  let reads = 0
  let writes = 0
  globalThis.holdApi = {
    async get() {
      reads++
      return { data: file, headers: { etag: 'W/"AAAAAAAAAAA="' } }
    },
    async put(path, body, { headers }) {
      writes++
      assert.equal(path, '/projects/project/retention/files/file/basis')
      assert.deepEqual(body, { warrantyIds: ['warranty'], expectedReferenceInventoryVersion: 'inventory', reason: 'Reviewed' })
      assert.equal(headers['If-Match'], '"AAAAAAAAAAA="')
      assert.ok(headers['Idempotency-Key'])
      throw stale
    },
  }
  const { basisSnapshot } = await retentionService.getRetentionFile('project', 'file')
  await assert.rejects(retentionService.confirmRetentionBasis('project', 'file', ['warranty'], 'Reviewed', basisSnapshot), stale)
  assert.equal(reads, 1)
  assert.equal(writes, 1)
})

test('retention file details and the basis form use the same reviewed file response', async () => {
  const [detail, form] = await Promise.all([
    readFile(new URL('../src/pages/(sup)/system-control/ProjectRetentionDetailModal.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/system-control/RetentionBasisForm.tsx', import.meta.url), 'utf8'),
  ])
  assert.equal((detail.match(/retentionService\.getRetentionFile\(/g) ?? []).length, 1)
  assert.doesNotMatch(form, /retentionService\.getRetentionFile\(/)
  assert.match(detail, /initialFile=\{(?:file\.data|fileDetails\[it\.fileId\])\}/)
  assert.match(form, /\[reviewedFile\] = useState\(initialFile\)/)
  assert.match(form, /confirmRetentionBasis\(projectId, fileId, chosen, reason, reviewedFile\.basisSnapshot/)
})

test('a lost POST response replays the original command only on explicit request', async () => {
  const { posts, interruptResponse } = setup()
  interruptResponse(true)
  await assert.rejects(retentionService.setLegalHold('project', { enabled: true, reason: 'Inspection' }))
  assert.deepEqual(await retentionService.readProjectHolds('project'), { holds: [], readError: false })
  assert.equal(posts.length, 1)
  interruptResponse(false)
  await retentionService.setLegalHold('project')
  assert.equal(posts[1].key, posts[0].key)
  assert.deepEqual(posts[1].body, posts[0].body)
})

test('a received receipt survives a readback error and retry only reads it', async () => {
  const { posts, interruptRead } = setup()
  interruptRead(true)
  await assert.rejects(retentionService.setLegalHold('project', { enabled: true, reason: 'Inspection' }))
  interruptRead(false)
  assert.equal((await retentionService.setLegalHold('project')).state, 'ACTIVE')
  assert.equal(posts.length, 1)
})

test('a hold that fails to load does not hide other confirmed active holds', async () => {
  const { holds } = setup()
  const first = await retentionService.setLegalHold('project', { enabled: true, reason: 'First' })
  const second = await retentionService.setLegalHold('project', { enabled: true, reason: 'Second' })
  holds.delete(first.id)
  const result = await retentionService.readProjectHolds('project')
  assert.equal(result.readError, true)
  assert.deepEqual(result.holds, [second])
})

test('a stale hold release requires rereading and confirming again', async () => {
  const { holds } = setup()
  const selected = await retentionService.setLegalHold('project', { enabled: true, reason: 'First' })
  holds.set(selected.id, { ...holds.get(selected.id), version: 'v2' })
  const release = globalThis.holdApi.post
  globalThis.holdApi.post = (path, body, options) => {
    if (options.headers['If-Match'] === '"v1"') {
      throw Object.assign(new Error('stale version'), { response: { status: 412, data: { code: 'concurrency_conflict' } } })
    }
    return release(path, body, options)
  }
  await assert.rejects(retentionService.setLegalHold('project', { enabled: false, reason: 'Release', hold: selected }), /stale version/)
  assert.equal(retentionService.pendingLegalHold('project'), null)
  const { holds: [fresh] } = await retentionService.readProjectHolds('project')
  assert.equal(fresh.etag, '"v2"')
  assert.equal(fresh.state, 'ACTIVE')
})
