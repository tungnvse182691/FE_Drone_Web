import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(pm)/alignment/useGeometryReadModel.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'cjs' })

test('changing the selected geometry draft does not reload project CRS; retry and project changes do', async () => {
  const module = { exports: {} }
  const calls = []
  const effects = [], states = []
  let effectIndex, stateIndex, params = new URLSearchParams(), epoch = 1
  const hooks = {
    useState(initial) {
      const i = stateIndex++
      if (!(i in states)) states[i] = initial
      return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value }]
    },
    useRef: value => ({ current: value }),
    useEffect(effect, deps) {
      const i = effectIndex++, old = effects[i]
      if (old && deps.every((value, j) => Object.is(value, old.deps[j]))) return
      old?.cleanup?.()
      effects[i] = { deps, cleanup: effect() }
    },
  }
  const alignmentService = {
    fetchCrsProfiles: async project => { calls.push(['crs', project]); return [] },
    getGeometryDraft: async (project, draft) => { calls.push(['draft', draft]); return { data: { projectId: project } } },
    readDraftReadiness: async () => ({}),
  }
  const bindings = {
    ...hooks, alignmentService,
    useSearchParams: () => [params, value => { params = value }],
    useAuthStore: select => select({ authEpoch: epoch }),
    RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER' },
    readProjectCatalog: async () => ({ items: [] }),
    geometrySubmissionService: { read: async () => null },
  }
  new Function('module', ...Object.keys(bindings), code)(module, ...Object.values(bindings))
  const render = async project => {
    effectIndex = stateIndex = 0
    const result = module.exports.useGeometryReadModel(project)
    await new Promise(resolve => setImmediate(resolve))
    return result
  }
  await render('a')
  const draft = '00000000-0000-0000-0000-000000000001'
  params.set('draftId', draft)
  const model = await render('a')
  assert.deepEqual(calls, [['crs', 'a'], ['draft', draft]])
  model.retry()
  await render('a')
  await render('b')
  epoch++
  await render('b')
  assert.deepEqual(calls.filter(([kind]) => kind === 'crs'), [['crs', 'a'], ['crs', 'a'], ['crs', 'b'], ['crs', 'b']])
})
