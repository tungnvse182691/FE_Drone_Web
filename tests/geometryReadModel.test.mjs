import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(pm)/alignment/useGeometryReadModel.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'cjs' })

test('changing the selected geometry draft does not reload project CRS; retry and project changes do', async () => {
  const module = { exports: {} }
  const calls = []
  const effects = [], states = [], refs = []
  let effectIndex, stateIndex, refIndex, params = new URLSearchParams(), epoch = 1
  const hooks = {
    useState(initial) {
      const i = stateIndex++
      if (!(i in states)) states[i] = initial
      return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value }]
    },
    useRef(value) {
      const i = refIndex++
      return refs[i] ??= { current: value }
    },
    useEffect(effect, deps) {
      const i = effectIndex++, old = effects[i]
      if (old && deps.every((value, j) => Object.is(value, old.deps[j]))) return
      old?.cleanup?.()
      effects[i] = { deps, cleanup: effect() }
    },
  }
  const alignmentService = {
    fetchCrsProfiles: async (project, signal) => { calls.push(['crs', project]); crsSignals.push(signal); return [] },
    getGeometryDraft: async (project, draft) => { calls.push(['draft', draft]); return { data: { projectId: project } } },
    readDraftReadiness: async () => ({}),
    readConfirmedGeometry(projectId, roadSectionId, routeVersionId, signal) {
      const result = Promise.withResolvers()
      geometryReads.push({ projectId, roadSectionId, routeVersionId, signal, result })
      return result.promise
    },
    readProjectContext: async (projectId, signal) => {
      contextReads.push({ projectId, signal })
      return { projectId, roadSections: [{ roadSectionId: 'road', currentVersionId: 'v1' }] }
    },
  }
  const crsSignals = [], contextReads = [], geometryReads = []
  const bindings = {
    ...hooks, alignmentService,
    useSearchParams: () => [params, value => { params = value }],
    useAuthStore: select => select({ authEpoch: epoch }),
    RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER' },
    readProjectCatalog: async () => ({ items: [{ projectId: 'a' }, { projectId: 'b' }] }),
    geometrySubmissionService: { read: async () => null },
  }
  new Function('module', ...Object.keys(bindings), code)(module, ...Object.values(bindings))
  const render = async project => {
    effectIndex = stateIndex = refIndex = 0
    const result = module.exports.useGeometryReadModel(project)
    await new Promise(resolve => setImmediate(resolve))
    return result
  }
  await render('a')
  const draft = '00000000-0000-0000-0000-000000000001'
  params.set('draftId', draft)
  const model = await render('a')
  assert.deepEqual(calls, [['crs', 'a'], ['draft', draft]])
  assert.equal(contextReads[0].signal?.aborted, false)
  assert.equal(crsSignals[0]?.aborted, false)
  model.retry()
  await render('a')
  assert.equal(contextReads[0].signal.aborted, true)
  assert.equal(crsSignals[0].aborted, true)
  const contextBeforeSwitch = contextReads.at(-1)
  await render('b')
  assert.equal(contextBeforeSwitch.signal.aborted, true)
  assert.equal(contextReads.at(-1).projectId, 'b')
  assert.equal(crsSignals[1].aborted, true)
  epoch++
  await render('b')
  assert.equal(crsSignals[2].aborted, true)
  assert.deepEqual(calls.filter(([kind]) => kind === 'crs'), [['crs', 'a'], ['crs', 'a'], ['crs', 'b'], ['crs', 'b']])

  params = new URLSearchParams()
  await render('b')
  const unselected = await render('b')
  assert.equal(unselected.currentRoutes.length, 1)
  assert.equal(params.has('roadSectionId'), false, 'even a single published route needs explicit selection')
  assert.equal(geometryReads.length, 0)
  unselected.openGeometry('road', 'v1')
  assert.equal(params.get('routeVersionId'), 'v1')
  await render('b')
  assert.equal(geometryReads.length, 1)
  params = new URLSearchParams({ roadSectionId: 'road', routeVersionId: 'v2' })
  await render('b')
  const [obsolete, current] = geometryReads
  assert.equal(obsolete.signal?.aborted, true)
  assert.equal(current.signal?.aborted, false)
  obsolete.result.reject(new Error('aborted'))
  const geometry = { projectId: 'b', roadSectionId: 'road', routeVersionId: 'v2' }
  current.result.resolve(geometry)
  await new Promise(resolve => setImmediate(resolve))
  const updated = await render('b')
  assert.equal(updated.geometry, geometry)
  assert.equal(updated.geometryError, '')
  effects.forEach(effect => effect.cleanup?.())
  assert.equal(current.signal.aborted, true)
})

test('Supervisor returns only the matching submitted draft, with a reason and ETag', async () => {
  const source = await readFile(new URL('../src/pages/(pm)/alignment/useGeometrySubmission.ts', import.meta.url), 'utf8')
  const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  const states = [], refs = [], submitted = []
  let stateIndex, refIndex, mounted = false, reads = 0
  const auth = { user: { id: 'reviewer', role: 'SUP' }, authEpoch: 1 }
  const bindings = {
    useState(value) {
      const i = stateIndex++
      if (!(i in states)) states[i] = value
      return [states[i], next => { states[i] = next }]
    },
    useRef(value) { return refs[refIndex++] ??= { current: value } },
    useEffect(fn) { if (!mounted) fn() },
    useQueryClient: () => ({}), refreshProjectFacts: () => {},
    useAuthStore: Object.assign(select => select(auth), { getState: () => auth }),
    RoleCode: { PROJECT_MANAGER: 'PM', SUPERVISOR: 'SUP' },
    pendingSubmission: () => null,
    runSubmission: async (...args) => { submitted.push(args) }
  }
  new Function('module', ...Object.keys(bindings), code)(module, ...Object.values(bindings))
  const model = {
    draftId: 'd', submissionReady: true, submission: { draftId: 'd', status: 'SUBMITTED', version: 7 },
    draft: { data: { projectId: 'p', id: 'd', status: 'SUBMITTED' }, etag: '"6"' },
    retry: () => { reads++ }
  }
  function render() {
    stateIndex = refIndex = 0
    const workflow = module.exports.useGeometrySubmission('p', model, true, () => {})
    mounted = true
    return workflow
  }
  assert.equal(render().canReject, false)
  model.draft.etag = '"7"'
  auth.user.role = 'PM'
  assert.equal(render().canReject, false)
  auth.user.role = 'SUP'
  render().openReject()
  assert.equal(render().rejectOpen, true)
  render().setRejectReason('  ')
  await render().reject()
  assert.equal(submitted.length, 0)
  assert.ok(render().rejectError)
  render().setRejectReason('  Sai lý trình  ')
  await render().reject()
  assert.deepEqual(submitted, [['p', { draftId: 'd', etag: '"7"', kind: 'reject', reason: 'Sai lý trình' }]])
  assert.equal(reads, 1)
  assert.equal(render().rejectOpen, false)
})
