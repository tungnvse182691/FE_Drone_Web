import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/handoverUploadService.ts', import.meta.url), 'utf8')
const etag = await readFile(new URL('../src/api/versionEtag.ts', import.meta.url), 'utf8')
const { code } = await transform(etag + '\n' + source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'cjs' })
const file = new File(['%PDF-1.7'], 'handover.pdf', { type: 'application/pdf' })
const sha = createHash('sha256').update('%PDF-1.7').digest('hex')
const key = 'rg_handover_upload:' + JSON.stringify(['actor', 'project', sha, file.name, file.size])
const session = { id: 'upload', fileId: 'file', partSizeBytes: 100, status: 'PENDING', version: 'v1' }

function resume(responses) {
  const journal = { intentKey: 'saved-intent', session, leaseKeys: {}, parts: [] }
  const storage = new Map([[key, JSON.stringify(journal)]])
  const reads = []
  const apiClient = {
    async get(path, options) {
      assert.equal(path, '/uploads/upload')
      assert.equal(options.fetchOptions.cache, 'no-store')
      const next = responses[Math.min(reads.length, responses.length - 1)]
      reads.push(next)
      return { data: { ...session, ...next }, headers: { etag: 'W/"v2"' } }
    },
    post() { assert.fail('Resuming a verifying or verified upload must not send a mutation') },
  }
  const module = { exports: {} }
  new Function('module', 'apiClient', 'useAuthStore', 'sessionStorage', code)(module, apiClient,
    { getState: () => ({ authEpoch: 1, user: { id: 'actor' } }) },
    { getItem: k => storage.get(k) ?? null, removeItem: k => storage.delete(k) })
  return { stage: () => module.exports.handoverUploadService.stage(file, undefined, { projectId: 'project' }), reads, storage }
}

test('handover resume returns the first freshly verified read and its canonical ETag', async () => {
  const { stage, reads, storage } = resume([{ status: 'VERIFIED', version: 'v2' }])
  assert.deepEqual(await stage(), { fileId: 'file', etag: '"v2"', sha256: sha, sizeBytes: file.size, fileName: file.name })
  assert.equal(reads.length, 1)
  assert.equal(storage.has(key), false)
})

test('handover resume polls a verifying session and rejects mismatched verification', async () => {
  for (const invalid of [{ fileId: 'another-file' }, { version: 'v3' }]) {
    const { stage, reads, storage } = resume([
      { status: 'VERIFYING', version: 'v2' },
      { status: 'VERIFIED', version: 'v2', ...invalid },
    ])
    await assert.rejects(stage, /Chưa xác minh được phiên tải/)
    assert.equal(reads.length, 2)
    assert.equal(storage.has(key), true)
  }
})
