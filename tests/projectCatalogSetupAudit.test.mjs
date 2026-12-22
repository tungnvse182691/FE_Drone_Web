import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const read = (rel) => readFile(new URL(`../${rel}`, import.meta.url), 'utf8')

async function loadHandoverService({ apiClient, fetchImpl, authState, readUploadPartUrl }) {
  const source = await read('src/api/services/handoverUploadService.ts')
  const etag = await read('src/api/versionEtag.ts')
  const { code } = await transform(etag + '\n' + source.replace(/^import .+$/gm, ''), {
    loader: 'ts',
    format: 'cjs',
  })
  const storage = new Map()
  const module = { exports: {} }
  new Function(
    'module',
    'apiClient',
    'useAuthStore',
    'sessionStorage',
    'fetch',
    'readUploadPartUrl',
    code,
  )(
    module,
    apiClient,
    { getState: () => authState },
    {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, v),
      removeItem: (k) => storage.delete(k),
    },
    fetchImpl,
    readUploadPartUrl,
  )
  return { exports: module.exports, storage }
}

test('validateHandoverFile enforces PDF type, non-empty, and 20 MiB limit', async () => {
  const { exports } = await loadHandoverService({
    apiClient: {},
    fetchImpl: async () => { throw new Error('unused') },
    authState: { authEpoch: 1, user: { id: 'sup-1' } },
    readUploadPartUrl: async () => '',
  })
  const { validateHandoverFile, HANDOVER_MAX_BYTES } = exports

  assert.match(validateHandoverFile(null), /Bắt buộc/)
  assert.match(validateHandoverFile(new File(['hello'], 'notes.txt', { type: 'text/plain' })), /PDF/)
  assert.match(validateHandoverFile(new File([], 'empty.pdf', { type: 'application/pdf' })), /rỗng/)
  assert.match(
    validateHandoverFile({ name: 'huge.pdf', type: 'application/pdf', size: HANDOVER_MAX_BYTES + 1 }),
    /20 MiB/,
  )
  assert.equal(validateHandoverFile(new File(['%PDF-1.7'], 'handover.pdf', { type: 'application/pdf' })), '')
})

test('handoverUploadService.stage reports transfer progress, omits credentials on signed PUT, and completes only on VERIFIED', async () => {
  const payload = '%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n'
  const file = new File([payload], 'bien-ban-ban-giao.pdf', { type: 'application/pdf' })
  const sha = createHash('sha256').update(payload).digest('hex')
  const progressEvents = []
  const putCalls = []
  let getCount = 0

  const apiClient = {
    async post(path, body, config) {
      if (path === '/projects/handover-upload-intents') {
        assert.equal(body.purpose, 'DOCUMENT')
        assert.equal(body.mediaType, 'application/pdf')
        assert.equal(body.checksumSha256, sha)
        assert.ok(config?.headers?.['Idempotency-Key'])
        return { data: { id: 'up-1', fileId: 'file-1', status: 'PENDING', partSizeBytes: 24, version: 'v1' } }
      }
      if (path === '/uploads/up-1/complete') {
        assert.equal(body.checksumSha256, sha)
        assert.equal(body.parts.length, Math.ceil(file.size / 24))
        assert.equal(config?.headers?.['If-Match'], '"v1"')
        return { data: { status: 'VERIFYING' } }
      }
      assert.fail(`Unexpected POST ${path}`)
    },
    async get(path) {
      assert.equal(path, '/uploads/up-1')
      getCount += 1
      if (getCount <= 2) {
        return { data: { id: 'up-1', fileId: 'file-1', status: 'PENDING', partSizeBytes: 24, version: 'v1' }, headers: { etag: '"v1"' } }
      }
      return { data: { id: 'up-1', fileId: 'file-1', status: 'VERIFIED', partSizeBytes: 24, version: 'v2' }, headers: { etag: '"v2"' } }
    },
  }

  const fetchImpl = async (url, init) => {
    putCalls.push({ url, method: init.method, credentials: init.credentials })
    return {
      ok: true,
      headers: { get: (name) => (name.toLowerCase() === 'etag' ? `"part-etag-${putCalls.length}"` : null) },
    }
  }

  const { exports } = await loadHandoverService({
    apiClient,
    fetchImpl,
    authState: { authEpoch: 1, user: { id: 'sup-1' } },
    readUploadPartUrl: async (_id, part) => `https://storage.example/signed-part-${part}`,
  })

  const staged = await exports.handoverUploadService.stage(
    file,
    undefined,
    undefined,
    (p) => progressEvents.push(p),
  )

  assert.equal(staged.fileId, 'file-1')
  assert.equal(staged.etag, '"v2"')
  assert.equal(staged.sha256, sha)
  assert.equal(putCalls.length, Math.ceil(file.size / 24))
  assert.ok(putCalls.every((c) => c.method === 'PUT' && c.credentials === 'omit'))

  const phases = progressEvents.map((e) => e.phase)
  assert.ok(phases.includes('hashing'))
  assert.ok(phases.includes('creating'))
  assert.ok(phases.includes('uploading'))
  assert.ok(phases.includes('completing'))
  assert.ok(phases.includes('verifying'))
  assert.equal(phases.at(-1), 'verified')
})

test('handoverUploadService.stage rejects FAILED/REJECTED verification and aborts on session switch', async () => {
  const file = new File(['%PDF-1.7'], 'bad.pdf', { type: 'application/pdf' })
  const authState = { authEpoch: 1, user: { id: 'sup-1' } }

  const { exports: failExports } = await loadHandoverService({
    apiClient: {
      async post() {
        return { data: { id: 'up-fail', fileId: 'f-fail', status: 'PENDING', partSizeBytes: 100, version: 'v1' } }
      },
      async get() {
        return { data: { id: 'up-fail', fileId: 'f-fail', status: 'REJECTED', partSizeBytes: 100, version: 'v2' }, headers: { etag: '"v2"' } }
      },
    },
    fetchImpl: async () => { throw new Error('must not upload rejected session') },
    authState,
    readUploadPartUrl: async () => '',
  })
  await assert.rejects(failExports.handoverUploadService.stage(file), /chưa xác minh được tệp/i)

  const switchingAuth = { authEpoch: 1, user: { id: 'sup-1' } }
  const { exports: switchExports } = await loadHandoverService({
    apiClient: {
      async post() {
        switchingAuth.authEpoch = 2
        return { data: { id: 'up-2', fileId: 'f-2', status: 'PENDING', partSizeBytes: 100, version: 'v1' } }
      },
      async get() { throw new Error('must not continue after session change') },
    },
    fetchImpl: async () => { throw new Error('unused') },
    authState: switchingAuth,
    readUploadPartUrl: async () => '',
  })
  await assert.rejects(switchExports.handoverUploadService.stage(file), /Phiên đã thay đổi/i)
})

test('truncateKmDisplay and displayKm truncate to 2 decimal places without rounding while preserving raw precision', async () => {
  const [fmtSrc, distSrc] = await Promise.all([
    read('src/utils/formatQuantity.ts'),
    read('src/utils/projectDistanceDisplay.ts'),
  ])
  const combined = fmtSrc + '\n' + distSrc.replace(/^import .+$/gm, '')
  const { code } = await transform(combined, { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', code)(module)
  const { truncateKmDisplay, displayKm } = module.exports

  assert.equal(truncateKmDisplay(1.27999), '1.27')
  assert.equal(displayKm(1.27999), '1.27 km')
  assert.equal(truncateKmDisplay(1.2712123655391705), '1.27')
  assert.equal(truncateKmDisplay(12.45), '12.45')
  assert.equal(truncateKmDisplay(0.999), '0.99')
  assert.equal(truncateKmDisplay(0), '0.00')
  assert.equal(displayKm(Number.NaN), 'Chưa có dữ liệu')
})

test('CreateProjectModal and ProjectList implement UI-02 pre-verification, focus-first-invalid, 403 distinction, and clean copy', async () => {
  const [createModal, projectList, projectService] = await Promise.all([
    read('src/pages/(pm)/projects/CreateProjectModal.tsx'),
    read('src/pages/(pm)/ProjectList.tsx'),
    read('src/api/services/projectService.ts'),
  ])

  // 2-column desktop layout + UI-02 verification panel + focus-first-invalid
  assert.match(createModal, /max-w-6xl/)
  assert.match(createModal, /handover-verification-panel/)
  assert.match(createModal, /Tải lên & xác minh PDF/)
  assert.match(createModal, /querySelector<HTMLElement>\(\s*'\[aria-invalid="true"\]/)

  // Session isolation clears stagedHandover; 403 forbidden distinguished; no internal "từ CSDL"
  assert.match(projectList, /setStagedHandover\(null\)/)
  assert.match(projectList, /catalogErrorStatus === 403/)
  assert.doesNotMatch(projectList, /từ CSDL/)

  // projectService reuses verified stagedHandover when matching current handoverFile
  assert.match(projectService, /stagedHandover\?: HandoverStaged \| null/)
  assert.match(projectService, /canReuseStaged/)
})

test('fetchProjectFallbackDescriptions resolves work-package.description when overviews.locality is null', async () => {
  const [mapSrc, queriesSrc] = await Promise.all([
    read('src/utils/mapConcurrent.ts'),
    read('src/api/services/projectQueries.ts'),
  ])
  const strippedQueries = queriesSrc.replace(/^import .+$/gm, '')
  const { code } = await transform(mapSrc + '\n' + strippedQueries, {
    loader: 'ts',
    format: 'cjs',
  })
  const calls = []
  const module = { exports: {} }
  const readProjectWorkPackage = async (projectId) => {
    calls.push(projectId)
    if (projectId === 'p-thu-duc') {
      return { projectId: 'p-thu-duc', description: '  Thủ Đức  ' }
    }
    if (projectId === 'p-empty') {
      return { projectId: 'p-empty', description: null }
    }
    throw new Error('network error')
  }
  new Function(
    'module',
    'queryOptions',
    'apiClient',
    'mapBackendProjectToHub',
    'projectService',
    'readProjectCatalog',
    'readProjectWorkPackage',
    'RoleCode',
    code,
  )(
    module,
    (opts) => opts,
    {},
    (x) => x,
    {},
    async () => ({ items: [] }),
    readProjectWorkPackage,
    { SUPERVISOR: 'SUPERVISOR', PROJECT_MANAGER: 'PROJECT_MANAGER' },
  )

  const { fetchProjectFallbackDescriptions, applyProjectOverviewToHub } = module.exports
  const fallback = await fetchProjectFallbackDescriptions(['p-thu-duc', 'p-empty', 'p-err'])
  assert.deepEqual(fallback, { 'p-thu-duc': 'Thủ Đức' })
  assert.deepEqual(calls.sort(), ['p-empty', 'p-err', 'p-thu-duc'])

  // Precedence: explicit overviews.locality wins over fallback description
  const withLocality = applyProjectOverviewToHub(
    { id: 'p-thu-duc', name: 'Kênh Đông Report', region: 'Thủ Đức', length_km: 0, open_defects: 0 },
    { projectId: 'p-thu-duc', locality: 'TP. Thủ Đức (chính thức)' },
  )
  assert.equal(withLocality.region, 'TP. Thủ Đức (chính thức)')

  // Null overviews.locality preserves base/fallback region without wiping it to empty
  const withNullLocality = applyProjectOverviewToHub(
    { id: 'p-thu-duc', name: 'Kênh Đông Report', region: 'Thủ Đức', length_km: 0, open_defects: 0 },
    { projectId: 'p-thu-duc', locality: null },
  )
  assert.equal(withNullLocality.region, 'Thủ Đức')
})

test('ProjectList, ProjectOverview, and ProjectLocalityCard consistently display and refresh fallback locality without localStorage hacks', async () => {
  const [projectList, projectOverview, localityCard] = await Promise.all([
    read('src/pages/(pm)/ProjectList.tsx'),
    read('src/pages/(pm)/ProjectOverview.tsx'),
    read('src/pages/(pm)/project-overview/ProjectLocalityCard.tsx'),
  ])

  assert.match(projectList, /projectFallbackDescriptionsQuery/)
  assert.match(projectList, /project-fallback-descriptions/)
  assert.doesNotMatch(projectList, /localStorage/)

  assert.match(projectOverview, /fallbackDescription=\{project\.region\}/)
  assert.match(projectOverview, /refreshProjectFacts\(/)

  assert.match(localityCard, /fallbackDescription\?: string/)
  assert.match(localityCard, /effectiveLocality/)
  assert.doesNotMatch(localityCard, /localStorage/)
})
