import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { QueryClient } from '@tanstack/react-query'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/api/pm12/index.ts'
      export { apiClient } from './src/api/client.ts'
      export { useAuthStore } from './src/store/authStore.ts'
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'esm',
  write: false,
  define: { 'import.meta.env': '{}' },
  plugins: [{
    name: 'auth-store-fixture',
    setup(build) {
      build.onResolve({ filter: /\/authStore(\.ts)?$/ }, () => ({ path: 'auth-store', namespace: 'fixture' }))
      build.onLoad({ filter: /./, namespace: 'fixture' }, () => ({
        contents: `
          let state
          const listeners = new Set()
          export const useAuthStore = {
            getState: () => state,
            setState(next) {
              const previous = state
              state = { ...state, ...next }
              for (const listener of listeners) listener(state, previous)
            },
            subscribe(listener) {
              listeners.add(listener)
              return () => listeners.delete(listener)
            },
          }
        `,
      }))
    },
  }],
})
const { apiClient, useAuthStore, readPm12, selectPm12Session, pm12QueryOptions, pm12InfiniteQueryOptions } =
  await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const projectId = '10000000-0000-4000-8000-000000000001'
const otherId = '10000000-0000-4000-8000-000000000002'
const pm = { id: 'pm-1', role: 'PROJECT_MANAGER' }
const from = '2026-12-17T00:00:00+07:00'
const to = '2026-12-18T00:00:00+07:00'
const cursor = 'opaque+/=%2B'
const session = () => selectPm12Session(useAuthStore.getState())
const page = { items: [], nextCursor: null }
const summary = { asOf: from, totals: { projects: 0, routes: 0, openCrewTasks: 0, openDefects: 0, openPackages: 0 }, projects: [] }

function mockAdapter(handler) {
  apiClient.defaults.adapter = async config => ({
    data: await handler(config),
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  })
}
function deferred() {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}

beforeEach(() => {
  useAuthStore.setState({
    authEpoch: 1, isAuthenticated: true, mustChangePassword: false, status: 'authenticated',
    user: pm, recoverSession: async () => {},
  })
  mockAdapter(() => page)
})

test('uses the shared cookie-authenticated GET for all 29 PM12 paths', async () => {
  const p = `/projects/${projectId}`
  const cases = [
    ['ReadProjects', '/projects', {}],
    ['ListOperationsProjectMembers', p + '/operations/members', { projectId }],
    ['ListProjectMembers', p + '/members', { projectId }],
    ['ListEligibleProjectMembers', p + '/members/eligible', { projectId }],
    ['SearchOperationsTasks', p + '/operations/tasks', { projectId }],
    ['SearchOperationsDefects', p + '/operations/defects', { projectId }],
    ['SearchOperationsRoutes', p + '/operations/routes', { projectId }],
    ['searchProjectVerificationInbox', p + '/operations/verification-inbox', { projectId }],
    ['SearchOperationsPackages', p + '/operations/packages', { projectId }],
    ['ListOperationsNotifications', '/notifications/operations', { projectId }],
    ['ReadProjectsOfflinePackages', p + '/offline/packages', { projectId }],
    ['ReadProjectsRetentionEvaluations', p + '/retention/evaluations', { projectId }],
    ['ReadProjectsAiMockRuns', p + '/ai-mock-runs', { projectId }],
    ['ReadProjectsSurveyPlans', p + '/survey-plans', { projectId }],
    ['ReadProjectsSurveyTasks', p + '/survey-tasks', { projectId }],
    ['searchProjectDroneMissions', p + '/operations/drone-missions', { projectId }],
    ['ReadProjectsReportsItems', p + '/reports/items', { projectId, metric: 'surveyTasksByStatus' }],
    ['ReadProjectsReportsTimeline', p + '/reports/timeline', { projectId }],
    ['ReadUsers', '/users', { projectId }],
    ['SearchOperationsResults', p + '/operations/results', { projectId }],
    ['searchRoutingInbox', '/operations/routing-inbox', {}],
    ['searchProjectAiCandidates', p + '/operations/ai-candidates', { projectId }],
    ['W12', p + '/ai-candidates', { projectId }],
    ['W40', p + '/assignees', { projectId, routeId: otherId, role: 'CREW' }],
    ['GetPortfolioOperationsSummary', '/projects/operations/summary', {}],
    ['ListPortfolioOperationsSchedule', '/projects/operations/schedule', { from, to }],
    ['ListPortfolioOperationsPriorities', '/projects/operations/priorities', {}],
    ['ListProjectOperationsSchedule', p + '/operations/schedule', { projectId, from, to }],
    ['ListProjectOperationsPriorities', p + '/operations/priorities', { projectId }],
  ]
  for (const [operation, path, input] of cases) {
    let called = false
    const payload = operation === 'GetPortfolioOperationsSummary' ? summary : page
    mockAdapter(config => {
      called = true
      assert.equal(config.method, 'get', operation)
      assert.equal(config.url, path, operation)
      assert.equal(config.baseURL, '/api/v1')
      assert.equal(config.withCredentials, true)
      assert.equal(config.headers.has('Authorization'), false)
      assert.equal(config.headers.has('X-CSRF-TOKEN'), false)
      if (path.startsWith(p)) assert.equal(config.params.has('projectId'), false)
      return payload
    })
    assert.equal(await readPm12(operation, input), payload)
    assert.equal(called, true)
  }
})

test('encodes literal cursors and dates, repeats array keys, and preserves false and zero', async () => {
  const requests = []
  mockAdapter(config => { requests.push(apiClient.getUri(config)); return page })
  await readPm12('ListOperationsNotifications', { projectId, read: false, from, to, search: '  Đặng + %  ', cursor })
  await readPm12('ReadProjectsReportsItems', {
    projectId, metric: 'surveyTasksByStatus', routeVersionId: projectId, segmentSetId: otherId,
    segmentIds: [projectId, otherId], pageSize: 2, limit: 99,
  })
  await readPm12('ReadProjectsSurveyTasks', { projectId, routeVersionId: otherId, stationM: 0, search: '  ' })
  await readPm12('ListPortfolioOperationsSchedule', { projectIds: [projectId, otherId], from, to })
  const parsed = requests.map(url => new URL(url, 'http://localhost').searchParams)
  assert.deepEqual(Object.fromEntries(parsed[0]), { projectId, read: 'false', from, to, search: 'Đặng + %', cursor })
  assert.match(requests[0], /%2B07%3A00/)
  assert.match(requests[0], /opaque%2B%2F%3D%252B/)
  assert.deepEqual(parsed[1].getAll('segmentIds'), [projectId, otherId])
  assert.equal(parsed[1].get('pageSize'), '2')
  assert.equal(parsed[1].has('limit'), false)
  assert.equal(parsed[2].get('stationM'), '0')
  assert.equal(parsed[2].has('search'), false)
  assert.deepEqual(parsed[3].getAll('projectIds'), [projectId, otherId])
})

test('binds cache keys to actor, project, filter, sort, size and page', () => {
  const actor = session()
  const input = { projectId, search: '  x ', sort: 'newest', pageSize: 2 }
  const key = (value, owner = actor) => pm12QueryOptions(owner, 'ReadProjectsReportsTimeline', value).queryKey
  assert.deepEqual(key(input), key({ ...input, search: 'x' }))
  for (const changes of [{ projectId: otherId }, { search: 'y' }, { sort: 'oldest' }, { pageSize: 3 }, { cursor }]) {
    assert.notDeepEqual(key(input), key({ ...input, ...changes }))
  }
  assert.notDeepEqual(key(input), key(input, [2, pm.id, pm.role]))
  assert.notDeepEqual(key(input), key(input, [1, 'sup-1', 'SUPERVISOR']))
  assert.equal(pm12QueryOptions(null, 'ReadProjectsReportsTimeline', input).enabled, false)
})

test('uses the next cursor with the same filters and resets pagination for a new search', async () => {
  const seen = []
  mockAdapter(config => {
    seen.push(Object.fromEntries(config.params))
    return { items: [], nextCursor: config.params.has('cursor') ? null : cursor, availability: { availability: 'PARTIAL' } }
  })
  const client = new QueryClient()
  try {
    const options = input => pm12InfiniteQueryOptions(session(), 'ReadProjectsReportsItems', input)
    const first = await client.fetchInfiniteQuery({
      ...options({ projectId, metric: 'surveyTasksByStatus', pageSize: 2, search: 'one' }),
      pages: 3,
    })
    assert.equal(first.pages.length, 2)
    assert.equal(first.pages[1].availability.availability, 'PARTIAL')
    await client.fetchInfiniteQuery(options({ projectId, metric: 'surveyTasksByStatus', pageSize: 2, search: 'two', cursor }))
    assert.deepEqual(seen, [
      { metric: 'surveyTasksByStatus', pageSize: '2', search: 'one' },
      { metric: 'surveyTasksByStatus', pageSize: '2', search: 'one', cursor },
      { metric: 'surveyTasksByStatus', pageSize: '2', search: 'two' },
    ])
  } finally {
    client.clear()
  }
})

test('aborts old reads on filter cancellation and cannot publish a late response', async () => {
  const old = deferred()
  const started = deferred()
  const controller = new AbortController()
  mockAdapter(config => {
    if (config.params.get('search') === 'old') {
      started.resolve(config.signal)
      return old.promise
    }
    return { ...page, asOf: 'new' }
  })
  const request = readPm12('ReadProjects', { search: 'old' }, controller.signal)
  const signal = await started.promise
  controller.abort()
  assert.equal(signal.aborted, true)
  assert.equal((await readPm12('ReadProjects', { search: 'new' })).asOf, 'new')
  old.resolve({ ...page, asOf: 'old' })
  await assert.rejects(request, { code: 'ERR_CANCELED' })
})

test('aborts an in-flight read and refuses stale query options after a same-epoch role change', async () => {
  const old = deferred()
  const started = deferred()
  const query = pm12QueryOptions(session(), 'ReadUsers', {})
  mockAdapter(config => { started.resolve(config.signal); return old.promise })
  const request = query.queryFn({ signal: new AbortController().signal })
  const signal = await started.promise
  useAuthStore.setState({ user: { ...pm, role: 'SUPERVISOR' } })
  assert.equal(signal.aborted, true)
  old.resolve(page)
  await assert.rejects(request, { code: 'ERR_CANCELED' })
  mockAdapter(() => assert.fail('old owner must not dispatch under the new role'))
  await assert.rejects(query.queryFn({ signal: new AbortController().signal }), { code: 'ERR_CANCELED' })
})

test('lets the shared client recover an authenticated read once and rejects expired-session data', async () => {
  let requests = 0
  let recoveries = 0
  const reject401 = config => {
    throw Object.assign(new Error('Unauthenticated'), { config, response: { status: 401 } })
  }
  useAuthStore.setState({ recoverSession: async () => { recoveries++ } })
  mockAdapter(config => {
    if (++requests === 1) reject401(config)
    return page
  })
  assert.equal(await readPm12('ReadProjects', {}), page)
  assert.equal(recoveries, 1)
  assert.equal(requests, 2)

  useAuthStore.setState({
    recoverSession: async () => {
      useAuthStore.setState({ authEpoch: 2, isAuthenticated: false, user: null, status: 'anonymous' })
    },
  })
  mockAdapter(config => { requests++; reject401(config) })
  await assert.rejects(readPm12('ReadProjects', {}), { code: 'ERR_CANCELED' })
  assert.equal(requests, 3)
  await assert.rejects(readPm12('ReadProjects', {}), { code: 'ERR_CANCELED' })
  assert.equal(requests, 3)
})

test('keeps HTTP problems intact and rejects malformed page envelopes', async () => {
  for (const status of [403, 409, 412, 428, 429]) {
    let count = 0
    const response = { status, data: { code: 'server_code', correlationId: 'qa-test' } }
    mockAdapter(config => { count++; throw Object.assign(new Error('API Problem'), { config, response }) })
    await assert.rejects(readPm12('ReadProjects', {}), error => error.response === response)
    assert.equal(count, 1)
  }
  for (const malformed of ['<html>', {}, { items: {} }, { items: [], nextCursor: 1 }]) {
    mockAdapter(() => malformed)
    await assert.rejects(readPm12('ReadProjects', {}), /ReadProjects/)
  }
  mockAdapter(() => ({ items: [], nextCursor: null }))
  await assert.rejects(readPm12('GetPortfolioOperationsSummary', {}), /GetPortfolioOperationsSummary/)
})


test('blocks reads during a password change and never broadens an empty portfolio filter', async () => {
  mockAdapter(() => assert.fail('ineligible requests must never reach the adapter'))
  await assert.rejects(readPm12('GetPortfolioOperationsSummary', { projectIds: [] }), /projectIds/)
  await assert.rejects(readPm12('SearchOperationsTasks', { projectId: '..' }), /projectId/)
  assert.equal(pm12QueryOptions(session(), 'SearchOperationsTasks', { projectId: '' }).enabled, false)

  const saved = pm12QueryOptions(session(), 'ReadProjects', {})
  useAuthStore.setState({ mustChangePassword: true })
  assert.equal(session(), null)
  await assert.rejects(readPm12('ReadProjects', {}), { code: 'ERR_CANCELED' })
  await assert.rejects(saved.queryFn({ signal: new AbortController().signal }), { code: 'ERR_CANCELED' })
})

test('PM13 summary retains the assignment window and selected project scopes', async () => {
  let url
  mockAdapter(config => { url = apiClient.getUri(config); return summary })
  await readPm12('GetPortfolioOperationsSummary', { projectIds: [projectId, otherId], from, to })
  const params = new URL(url, 'http://localhost').searchParams
  assert.deepEqual(params.getAll('projectIds'), [projectId, otherId])
  assert.equal(params.get('from'), from)
  assert.equal(params.get('to'), to)
})
