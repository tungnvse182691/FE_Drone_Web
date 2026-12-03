import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/projectWarrantyService.ts', import.meta.url), 'utf8')
const etagSource = await readFile(new URL('../src/api/versionEtag.ts', import.meta.url), 'utf8')
const { code } = await transform(etagSource + '\n' + source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
const dependencies = `
const apiClient = {
  get: (...args) => globalThis.warrantyClient.get(...args),
  post: (...args) => globalThis.warrantyClient.post(...args),
}
const useAuthStore = { getState: () => globalThis.warrantyAuth }
`
const { projectWarrantyService } = await import('data:text/javascript;base64,' + Buffer.from(dependencies + code).toString('base64'))

const storageKey = 'rg_warranty:sup:SUPERVISOR:project'
const body = {
  scope: 'ROAD_SECTION', roadSectionId: 'road', handoverDocumentId: 'handover',
  sourceDocumentId: 'file', handoverDate: '2026-11-01', warrantyStartDate: '2026-11-02',
  warrantyEndDate: '2027-11-02', terms: 'Warranty terms',
  status: 'ACTIVE', retainedValue: null, operationId: 'original-operation',
}
const { operationId, status, retainedValue, ...input } = body
const receipt = { ...input, status, retainedValue, warrantyId: 'warranty', projectId: 'project' }
const handover = { kind: 'HANDOVER', id: 'handover', fileId: 'file', from: body.handoverDate, provenance: 'SOURCE_NOT_EXTERNALLY_VERIFIED' }

function setup({ journal, sources = [handover], warrantyVisible = true, postError } = {}) {
  const storage = new Map(journal ? [[storageKey, JSON.stringify(journal)]] : [])
  const posts = []
  let gets = 0
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  }
  globalThis.warrantyAuth = { isAuthenticated: true, authEpoch: 1, user: { id: 'sup', role: 'SUPERVISOR' } }
  globalThis.warrantyClient = {
    async get(path) {
      gets++
      if (path === '/projects/project/work-package') return { data: {
        projectId: 'project', warranties: [], roadSections: [{ roadSectionId: 'road' }],
      } }
      assert.equal(path, '/projects/project/road-coverage')
      return { data: {
        projectId: 'project', version: 'coverage-v',
        sources: [...sources, ...(warrantyVisible ? [{
          kind: 'WARRANTY', id: 'warranty', fileId: 'file', from: body.warrantyStartDate, to: body.warrantyEndDate,
        }] : [])],
      }, headers: { etag: 'W/"coverage-v"' } }
    },
    async post(path, payload) {
      assert.equal(path, '/projects/project/warranties')
      assert.deepEqual(JSON.parse(storage.get(storageKey)).body, payload)
      posts.push(payload)
      if (postError) throw postError
      return { data: receipt }
    },
  }
  return { posts, storage, reads: () => gets }
}

test('an explicitly resumed request sends the original body and operationId', async () => {
  const { posts, storage } = setup({ journal: { body } })
  await projectWarrantyService.read('project')
  assert.deepEqual(posts, [])
  await projectWarrantyService.submit('project')
  assert.deepEqual(posts, [body])
  assert.equal(storage.has(storageKey), false)
})

test('a receipt reads back even if the original handover has left the source list', async () => {
  const { posts, storage, reads } = setup({ journal: { body, receipt }, sources: [] })
  await projectWarrantyService.submit('project')
  assert.equal(reads(), 2)
  assert.deepEqual(posts, [])
  assert.equal(storage.has(storageKey), false)
})

test('a receipt is saved before readback and later attempts only read', async () => {
  const { posts, storage } = setup({ journal: { body }, warrantyVisible: false })
  await assert.rejects(projectWarrantyService.submit('project'), /chưa GET/)
  assert.deepEqual(JSON.parse(storage.get(storageKey)), { body, receipt })
  await assert.rejects(projectWarrantyService.submit('project'), /chưa GET/)
  assert.deepEqual(posts, [body])
})

test('a failed POST preserves the original journal for a later retry', async () => {
  const networkError = new Error('Network error')
  const { posts, storage } = setup({ journal: { body }, postError: networkError })
  await assert.rejects(projectWarrantyService.submit('project'), error => error === networkError)
  assert.deepEqual(posts, [body])
  assert.deepEqual(JSON.parse(storage.get(storageKey)), { body })
})

test('a new warranty uses the accepted handover reference and its verified file', async () => {
  const { posts } = setup()
  await projectWarrantyService.submit('project', input)
  assert.equal(posts.length, 1)
  assert.notEqual(posts[0].operationId, operationId)
  assert.deepEqual({ ...posts[0], operationId }, body)
})

test('maintenance, synthetic handover and a different file cannot be used for a write', async () => {
  for (const sources of [
    [{ ...handover, kind: 'MAINTENANCE_BASIS' }],
    [{ ...handover, provenance: 'TEST_ONLY' }],
    [{ ...handover, fileId: 'other-file' }],
  ]) {
    const journal = { body }
    const { posts, storage } = setup({ journal, sources })
    await assert.rejects(projectWarrantyService.submit('project'), /Nguồn bảo hành/)
    await assert.rejects(projectWarrantyService.submit('project', input), /yêu cầu bảo hành đang chờ/)
    assert.deepEqual(posts, [])
    assert.deepEqual(JSON.parse(storage.get(storageKey)), journal)

    const fresh = setup({ sources })
    await assert.rejects(projectWarrantyService.submit('project', input), /Nguồn bảo hành/)
    assert.deepEqual(fresh.posts, [])
    assert.equal(fresh.storage.has(storageKey), false)
  }
})

test('a different account or project cannot resume the stored request', async () => {
  const { posts, storage, reads } = setup({ journal: { body } })
  await assert.rejects(projectWarrantyService.submit('other-project'), /yêu cầu bảo hành đang chờ/)
  globalThis.warrantyAuth.user.id = 'other-user'
  await assert.rejects(projectWarrantyService.submit('project'), /yêu cầu bảo hành đang chờ/)
  assert.equal(reads(), 0)
  assert.deepEqual(posts, [])
  assert.deepEqual(JSON.parse(storage.get(storageKey)), { body })
})
