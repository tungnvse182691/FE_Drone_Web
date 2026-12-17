import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { QueryClient } from '@tanstack/react-query'

const stripSingleImports = (src) => src.replace(/^import .+$/gm, '')
const stripMultiImports = (src) =>
  src.replace(/^import\s+[\s\S]*?from\s+['"][^'"\n]+['"];?\r?\n?/gm, '')

async function loadProjectQueries() {
  const src = await readFile(new URL('../src/api/services/projectQueries.ts', import.meta.url), 'utf8')
  const { code } = await transform(stripSingleImports(src), { loader: 'ts', format: 'esm' })
  const header = `
const queryOptions = options => options;
const apiClient = {};
const projectService = {};
`
  return import(
    'data:text/javascript;base64,' + Buffer.from(header + code).toString('base64')
  )
}

async function loadQueryPersistence() {
  const src = await readFile(new URL('../src/api/queryPersistence.ts', import.meta.url), 'utf8')
  const { code } = await transform(stripSingleImports(src), { loader: 'ts', format: 'esm' })
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
}

async function loadRepairService(deps) {
  const src = await readFile(new URL('../src/api/services/repairService.ts', import.meta.url), 'utf8')
  const { code } = await transform(stripMultiImports(src), { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  const fn = new Function(
    'module',
    'exports',
    'apiClient',
    'surveyService',
    'aiApiErrorText',
    'parseFieldDueAt',
    'mapConcurrent',
    'useAuthStore',
    'verifiedVersionEtag',
    code,
  )
  fn(
    module,
    module.exports,
    deps.apiClient,
    deps.surveyService ?? {},
    deps.aiApiErrorText ?? ((e) => String(e)),
    deps.parseFieldDueAt ?? (() => 0),
    deps.mapConcurrent ?? (async (items, _c, worker) => Promise.all(items.map(worker))),
    deps.useAuthStore,
    deps.verifiedVersionEtag ?? (() => '"etag-1"'),
  )
  return module.exports
}

test('applyProjectOverviewToHub preserves UNAVAILABLE length as NaN and strictly picks unique PROJECT warranty', async () => {
  const { applyProjectOverviewToHub } = await loadProjectQueries()
  const base = {
    id: 'proj-1',
    code: 'PRJ-01',
    name: 'QL1A',
    region: 'Cũ',
    length_km: 12.5,
    routes_count: 1,
    open_defects: 2,
    stationing_text: '1 tuyến',
    kml_status: '1 tim tuyến',
    warranty_data_missing: true,
    status: 'ACTIVE',
  }

  // Case 1: UNAVAILABLE length MUST become NaN (never fake 0), ignores ROAD_SECTION warranty
  const unavail = applyProjectOverviewToHub(
    base,
    {
      projectId: 'proj-1',
      name: 'QL1A Mới',
      openDefects: { value: 5, availability: 'AVAILABLE' },
      totalLengthMeters: null,
      lengthAvailability: 'UNAVAILABLE',
      locality: 'Nghệ An',
      routes: [{ roadSectionId: 'rs-1' }, { roadSectionId: 'rs-2' }],
      warranties: [
        { id: 'w-road', scope: 'ROAD_SECTION', roadSectionId: 'rs-1', status: 'ACTIVE', handoverDate: '2026-01-01', startDate: '2026-01-01', endDate: '2027-01-01' },
        { id: 'w-proj', scope: 'PROJECT', roadSectionId: null, status: 'ACTIVE', handoverDate: '2026-01-15', startDate: '2026-02-01', endDate: '2028-02-01' },
      ],
    },
    123456,
  )
  assert.equal(Number.isNaN(unavail.length_km), true)
  assert.equal(unavail.name, 'QL1A')
  assert.equal(unavail.region, 'Nghệ An')
  assert.equal(unavail.stationing_text, '2 tuyến đã khai báo')
  assert.equal(unavail.kml_status, '2 tim tuyến')
  assert.equal(unavail.open_defects, 5)
  assert.equal(unavail.warranty_data_missing, false)
  assert.equal(unavail.handover_date, '2026-01-15')
  assert.equal(unavail.warranty_start_date, '2026-02-01')
  assert.equal(unavail.warranty_end_date, '2028-02-01')

  // Case 2: AVAILABLE length converts meters -> km and ambiguous multiple PROJECT warranties are not guessed
  const avail = applyProjectOverviewToHub(
    { ...base, name: 'Chưa cập nhật' },
    {
      projectId: 'proj-1',
      name: 'QL1A Chuẩn',
      openDefects: { value: 3, availability: 'AVAILABLE' },
      totalLengthMeters: 12450,
      lengthAvailability: 'AVAILABLE',
      locality: null,
      routes: [{ roadSectionId: 'rs-1' }],
      warranties: [
        { id: 'w-1', scope: 'PROJECT', roadSectionId: null, status: 'ACTIVE', handoverDate: '2026-01-01', startDate: '2026-01-01', endDate: '2027-01-01' },
        { id: 'w-2', scope: 'PROJECT', roadSectionId: null, status: 'PLANNED', handoverDate: '2026-02-01', startDate: '2026-02-01', endDate: '2027-02-01' },
      ],
    },
    789,
  )
  assert.equal(avail.length_km, 12.45)
  assert.equal(avail.name, 'QL1A Chuẩn')
  assert.equal(avail.region, 'Cũ')
  assert.equal(avail.warranty_data_missing, true)
  assert.ok(avail.warranty_message.includes('Nhiều hồ sơ bảo hành cấp dự án'))
})

test('repairService.fetchPackagesFromApi does NOT dispatch roadguard_state_change on GET', async () => {
  let stateChangeEvents = 0
  const prevWindow = globalThis.window
  const prevCustomEvent = globalThis.CustomEvent
  globalThis.window = {
    dispatchEvent(evt) {
      if (evt?.type === 'roadguard_state_change') stateChangeEvents++
    },
    addEventListener() {},
  }
  globalThis.CustomEvent = class {
    constructor(type) {
      this.type = type
    }
  }
  const useAuthStore = () => ({})
  useAuthStore.getState = () => ({ authEpoch: 1, user: { id: 'pm-1', role: 'PROJECT_MANAGER' }, isAuthenticated: true })
  useAuthStore.subscribe = () => () => {}

  try {
    const mod = await loadRepairService({
      useAuthStore,
      apiClient: {
        async get(url) {
          if (url.endsWith('/repair-packages')) {
            return {
              data: {
                items: [{ id: 'pkg-1', projectId: 'p1', status: 'SUBMITTED', version: 'v1' }],
                nextCursor: null,
              },
            }
          }
          if (url.endsWith('/items')) {
            return { data: { items: [], nextCursor: null } }
          }
          return { data: {} }
        },
      },
    })
    const rows = await mod.repairService.fetchPackagesFromApi('p1')
    assert.equal(rows.length, 1)
    assert.equal(stateChangeEvents, 0)
  } finally {
    globalThis.window = prevWindow
    globalThis.CustomEvent = prevCustomEvent
  }
})

test('queryPersistence enforces allowlist, verified session gate, TTL, and 401/403 purge', async () => {
  const qp = await loadQueryPersistence()
  const store = new Map()
  let clears = 0
  const adapter = {
    async getAll() {
      return Array.from(store.values())
    },
    async put(entry) {
      store.set(entry.key, entry)
    },
    async clear() {
      clears++
      store.clear()
    },
  }

  // Allowlist check
  assert.equal(qp.isPersistAllowedQueryKey(['ai-defect-type-catalog', 1, 'u1', 'PROJECT_MANAGER']), true)
  assert.equal(qp.isPersistAllowedQueryKey(['project-catalog', 1, 'u1', 'PROJECT_MANAGER']), false)
  assert.equal(qp.isPersistAllowedQueryKey(['staff-directory', 1, 'u1', 'SUPERVISOR']), false)
  assert.equal(qp.isPersistAllowedQueryKey(['cases', 1, 'u1', 'PROJECT_MANAGER']), false)

  const verifiedSession = { status: 'authenticated', isAuthenticated: true, authEpoch: 2, user: { id: 'u1', role: 'PROJECT_MANAGER' } }
  const anonSession = { status: 'anonymous', isAuthenticated: false, authEpoch: 2, user: null }

  // Anonymous or private key refused
  assert.equal(await qp.persistVerifiedStaticQuery(['ai-defect-type-catalog', 2, 'u1', 'PROJECT_MANAGER'], [{ code: 'POTHOLE' }], 1000, anonSession, adapter, 1000), false)
  assert.equal(await qp.persistVerifiedStaticQuery(['project-catalog', 2, 'u1', 'PROJECT_MANAGER'], [{ id: 'p1' }], 1000, verifiedSession, adapter, 1000), false)
  assert.equal(store.size, 0)

  // Allowed + verified session succeeds
  assert.equal(await qp.persistVerifiedStaticQuery(['ai-defect-type-catalog', 2, 'u1', 'PROJECT_MANAGER'], [{ code: 'POTHOLE' }], 10_000, verifiedSession, adapter, 10_000), true)
  assert.equal(store.size, 1)

  // Hydrate under anonymous or different user must restore 0
  const client = new QueryClient()
  try {
    assert.equal(await qp.hydrateVerifiedStaticCache(client, anonSession, adapter, 12_000), 0)
    assert.equal(await qp.hydrateVerifiedStaticCache(client, { ...verifiedSession, user: { id: 'u2', role: 'SUPERVISOR' } }, adapter, 12_000), 0)
    // Expired entry must restore 0
    assert.equal(await qp.hydrateVerifiedStaticCache(client, verifiedSession, adapter, 10_000 + qp.STATIC_PERSIST_TTL_MS + 1), 0)
    // Valid verified session within TTL restores 1
    assert.equal(await qp.hydrateVerifiedStaticCache(client, verifiedSession, adapter, 12_000), 1)
    assert.deepEqual(client.getQueryData(['ai-defect-type-catalog', 2, 'u1', 'PROJECT_MANAGER']), [{ code: 'POTHOLE' }])

    // 401/403 error purges store
    const detach = qp.attachSelectiveStaticPersistence(client, () => verifiedSession, adapter)
    try {
      await client.fetchQuery({
        queryKey: ['project-catalog', 2, 'u1', 'PROJECT_MANAGER'],
        queryFn: async () => {
          throw { response: { status: 401 } }
        },
        retry: false,
      }).catch(() => {})
      await new Promise(r => setImmediate(r))
      assert.ok(clears >= 1)
      assert.equal(store.size, 0)
    } finally {
      detach()
    }
  } finally {
    client.clear()
  }
})

test('appPreloader & routePrefetch obey security/visibility/saveData guards and exclude heavy GIS chunks', async () => {
  const preloaderSrc = await readFile(new URL('../src/utils/appPreloader.ts', import.meta.url), 'utf8')
  const prefetchSrc = await readFile(new URL('../src/utils/routePrefetch.ts', import.meta.url), 'utf8')

  for (const heavy of ['AlignmentSegments', 'DroneMissionAIReview', 'ResearchWorkspace', 'maplibre-gl']) {
    const importRegex = new RegExp(`import\\(['"][^'"]*${heavy}`)
    assert.equal(importRegex.test(preloaderSrc), false, `appPreloader must not import ${heavy}`)
    assert.equal(importRegex.test(prefetchSrc), false, `routePrefetch must not import ${heavy}`)
  }

  // Idle Office loading must not fan out to every project or other workspaces.
  assert.doesNotMatch(preloaderSrc, /projectOverviewsQuery/)
  const idleImports = [...preloaderSrc.matchAll(/import\('([^']+)'\)/g)].map(match => match[1])
  assert.deepEqual(idleImports.sort(), ['../components/layout/CommandPaletteDialog', '../pages/(pm)/ProjectList'])

  // Transform appPreloader with mocked auth & routePrefetch deps to test guard behavior
  let authState = { isAuthenticated: false, status: 'anonymous', mustChangePassword: false, authEpoch: 1, user: null }
  const { code } = await transform(stripSingleImports(preloaderSrc), { loader: 'ts', format: 'esm' })
  const header = `
const useAuthStore = { getState: () => globalThis.__v5AuthState };
const RoleCode = { SUPERVISOR: 'SUPERVISOR', PROJECT_MANAGER: 'PROJECT_MANAGER' };
const projectCatalogQuery = () => ({ queryKey: ['project-catalog'] });
const projectOverviewsQuery = () => ({ queryKey: ['project-overviews'] });
const isDataSaverEnabled = () => Boolean(globalThis.__v5SaveData);
const isQueryFreshOrFetching = () => false;
`
  globalThis.__v5AuthState = authState
  globalThis.__v5SaveData = false
  const mod = await import('data:text/javascript;base64,' + Buffer.from(header + code).toString('base64'))

  const fakeClient = {
    prefetched: 0,
    prefetchQuery() {
      this.prefetched++
      return Promise.resolve()
    },
    getQueryData() {
      return []
    },
  }

  // 1. Anonymous returns immediate noop
  const cleanup1 = mod.scheduleAuthenticatedPreload(fakeClient)
  assert.equal(typeof cleanup1, 'function')
  cleanup1()

  // 2. mustChangePassword skips preload
  globalThis.__v5AuthState = { isAuthenticated: true, status: 'authenticated', mustChangePassword: true, authEpoch: 1, user: { id: 'u1', role: 'PROJECT_MANAGER' } }
  mod.scheduleAuthenticatedPreload(fakeClient)()

  // 3. saveData skips preload even when authenticated
  globalThis.__v5AuthState = { isAuthenticated: true, status: 'authenticated', mustChangePassword: false, authEpoch: 1, user: { id: 'u1', role: 'PROJECT_MANAGER' } }
  globalThis.__v5SaveData = true
  mod.scheduleAuthenticatedPreload(fakeClient)()
  assert.equal(fakeClient.prefetched, 0)
})

test('ProjectList uses shared catalog+overviews and has no roadguard_state_change or fetchProjectsUncached', async () => {
  const src = await readFile(new URL('../src/pages/(pm)/ProjectList.tsx', import.meta.url), 'utf8')
  assert.equal(src.includes('fetchProjectsUncached'), false)
  assert.equal(src.includes('roadguard_state_change'), false)
  assert.ok(src.includes('projectCatalogQuery'))
  assert.ok(src.includes('projectOverviewsQuery'))
  assert.ok(src.includes('projectClosureQuery'))
  assert.ok(src.includes('projectSubmissionQuery'))
})

test('shouldPurgeSessionCache preserves F5 initial bootstrap hydration and purges logout/switch/epoch changes', async () => {
  const src = await readFile(new URL('../src/api/queryPersistence.ts', import.meta.url), 'utf8')
  const { code } = await transform(stripSingleImports(src), { loader: 'ts', format: 'esm' })
  const persistence = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
  const checking = { status: 'checking', isAuthenticated: false, authEpoch: 0, user: null }
  const pm0 = { status: 'authenticated', isAuthenticated: true, mustChangePassword: false, authEpoch: 0, user: { id: 'pm-1', role: 'PROJECT_MANAGER' } }
  const pm1 = { ...pm0, authEpoch: 1 }
  const sup0 = { status: 'authenticated', isAuthenticated: true, mustChangePassword: false, authEpoch: 0, user: { id: 'sup-2', role: 'SUPERVISOR' } }
  const anon = { status: 'anonymous', isAuthenticated: false, authEpoch: 0, user: null }
  const forcedPm = { ...pm0, mustChangePassword: true }

  // Regression: F5 reload transitions checking(null) -> authenticated(pm-1) on same epoch; must NOT purge
  assert.equal(persistence.shouldPurgeSessionCache(pm0, checking), false)
  // Logout, epoch increment, or user/role switch MUST purge
  assert.equal(persistence.shouldPurgeSessionCache(anon, pm0), true)
  assert.equal(persistence.shouldPurgeSessionCache(pm1, pm0), true)
  assert.equal(persistence.shouldPurgeSessionCache(sup0, pm0), true)
  // Defense-in-depth: mustChangePassword session cannot read/write static persistence
  assert.equal(persistence.isSessionVerifiedForPersistence(forcedPm), false)
  assert.equal(persistence.isSessionVerifiedForPersistence(pm0), true)
})

test('single shared webQueryClient is mounted in main.tsx and maplibre.ts exports lazy runtime + CSS', async () => {
  const mainSrc = await readFile(new URL('../src/main.tsx', import.meta.url), 'utf8')
  const maplibreSrc = await readFile(new URL('../src/utils/maplibre.ts', import.meta.url), 'utf8')
  assert.ok(mainSrc.includes('webQueryClient'))
  assert.equal(mainSrc.includes('createWebQueryClient()'), false)
  assert.ok(maplibreSrc.includes("import 'maplibre-gl/dist/maplibre-gl.css'"))
  assert.ok(maplibreSrc.includes('export { Map, Marker, NavigationControl, Popup }'))
})
