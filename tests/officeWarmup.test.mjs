import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { QueryClient, QueryObserver } from '@tanstack/react-query'

const source = await readFile(new URL('../src/api/officeWarmup.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'cjs' })

function fixture(t, role = 'PM') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const module = { exports: {} }
  const callbacks = new Map()
  let id = 0
  const window = {
    setTimeout(callback) { callbacks.set(++id, callback); return id },
    clearTimeout(timer) { callbacks.delete(timer) },
  }
  const document = new EventTarget()
  document.querySelector = () => null
  document.querySelectorAll = () => []
  const auth = { isAuthenticated: true, user: { role } }
  new Function('module', 'useAuthStore', 'RoleCode', 'webQueryClient', 'window', 'document', code)(
    module, { getState: () => auth }, { PROJECT_MANAGER: 'PM', SUPERVISOR: 'SUPERVISOR' }, queryClient, window, document,
  )
  const scheduler = module.exports
  t.after(() => { scheduler.resetOfficeWarmup(); queryClient.clear() })
  const tick = async () => {
    const entry = callbacks.entries().next().value
    if (entry) { callbacks.delete(entry[0]); entry[1]() }
    await new Promise(resolve => setImmediate(resolve))
  }
  return { scheduler, queryClient, document, tick }
}

test('opening the account modal starts a profile read queued by page prefetch', async t => {
  const { scheduler, queryClient, document, tick } = fixture(t)
  const actor = { id: 'pm', role: 'PM' }
  const profile = { userId: actor.id, displayName: 'PM' }
  let dialogOpen = false
  let videoSeeking = false
  document.querySelector = () => dialogOpen ? {} : null
  document.querySelectorAll = () => [{ paused: true, seeking: videoSeeking }]
  let reads = 0
  const profileQuery = (epoch, id, role) => ({
    queryKey: ['user-profile', epoch, id, role],
    queryFn: ({ signal }) => scheduler.runOfficeRead(signal, async () => { reads++; return profile }),
  })
  const options = profileQuery(1, actor.id, actor.role)
  scheduler.registerOfficeMenu(['/pm/profile'], async () => ({
    warmOfficeMenu(signal) {
      videoSeeking = true
      return scheduler.warmOfficeQuery(options, signal)
    },
  }))
  scheduler.startOfficeWarmup()
  await tick()
  assert.equal(reads, 0)
  assert.equal(queryClient.getQueryState(options.queryKey).fetchStatus, 'fetching')

  const path = '../src/components/common/UserProfileModal.tsx'
  const { code } = await transform(await readFile(new URL(path, import.meta.url), 'utf8'), { loader: 'tsx', format: 'cjs' })
  const effects = []
  const dependencies = {
    react: { createElement() {}, useState: value => [value, () => {}], useEffect: effect => effects.push(effect) },
    '@tanstack/react-query': { useQueryClient: () => queryClient },
    './ProfilePasswordRecovery': { useProfilePasswordState: () => ({}) },
    '../../types/enums': { RoleCode: { SUPERVISOR: 'SUPERVISOR' } },
    '../../api/services/profileService': { profileQuery },
    '../../api/officeWarmup': scheduler,
    '../../store/authStore': { useAuthStore: () => ({ authEpoch: 1 }) },
  }
  const module = { exports: {} }
  new Function('module', 'require', code)(module, key => dependencies[key])
  videoSeeking = false
  dialogOpen = true
  module.exports.UserProfileModal({ isOpen: true, currentUser: actor, onClose() {} })
  // The first effect owns the profile read. The phone effect is independent.
  const close = effects[0]()
  t.after(close)
  await tick()
  assert.equal(reads, 1, 'the dialog must not suspend its own data read')
  assert.deepEqual(queryClient.getQueryData(options.queryKey), profile)
})

for (const [role, prefix] of [['PM', '/pm'], ['SUPERVISOR', '/sup']]) {
  test(role + ' navigation discards a scoped project hover before reads start', async t => {
    const { scheduler, tick } = fixture(t, role)
    const projectA = '10000000-0000-0000-0000-000000000001'
    const projectB = '10000000-0000-0000-0000-000000000002'
    const list = prefix + '/projects'
    const started = []
    const detail = { warmOfficeMenu(signal, projectId) {
      return Promise.all(['detail', 'members'].map(resource => scheduler.warmOfficeQuery({
        queryKey: [resource, projectId],
        queryFn: ({ signal }) => scheduler.runOfficeRead(signal, async () => { started.push([resource, projectId]); return projectId }),
      }, signal)))
    } }
    for (const importing of [false, true]) {
      let finishImport
      const module = new Promise(resolve => { finishImport = resolve })
      scheduler.registerOfficeProjectDetail(() => module)
      scheduler.officeRouteChanged(list)
      scheduler.prioritizeOfficeMenu(list + '/' + projectA)
      if (importing) await tick()
      scheduler.officeRouteChanged(list + '/' + projectB)
      finishImport(detail)
      await tick()
      assert.deepEqual(started, [], importing ? 'navigated before import resolved' : 'navigated before scheduler started')
    }
    let finishSelectedImport
    const selectedModule = new Promise(resolve => { finishSelectedImport = resolve })
    scheduler.registerOfficeProjectDetail(() => selectedModule)
    scheduler.officeRouteChanged(list)
    scheduler.prioritizeOfficeMenu(list + '/' + projectA)
    await tick()
    scheduler.officeRouteChanged(list + '/' + projectA)
    finishSelectedImport(detail)
    await tick()
    assert.deepEqual(started, [['detail', projectA], ['members', projectA]])
  })
}

test('a visible query joins in-flight prefetch and can start a queued read immediately', async t => {
  const { scheduler, queryClient, tick } = fixture(t)
  const started = []
  const releases = new Map()
  const options = ['a', 'b', 'c', 'd'].map(id => ({
    queryKey: [id],
    queryFn: ({ signal }) => scheduler.runOfficeRead(signal, () => {
      started.push(id)
      return new Promise(resolve => releases.set(id, () => resolve(id)))
    }),
  }))
  scheduler.registerOfficeMenu(['/pm/projects'], async () => ({
    warmOfficeMenu: signal => Promise.all(options.map(option => scheduler.warmOfficeQuery(option, signal))),
  }))
  scheduler.startOfficeWarmup()
  await tick()
  assert.deepEqual(started, ['a', 'b', 'c'])
  const unobserve = new QueryObserver(queryClient, options[3]).subscribe(() => {})
  t.after(unobserve)
  await tick()
  assert.deepEqual(started, ['a', 'b', 'c', 'd'])
  for (const release of releases.values()) release()
  await tick()
  assert.equal(queryClient.getQueryData(['d']), 'd')
})

test('PM dashboard prepares repair packages first after its foreground reads finish', async t => {
  const { scheduler, tick } = fixture(t)
  const started = []
  for (const path of ['/pm/projects', '/pm/surveys', '/pm/proposals']) {
    scheduler.registerOfficeMenu([path], async () => ({
      warmOfficeMenu: async () => { started.push(path) },
    }))
  }
  let releaseDashboard
  const foreground = scheduler.runOfficeRead(undefined, () => new Promise(resolve => { releaseDashboard = resolve }))
  scheduler.officeRouteChanged('/pm/dashboard')
  scheduler.startOfficeWarmup()
  await tick()
  assert.deepEqual(started, [])
  releaseDashboard()
  await foreground
  await tick()
  assert.deepEqual(started, ['/pm/proposals'])
})

test('video playback preserves a running GET and defers the next background GET', async t => {
  const { scheduler, queryClient, document, tick } = fixture(t)
  const video = { paused: true, seeking: false }
  document.querySelectorAll = () => [video]
  const started = []
  let firstSignal, complete
  scheduler.registerOfficeMenu(['/pm/surveys'], async () => ({
    warmOfficeMenu: async signal => {
      await scheduler.warmOfficeQuery({
        queryKey: ['running'],
        queryFn: ({ signal }) => scheduler.runOfficeRead(signal, () => {
          firstSignal = signal
          return new Promise(resolve => { complete = resolve })
        }),
      }, signal)
      await scheduler.warmOfficeQuery({
        queryKey: ['next'],
        queryFn: ({ signal }) => scheduler.runOfficeRead(signal, async () => {
          started.push('next')
          return 'second'
        }),
      }, signal)
    },
  }))
  scheduler.startOfficeWarmup()
  await tick()
  video.paused = false
  document.dispatchEvent(new Event('play'))
  assert.equal(firstSignal.aborted, false)
  complete('first')
  await tick()
  assert.equal(queryClient.getQueryData(['running']), 'first')
  assert.deepEqual(started, [])
  video.paused = true
  await tick()
  assert.deepEqual(started, ['next'])
})

test('changing route and writing preserve in-flight prefetch and defer new background reads', async t => {
  const { scheduler, queryClient, tick } = fixture(t)
  const started = []
  const releases = new Map()
  const options = ['a', 'b', 'c', 'd'].map(id => ({
    queryKey: [id],
    queryFn: ({ signal }) => scheduler.runOfficeRead(signal, () => {
      started.push(id)
      return new Promise(resolve => releases.set(id, () => resolve(id)))
    }),
  }))
  scheduler.registerOfficeMenu(['/pm/projects'], async () => ({
    warmOfficeMenu: signal => Promise.all(options.map(option => scheduler.warmOfficeQuery(option, signal))),
  }))
  scheduler.startOfficeWarmup()
  await tick()
  scheduler.officeRouteChanged('/pm/proposals')
  let finishWrite
  const write = scheduler.runOfficeWrite(() => new Promise(resolve => { finishWrite = resolve }))
  // A foreground GET can outlast the write and still hold the budget.
  let finishRead
  const foreground = scheduler.runOfficeRead(new AbortController().signal,
    () => new Promise(resolve => { finishRead = resolve }))
  releases.get('a')()
  await tick()
  assert.equal(queryClient.getQueryData(['a']), 'a')
  assert.deepEqual(started, ['a', 'b', 'c'])
  finishWrite()
  await write
  await tick()
  assert.deepEqual(started, ['a', 'b', 'c'])
  finishRead()
  await foreground
  await tick()
  assert.deepEqual(started, ['a', 'b', 'c', 'd'])
  for (const release of releases.values()) release()
})

test('a paused video seek defers prefetch and a fresh query does not dispatch a GET', async t => {
  const { scheduler, queryClient, document, tick } = fixture(t)
  const video = { paused: true, seeking: true }
  document.querySelectorAll = () => [video]
  const fetched = []
  const options = ['fresh', 'missing'].map(id => ({
    queryKey: [id],
    staleTime: 60_000,
    queryFn: ({ signal }) => scheduler.runOfficeRead(signal, async () => { fetched.push(id); return id }),
  }))
  queryClient.setQueryData(['fresh'], 'cached')
  scheduler.registerOfficeMenu(['/pm/projects'], async () => ({
    warmOfficeMenu: signal => Promise.all(options.map(option => scheduler.warmOfficeQuery(option, signal))),
  }))
  scheduler.startOfficeWarmup()
  await tick()
  assert.deepEqual(fetched, [])
  video.seeking = false
  await tick()
  assert.deepEqual(fetched, ['missing'])
  assert.equal(queryClient.getQueryData(['fresh']), 'cached')
})

test('a nested project catalog read yields to video and shares its result with the next screen', async t => {
  const { scheduler, queryClient, document, tick } = fixture(t)
  const source = await readFile(new URL('../src/api/services/projectCatalog.ts', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'ts', format: 'cjs' })
  const reads = []
  const video = { paused: true, seeking: false }
  document.querySelectorAll = () => [video]
  const state = { isAuthenticated: true, authEpoch: 1, user: { id: 'pm', role: 'PM' } }
  const deps = {
    '@tanstack/react-query': { queryOptions: options => options },
    '../client': { apiClient: { get: (path, { signal }) => scheduler.runOfficeRead(signal, async () => {
      reads.push(path)
      return { data: { items: [{ projectId: 'project' }] } }
    }) } },
    '../queryClient': { webQueryClient: queryClient },
    '../officeWarmup': scheduler,
    '../../store/authStore': { useAuthStore: { getState: () => state } },
  }
  const module = { exports: {} }
  new Function('module', 'require', code)(module, key => deps[key])
  const { readProjectCatalog } = module.exports
  scheduler.registerOfficeMenu(['/pm/surveys'], async () => ({
    warmOfficeMenu: signal => scheduler.warmOfficeQuery({
      queryKey: ['missions'],
      queryFn: ({ signal }) => {
        video.paused = false
        return readProjectCatalog(signal)
      },
    }, signal),
  }))
  scheduler.startOfficeWarmup()
  await tick()
  assert.deepEqual(reads, [])
  const foreground = readProjectCatalog()
  await tick()
  assert.deepEqual(reads, ['/projects'], 'the foreground catalog must load while unrelated prefetch is paused')
  await foreground
  assert.equal(queryClient.getQueryData(['missions']).items[0].projectId, 'project')
  await readProjectCatalog()
  assert.deepEqual(reads, ['/projects'])
  await readProjectCatalog(undefined, true)
  assert.deepEqual(reads, ['/projects', '/projects'])

  const validationSource = await readFile(new URL('../src/api/services/validationService.ts', import.meta.url), 'utf8')
  const validation = await transform(validationSource, { loader: 'ts', format: 'cjs' })
  const validationModule = { exports: {} }
  new Function('module', 'require', validation.code)(validationModule, key => key === './projectCatalog' ? { readProjectCatalog } : deps[key])
  const { validationService } = validationModule.exports
  const signal = new AbortController().signal
  assert.deepEqual((await validationService.getValidationOverview(signal)).projects.map(project => project.id), ['project'])
  assert.deepEqual(reads, ['/projects', '/projects'])
  await validationService.getValidationOverview(signal, true)
  assert.deepEqual(reads, ['/projects', '/projects', '/projects'])
})

test('seeking keeps an in-flight GET and defers the next background GET', async t => {
  const { scheduler, queryClient, document, tick } = fixture(t)
  const video = { paused: true, seeking: false }
  document.querySelectorAll = () => [video]
  const started = []
  let complete
  let firstSignal
  scheduler.registerOfficeMenu(['/pm/projects'], async () => ({
    warmOfficeMenu: async signal => {
      await scheduler.warmOfficeQuery({
        queryKey: ['first'],
        queryFn: ({ signal }) => scheduler.runOfficeRead(signal, () => {
          firstSignal = signal
          return new Promise(resolve => { complete = resolve })
        }),
      }, signal)
      await scheduler.warmOfficeQuery({
        queryKey: ['next'],
        queryFn: ({ signal }) => scheduler.runOfficeRead(signal, async () => { started.push('next'); return true }),
      }, signal)
    },
  }))
  scheduler.startOfficeWarmup()
  await tick()
  video.seeking = true
  document.dispatchEvent(new Event('seeking'))
  assert.equal(firstSignal.aborted, false)
  complete('data')
  await tick()
  assert.equal(queryClient.getQueryData(['first']), 'data')
  assert.deepEqual(started, [])
  video.seeking = false
  await tick()
  assert.deepEqual(started, ['next'])
})

test('an active reader can use a survey plan list queued by survey warm-up', async t => {
  const { scheduler, queryClient, document, tick } = fixture(t)
  const path = '../src/api/services/surveyPlanningService.ts'
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  const { code } = await transform(source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  const actor = { authEpoch: 1, isAuthenticated: true, user: { id: 'pm', role: 'PM' } }
  const reads = []
  const video = { paused: true, seeking: false }
  document.querySelectorAll = () => [video]
  const bindings = {
    ...scheduler,
    webQueryClient: queryClient,
    RoleCode: { PROJECT_MANAGER: 'PM', SUPERVISOR: 'SUPERVISOR' },
    useAuthStore: { getState: () => actor },
    apiClient: {
      get: (path, { signal }) => scheduler.runOfficeRead(signal, async () => {
        reads.push(path)
        return { data: { items: [{ id: 'plan', status: 'PLANNED', projectId: 'project', version: 'v1' }], nextCursor: null } }
      }),
    },
  }
  new Function('module', ...Object.keys(bindings), code)(module, ...Object.values(bindings))
  const { surveyPlanningService } = module.exports
  scheduler.registerOfficeMenu(['/pm/surveys'], async () => ({
    warmOfficeMenu: signal => scheduler.warmOfficeQuery({
      queryKey: ['survey-missions'],
      queryFn: ({ signal }) => {
        video.seeking = true
        return surveyPlanningService.readRecords('project', 'PLAN', signal)
      },
    }, signal),
  }))
  scheduler.startOfficeWarmup()
  await tick()
  assert.deepEqual(reads, [])
  const foreground = surveyPlanningService.readRecords('project', 'PLAN', new AbortController().signal)
  void foreground.catch(() => {})
  await tick()
  assert.deepEqual(reads, ['/projects/project/survey-plans'])
  assert.deepEqual((await foreground).map(plan => plan.id), ['plan'])
  assert.deepEqual(queryClient.getQueryData(['survey-missions']).map(plan => plan.id), ['plan'])
})

test('a completed read from the previous session cannot repopulate the cache', async t => {
  const { scheduler, queryClient, tick } = fixture(t)
  let release
  const options = { queryKey: ['session', 1], queryFn: () => new Promise(resolve => { release = resolve }) }
  scheduler.registerOfficeMenu(['/pm/personnel'], async () => ({
    warmOfficeMenu: signal => scheduler.warmOfficeQuery(options, signal),
  }))
  scheduler.startOfficeWarmup()
  await tick()
  scheduler.resetOfficeWarmup()
  queryClient.clear()
  release('old-session')
  await tick()
  assert.equal(queryClient.getQueryData(options.queryKey), undefined)
  assert.equal(performance.getEntriesByName('roadguard:warm-ready:/pm/personnel').length, 0)
})
