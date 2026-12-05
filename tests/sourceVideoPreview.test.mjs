import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/sourceVideoService.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'cjs' })
const fileId = '4a8b5415-4eac-440c-ba41-2dbe1cc7733a'
const contentPath = `/api/v1/files/${fileId}/preview/content`
const ready = { sourceVideoFileId: fileId, status: 'READY', contentPath, mediaType: 'video/mp4', sizeBytes: 512 }

function fixture(metadata, fetch) {
  const module = { exports: {} }
  new Function('module', 'apiClient', 'useAuthStore', 'fetch', code)(
    module, { get: async () => ({ data: metadata.shift() }) },
    { getState: () => ({ authEpoch: 1, isAuthenticated: true }) }, fetch,
  )
  return [module.exports.sourceVideoService, { fileId, purpose: 'SURVEY_VIDEO' }, new AbortController().signal]
}

test('valid preview metadata supplies the native stream without a blocking Range probe', async () => {
  const [service, ref, signal] = fixture([ready], () => assert.fail('The video element makes the first content request'))
  const result = await service.openPreview(ref, signal)
  assert.equal(result.status, 'READY')
  assert.equal(result.stream.url, contentPath)
  assert.equal(result.stream.rangeSupported, undefined)
})

test('diagnosing a preview media error rechecks metadata on preview_not_ready', async () => {
  const [service, ref, signal] = fixture([ready, { ...ready, status: 'PROCESSING' }], async (url, options) => {
    assert.equal(url, contentPath)
    assert.equal(options.headers.Range, 'bytes=0-0')
    return Response.json({ code: 'preview_not_ready' }, { status: 409 })
  })
  assert.deepEqual(await service.openPreview(ref, signal, false, true), { status: 'PROCESSING' })
})
