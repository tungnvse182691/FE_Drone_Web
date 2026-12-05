import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/coverageDocumentService.ts', import.meta.url), 'utf8')
const etagSource = await readFile(new URL('../src/api/versionEtag.ts', import.meta.url), 'utf8')
const { code } = await transform(etagSource + '\n' + source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
const dependencies = `
const apiClient = {
  get: (...args) => globalThis.coverageClient.get(...args),
  post: (...args) => globalThis.coverageClient.post(...args),
}
const fastTrackStorage = () => 'upload'
const runOfficeWrite = write => write()
const useAuthStore = { getState: () => ({ authEpoch: 1, user: { role: 'SUPERVISOR' } }) }
const isAxiosError = error => error?.isAxiosError === true
`
const { coverageDocumentService } = await import('data:text/javascript;base64,' + Buffer.from(dependencies + code).toString('base64'))
const file = new File(['%PDF-1.7'], 'maintenance.pdf', { type: 'application/pdf' })
const sha = createHash('sha256').update(Buffer.from(await file.arrayBuffer())).digest('hex')
const complete = { key: 'held-key', etag: '"old"', body: { parts: [{ partNumber: 1, eTag: '"part"' }], checksumSha256: sha } }
const conflict = Object.assign(new Error('Concurrency conflict'), {
  isAxiosError: true, response: { status: 412, data: { code: 'auth_concurrency_conflict' } },
})

function setup(firstError, afterConflict = 'PENDING', prefix = '') {
  let status = 'PENDING'
  const session = () => ({ id: 'session', fileId: 'file', partSizeBytes: 100, status, version: 'fresh' })
  const journal = {
    key: 'upload-key',
    body: { purpose: 'MAINTENANCE_BASIS', projectId: 'project', targetId: 'project', fileName: file.name,
      mediaType: file.type, sizeBytes: file.size, checksumSha256: sha },
    receipt: session(),
    parts: complete.body.parts,
    leases: {},
    complete,
  }
  const storage = new Map([['upload', JSON.stringify(journal)]])
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  }
  const sent = []
  globalThis.coverageClient = {
    async get(path) {
      if (path === '/uploads/session') return { data: session(), headers: { etag: `${prefix}"fresh"` } }
      if (path === '/files/file') return { data: {
        id: 'file', status, checksumSha256: sha, sizeBytes: file.size, version: 'file-v',
      }, headers: { etag: `${prefix}"file-v"` } }
      if (path === '/projects/project/road-coverage') return { data: {
        projectId: 'project', version: 'coverage-v',
        sources: [{ kind: 'MAINTENANCE_BASIS', provenance: 'SOURCE_NOT_EXTERNALLY_VERIFIED', id: 'file', fileId: 'file', version: 'file-v' }],
      }, headers: { etag: `${prefix}"coverage-v"` } }
      throw new Error('Unexpected GET ' + path)
    },
    async post(path, body, { headers }) {
      assert.equal(path, '/uploads/session/complete')
      sent.push({ body, headers })
      if (sent.length === 1) {
        status = afterConflict
        throw firstError
      }
      status = 'VERIFIED'
      return { data: session() }
    },
  }
  return { sent, storage }
}

test('a confirmed stale If-Match retries completion with the fresh version and a new key', async () => {
  const { sent, storage } = setup(conflict)
  const verified = await coverageDocumentService.upload('project', file)
  assert.equal(verified.etag, '"coverage-v"')
  assert.equal(storage.has('upload'), false)
  assert.deepEqual(sent.map(command => command.headers['If-Match']), ['"old"', '"fresh"'])
  assert.notEqual(sent[1].headers['Idempotency-Key'], sent[0].headers['Idempotency-Key'])
  assert.deepEqual(sent[1].body, sent[0].body)
})

test('a session already verified after a conflict does not get another completion', async () => {
  const { sent } = setup(conflict, 'VERIFIED')
  assert.equal((await coverageDocumentService.upload('project', file)).id, 'file')
  assert.equal(sent.length, 1)
})

test('weak response ETags preserve strong If-Match and the returned coverage version', async () => {
  const { sent } = setup(conflict, 'PENDING', 'W/')
  assert.equal((await coverageDocumentService.upload('project', file)).etag, '"coverage-v"')
  assert.deepEqual(sent.map(command => command.headers['If-Match']), ['"old"', '"fresh"'])
})

test('a network failure preserves the original idempotency key, version and body', async () => {
  const network = new Error('Network error')
  const { sent, storage } = setup(network)
  await assert.rejects(coverageDocumentService.upload('project', file), error => error === network)
  assert.equal(sent.length, 1)
  assert.deepEqual(JSON.parse(storage.get('upload')).complete, complete)
})
