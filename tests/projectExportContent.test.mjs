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

test('leaving the risk analytics scope cancels its pending downloads', async () => {
  const source = await readFile(new URL('../src/pages/(sup)/risk-analytics/useRiskAnalyticsState.ts', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  const values = [], refs = [], effects = []
  const requests = []
  const pending = Promise.withResolvers()
  let stateIndex, refIndex
  const auth = { authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }
  const dependencies = {
    react: {
      useState(initial) {
        const index = stateIndex++
        if (!(index in values)) values[index] = initial
        return [values[index], value => { values[index] = value }]
      },
      useRef(initial) {
        const index = refIndex++
        return refs[index] ??= { current: initial }
      },
      useCallback: callback => callback,
      useMemo: callback => callback(),
      useEffect: effect => effects.push(effect),
    },
    '@tanstack/react-query': {
      useQueryClient: () => ({}),
      useQuery: (opts) => {
        const key = opts?.queryKey?.[0]
        if (key === 'project-catalog') return { data: [{ id: 'p', code: 'P1', name: 'Project 1' }], isPending: false, isFetching: false, isError: false, refetch: async () => {} }
        if (key === 'project-overviews') return { data: {}, isPending: false, isFetching: false, isError: false, refetch: async () => {} }
        if (key === 'risk-analytics-exports') return { isSuccess: true, data: [{ id: 'e', projectId: 'p', kind: 'DOSSIER', status: 'SUCCEEDED' }], isPending: false, isFetching: false, isError: false, refetch: async () => {} }
        return { data: undefined, isPending: false, isFetching: false, isError: false, refetch: async () => {} }
      },
    },
    '../../../api/services/projectQueries': {
      projectCatalogQuery: () => ({ queryKey: ['project-catalog'] }),
      projectOverviewsQuery: () => ({ queryKey: ['project-overviews'] }),
      applyProjectOverviewToHub: p => p,
    },
    '../../../store/toastStore': { useToastStore: { getState: () => ({ success: () => {} }) } },
    '../../../store/authStore': { useAuthStore: select => select(auth) },
    './riskAnalyticsCalculations': { filterAndSortRecords: rows => rows },
    '../../../api/services/projectExportService': {
      exportError: error => error.message,
      projectExportService: {
        pending: () => null,
        list: async projectId => [{ id: 'e', projectId, kind: 'DOSSIER', status: 'SUCCEEDED' }],
        content: async (projectId, exportId, signal) => {
          requests.push({ projectId, exportId, signal })
          return pending.promise
        },
      },
    },
  }
  new Function('module', 'require', code)(module, name => dependencies[name] ?? {})
  const render = () => {
    stateIndex = refIndex = effects.length = 0
    return module.exports.useRiskAnalyticsState()
  }

  render().setSelectedProject('p')
  await render().handleRefresh()
  const risk = render()
  const cleanup = effects[0]()
  const downloads = [risk.handleDownloadFile('e'), risk.handleDownloadFile('e')]
  cleanup()
  pending.reject(new Error('Request cancelled'))
  await Promise.all(downloads)
  assert.equal(requests.length, 2)
  for (const { projectId, exportId, signal } of requests) {
    assert.equal(projectId, 'p')
    assert.equal(exportId, 'e')
    assert.equal(signal?.aborted, true)
  }
  assert.equal(render().apiError, '')
})
