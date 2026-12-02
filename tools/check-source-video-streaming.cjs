// Execute the actual service with transport doubles; no credentials or network mutation.
const fs = require('fs'), vm = require('vm'), ts = require('typescript'), assert = require('assert/strict')
const { webcrypto } = require('crypto')
let state, get, fetchImpl, cancelled, blobs
const fileId = '11111111-1111-1111-1111-111111111111'
const ref = { fileId, purpose: 'SURVEY_VIDEO' }
const meta = { id: fileId, status: 'VERIFIED', mediaType: 'video/mp4', sizeBytes: 5 }
const mod = { exports: {} }
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/api/services/sourceVideoService.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { module: mod, exports: mod.exports, Blob, crypto: webcrypto,
  URL: { createObjectURL: () => { blobs++; return 'blob:test' }, revokeObjectURL() {} },
  fetch: (...args) => fetchImpl(...args),
  require: name => name === '../client' ? { apiClient: { defaults: { baseURL: '/api/v1' }, get: (...args) => get(...args) } }
    : { useAuthStore: { getState: () => state } },
})
const service = mod.exports.sourceVideoService
function reset() {
  state = { authEpoch: 1, isAuthenticated: true }; cancelled = 0; blobs = 0
  get = async () => ({ data: meta })
  fetchImpl = async () => ({ ok: true, status: 206, headers: new Headers({ 'Content-Type': 'video/mp4', 'Content-Range': 'bytes 0-0/5' }), body: { cancel: async () => { cancelled++ } } })
}
let count = 0
async function test(name, run) { reset(); await run(); count++; console.log('PASS ' + name) }
;(async () => {
  await test('preview returns native URL, cookie-only single byte probe, no full Blob or checksum', async () => {
    const original = fetchImpl
    fetchImpl = async (url, options) => {
      assert.equal(url, '/api/v1/files/' + fileId + '/content')
      assert.equal(options.credentials, 'include'); assert.equal(options.headers.Range, 'bytes=0-0')
      assert.deepEqual(Object.keys(options.headers), ['Range'])
      return original()
    }
    const result = await service.openStream(ref, new AbortController().signal)
    assert.equal(result.url, '/api/v1/files/' + fileId + '/content')
    assert.equal(result.rangeSupported, true)
    assert.equal(result.checksumVerified, false); assert.equal(cancelled, 1); assert.equal(blobs, 0)
  })
  await test('a full response or a missing Content-Range does not confirm Range support', async () => {
    for (const status of [200, 206]) {
      fetchImpl = async () => ({ ok: true, status, headers: new Headers(), body: { cancel: async () => { cancelled++ } } })
      const result = await service.openStream(ref, new AbortController().signal)
      assert.equal(result.rangeSupported, false)
    }
    assert.equal(cancelled, 2)
  })
  await test('cancel native probe body when authentication changes before headers resolve', async () => {
    const original = fetchImpl
    fetchImpl = async () => { state.authEpoch++; return original() }
    await assert.rejects(service.openStream(ref, new AbortController().signal), e => e.kind === 'aborted')
    assert.equal(cancelled, 1)
  })
  await test('native fetch AbortError is an aborted read', async () => {
    fetchImpl = async () => { throw new DOMException('Aborted', 'AbortError') }
    await assert.rejects(service.openStream(ref, new AbortController().signal), e => e.kind === 'aborted')
  })
  await test('permission errors remain explicit without full-file fallback', async () => {
    fetchImpl = async () => ({ ok: false, status: 403, blob: async () => new Blob(['{"code":"access_forbidden"}']) })
    await assert.rejects(service.openStream(ref, new AbortController().signal), e => e.kind === 'forbidden' && /access_forbidden/.test(e.message))
    assert.equal(blobs, 0)
  })
  await test('verified download preserves SHA256 verification and rejects modified bytes', async () => {
    const checksumSha256 = require('crypto').createHash('sha256').update('video').digest('hex')
    get = async path => ({ data: path.endsWith('/content') ? new Blob(['video'], { type: 'video/mp4' }) : { ...meta, checksumSha256 } })
    const result = await service.loadBlob(ref, new AbortController().signal)
    assert.equal(result.checksumVerified, true); assert.equal(blobs, 1)
    get = async path => ({ data: path.endsWith('/content') ? new Blob(['wrong'], { type: 'video/mp4' }) : { ...meta, checksumSha256 } })
    await assert.rejects(service.loadBlob(ref, new AbortController().signal), e => e.kind === 'integrity')
    assert.equal(blobs, 1)
  })
  console.log(`${count} source-video streaming checks passed`)
})().catch(error => { console.error(error); process.exitCode = 1 })
