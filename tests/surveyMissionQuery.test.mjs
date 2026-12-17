import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { QueryClient } from '@tanstack/react-query'
import { QueryObserver } from '@tanstack/query-core'

const source = await readFile(new URL('../src/pages/(pm)/surveys/surveyMissionQuery.ts', import.meta.url), 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw error
  return ''
})
const inputs = { authEpoch: 3, userId: 'pm1', role: 'PROJECT_MANAGER' }
const fixture = {
  queryOptions: options => options,
  projects: [{ projectId: 'project' }],
  reads: [],
  useAuthStore: { getState: () => ({
    authEpoch: inputs.authEpoch, isAuthenticated: true,
    user: { id: inputs.userId, role: inputs.role },
  }) },
  surveyPlanningService: {
    async projects(signal) {
      fixture.reads.push(['projects', signal])
      return fixture.projects
    },
    async missions(projects, signal) {
      fixture.reads.push(['missions', signal])
      assert.equal(projects, fixture.projects)
      return [{ id: 'task' }]
    },
  },
}
globalThis.surveyMissionQueryFixture = fixture
const imports = 'const { queryOptions, surveyPlanningService, useAuthStore } = globalThis.surveyMissionQueryFixture\nconst readSurveyMissions = async (projects, filters, signal) => ({ missions: await surveyPlanningService.missions(projects, signal) })\n'
const { code } = await transform(imports + source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
const { surveyMissionQuery, surveyBaselineKey, surveyWarrantyKey, mergeSurveyMatches } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

test('StrictMode-style detach and immediate reattach only read one survey catalogue and one mission batch', async () => {
  assert.equal(typeof surveyMissionQuery, 'function')
  const client = new QueryClient()
  const options = surveyMissionQuery(inputs)
  const observer = new QueryObserver(client, options)
  const first = observer.subscribe(() => {})
  first()
  const result = new Promise((resolve, reject) => {
    const stop = observer.subscribe(state => {
      if (state.isError || state.isSuccess) {
        stop()
        if (state.isError) reject(state.error)
        else resolve(state.data)
      }
    })
  })
  try {
    assert.deepEqual((await result).missions, [{ id: 'task' }])
    assert.deepEqual(fixture.reads.map(([resource]) => resource), ['projects', 'missions'])
    assert.equal(fixture.reads[0][1], fixture.reads[1][1])
    assert.ok(fixture.reads[0][1] instanceof AbortSignal)
    assert.deepEqual((await client.fetchQuery(options)).missions, [{ id: 'task' }])
    assert.equal(fixture.reads.length, 2)

    await client.invalidateQueries({ queryKey: options.queryKey })
    await client.fetchQuery(options)
    assert.equal(fixture.reads.length, 4)
  } finally {
    client.clear()
  }
})

test('survey cache keys isolate different accounts, roles and auth epochs', () => {
  assert.equal(typeof surveyMissionQuery, 'function')
  const options = surveyMissionQuery(inputs)
  for (const changes of [{ authEpoch: 4 }, { userId: 'pm2' }, { role: 'SUPERVISOR' }]) {
    assert.notDeepEqual(surveyMissionQuery({ ...inputs, ...changes }).queryKey, options.queryKey)
  }
})

test('survey cache keys isolate project, text, route version and station from the readback list', () => {
  const filtered = { ...inputs, projectId: 'project', filters: { search: 'open', routeVersionId: 'r1', stationM: 0 } }
  const key = surveyMissionQuery(filtered).queryKey
  assert.deepEqual(key.slice(0, 4), surveyMissionQuery(inputs).queryKey)
  assert.notDeepEqual(surveyMissionQuery({ ...filtered, projectId: 'other' }).queryKey, key)
  assert.notDeepEqual(surveyMissionQuery({ ...inputs, projectId: 'project' }).queryKey, surveyMissionQuery(inputs).queryKey)
  for (const change of [{ search: 'closed' }, { routeVersionId: 'r2' }, { stationM: 12.5 }, { stationM: undefined }]) {
    assert.notDeepEqual(surveyMissionQuery({ ...filtered, filters: { ...filtered.filters, ...change } }).queryKey, key)
  }
})

test('survey matches outside the earlier list remain selectable without replacing existing lineage', () => {
  const task = { id: 'same', project_id: 'p1', serverRecordKind: 'TASK', parent_task_id: 'parent',
    serverStatus: 'OPEN', title: 'Nhiệm vụ khảo sát bổ sung', pilot_name: 'An' }
  const plan = { id: 'same', project_id: 'p1', serverRecordKind: 'PLAN' }
  const newTask = { id: 'same', project_id: 'p2', serverRecordKind: 'TASK' }
  const match = { ...task, parent_task_id: null, title: 'Nhiệm vụ khảo sát', serverStatus: 'CANCELLED' }
  assert.deepEqual(mergeSurveyMatches([task], [match, plan, newTask]), [
    { ...task, serverStatus: 'CANCELLED' }, plan, newTask,
  ])
})

test('leaving the survey screen aborts the active read and skips the mission batch', async () => {
  const client = new QueryClient()
  const originalProjects = fixture.surveyPlanningService.projects
  let signal
  let finishProjects
  const projectsStarted = new Promise(resolve => {
    fixture.surveyPlanningService.projects = readSignal => {
      signal = readSignal
      return new Promise(finish => {
        finishProjects = finish
        resolve()
      })
    }
  })
  const activeReads = fixture.reads.length
  const stop = new QueryObserver(client, surveyMissionQuery(inputs)).subscribe(() => {})
  try {
    await projectsStarted
    stop()
    assert.equal(signal.aborted, true)
    finishProjects(fixture.projects)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(fixture.reads.length, activeReads)
  } finally {
    stop()
    fixture.surveyPlanningService.projects = originalProjects
    client.clear()
  }
})

test('locking a baseline makes the derived count stale for every dataset in the affected project', async () => {
  const panel = await readFile(new URL('../src/pages/(pm)/surveys/SurveyDatasetPanel.tsx', import.meta.url), 'utf8')
  const action = panel.match(/^  const lock = [\s\S]*?^  \}\)/m)?.[0]
  const { code } = await transform(action, { loader: 'ts' })
  const createLock = new Function('bindings', `const {
    run, dataset, assessment, surveyDatasetService, record, baselineReason, pickedItems,
    setBaselineId, notify, setAssessment, useAuthStore, authEpoch, queryClient, surveyBaselineKey
  } = bindings; ${code}; return lock`)
  const client = new QueryClient()
  const epoch = inputs.authEpoch
  const affected = [
    [...surveyBaselineKey(epoch, 'project'), 'task', 'dataset-before'],
    [...surveyBaselineKey(epoch, 'project'), 'task', 'dataset-after'],
  ]
  const unaffected = [
    [...surveyBaselineKey(epoch, 'other'), 'task', 'dataset'],
    [...surveyBaselineKey(epoch + 1, 'project'), 'task', 'dataset'],
  ]
  try {
    for (const queryKey of [...affected, ...unaffected]) client.setQueryData(queryKey, { current: 0, total: 1 })
    const lock = createLock({
      run: (_name, fn) => fn(), dataset: {}, assessment: { id: 'assessment' },
      surveyDatasetService: { lockBaseline: async () => ({ id: 'selection' }) },
      record: { projectId: 'project' }, setBaselineId() {}, notify() {}, setAssessment() {},
      useAuthStore: fixture.useAuthStore, authEpoch: epoch, queryClient: client, surveyBaselineKey,
    })
    await lock()
    assert.ok(affected.every(key => client.getQueryState(key).isInvalidated))
    assert.ok(unaffected.every(key => !client.getQueryState(key).isInvalidated))
  } finally { client.clear() }
})

test('warranty readback refreshes the matching survey form cache without reviving an old session', async () => {
  const projectSource = await readFile(new URL('../src/api/services/projectQueries.ts', import.meta.url), 'utf8')
  const closureSource = await readFile(new URL('../src/pages/(pm)/projects/projectClosureQuery.ts', import.meta.url), 'utf8')
  const [projectModule, closureModule] = await Promise.all([projectSource, closureSource].map(async source => {
    const { code } = await transform('const queryOptions = options => options\n' + source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
    return import(`data:text/javascript,${encodeURIComponent(code)}`)
  }))
  const { projectListKey, refreshProjectFacts } = projectModule
  const { projectClosureQuery } = closureModule
  const panel = await readFile(new URL('../src/pages/(pm)/project-overview/ProjectWarrantyCard.tsx', import.meta.url), 'utf8')
  const action = panel.match(/^  const submit = [\s\S]*?^  \}/m)?.[0]
  const { code } = await transform(action, { loader: 'ts' })
  const createSubmit = new Function('bindings', `const {
    supervisor, busy, ready, journalError, held, selectedHandover, scope, projectId, projectWarrantyService,
    queryClient, surveyWarrantyKey, refreshProjectFacts, projectClosureQuery, useAuthStore, auth, latest, setBusy, setError, setNotice,
    setOpen, setForm, empty, setReviewedSource, setReload, exportError
  } = bindings; ${code}; return submit`)
  const client = new QueryClient()
  const epoch = inputs.authEpoch
  const key = surveyWarrantyKey(epoch, 'project')
  const other = surveyWarrantyKey(epoch, 'other')
  const auth = fixture.useAuthStore.getState()
  const closureKey = projectClosureQuery(epoch, 'project').queryKey
  const otherClosure = projectClosureQuery(epoch, 'other').queryKey
  const listKey = projectListKey(epoch, auth.user.id, auth.user.role)
  const sources = { warranties: [{ warrantyId: 'new-valid-warranty' }] }
  let current = auth
  try {
    client.setQueryData(other, { warranties: [] })
    for (const queryKey of [closureKey, otherClosure, listKey]) client.setQueryData(queryKey, {})
    const submit = createSubmit({
      supervisor: true, ready: true, held: {}, scope: 'original', projectId: 'project',
      latest: { current: 'original' }, projectWarrantyService: { submit: async () => ({ sources }) },
      queryClient: client, surveyWarrantyKey, refreshProjectFacts, projectClosureQuery,
      useAuthStore: { getState: () => current }, auth,
      setBusy() {}, setError() {}, setNotice() {}, setOpen() {}, setForm() {}, setReviewedSource() {}, setReload() {},
      exportError(error) { throw error },
    })
    const event = { preventDefault() {} }
    await submit(event)
    assert.deepEqual(client.getQueryData(key), sources)
    assert.deepEqual(client.getQueryData(other), { warranties: [] })
    assert.equal(client.getQueryState(closureKey).isInvalidated, true)
    assert.equal(client.getQueryState(listKey).isInvalidated, true)
    assert.equal(client.getQueryState(otherClosure).isInvalidated, false)
    client.clear()
    client.setQueryData(closureKey, {})
    current = { ...auth, authEpoch: epoch + 1 }
    await submit(event)
    assert.equal(client.getQueryData(key), undefined)
    assert.equal(client.getQueryState(closureKey).isInvalidated, false)
  } finally { client.clear() }
})
