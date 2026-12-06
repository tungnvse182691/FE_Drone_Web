import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/projectExportService.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'cjs' })

function load(requests, onManifest = () => {}) {
  const projectId = 'p'
  const exportId = 'e'
  const hash = 'a'.repeat(64)
  const detail = {
    id: exportId, projectId, kind: 'DOSSIER', format: 'PDF', status: 'SUCCEEDED',
    createdAt: '2026-01-01', expiresAt: '2099-01-01', version: 'v1', snapshotId: 's', snapshotHash: hash,
  }
  const apiClient = {
    async get(path, config) {
      requests.push([path.split('/').at(-1), config.signal])
      config.signal?.throwIfAborted()
      if (path.endsWith('/manifest')) {
        onManifest()
        return { data: { ...detail, schemaVersion: 'anh02.export.v1', files: [], sections: [], sourceRevisions: [] }, headers: { etag: hash } }
      }
      if (path.endsWith('/content')) {
        const data = new Blob(['test export'], { type: 'application/pdf' })
        const digest = Buffer.from(await crypto.subtle.digest('SHA-256', await data.arrayBuffer())).toString('hex')
        return { data, headers: { etag: digest } }
      }
      return { data: detail, headers: { etag: detail.version } }
    },
  }
  const module = { exports: {} }
  const dependencies = {
    '../client': { apiClient },
    '../versionEtag': { verifiedVersionEtag: (etag, version) => etag === version },
    '../../store/authStore': { useAuthStore: { getState: () => ({ authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }) } },
  }
  new Function('module', 'require', code)(module, name => dependencies[name])
  return module.exports.projectExportService
}

test('an export download uses the same abort signal across all verified GETs', async () => {
  const requests = []
  const { signal } = new AbortController()
  const service = load(requests)
  const file = await service.content('p', 'e', signal)
  assert.equal(await file.blob.text(), 'test export')
  assert.deepEqual(requests, [['e', signal], ['manifest', signal], ['content', signal]])
})

test('leaving after the manifest prevents the binary GET', async () => {
  const requests = []
  const controller = new AbortController()
  const service = load(requests, () => controller.abort())
  await assert.rejects(service.content('p', 'e', controller.signal), /phiên xuất hồ sơ đã thay đổi/i)
  assert.deepEqual(requests, [['e', controller.signal], ['manifest', controller.signal]])
})
