import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(pm)/alignment/useSegmentSetWorkflow.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'cjs' })

test('management rows come only from preview, draft, or a verified pinned geometry package', async () => {
  const geometry = {
    projectId: 'project', roadSectionId: 'road', routeVersionId: 'route',
    metadataStatus: 'COMPLETE', approvedBy: 'sup', approvedAt: '2026-12-13T00:00:00Z',
    lengthMeters: 100, widthProfile: [{ fromOffsetMeters: 0, toOffsetMeters: 100, widthMeters: 4 }],
  }
  const auth = { user: { id: 'pm', role: 'PM' }, authEpoch: 1 }
  const coordinates = [[106, 16], [106.001, 16]]
  const row = { id: 'segment', sequence: 1, fromOffsetMeters: 0, toOffsetMeters: 100,
    startStationMeters: 1200, endStationMeters: 1350, lengthMeters: 100, wgs84Geometry: { type: 'LineString', coordinates } }
  const dataset = { id: 'set', version: 'v', routeVersionId: 'route', geometryHash: 'hash', status: 'DRAFT', segments: [row] }
  let params = new URLSearchParams(), calls = [], wrongPin = false
  let stateIndex, effectIndex, refIndex
  const states = [], effects = [], refs = []
  const depsMatch = (a, b) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]))
  const bindings = {
    useState(initial) { const i = stateIndex++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value }] },
    useEffect(fn, deps) { const i = effectIndex++; if (effects[i] && depsMatch(effects[i].deps, deps)) return; effects[i]?.cleanup?.(); effects[i] = { deps, cleanup: fn() } },
    useRef(initial) { return refs[refIndex++] ??= { current: initial } },
    useMemo: fn => fn(),
    useSearchParams: () => [params, next => { params = typeof next === 'function' ? next(params) : next }],
    useAuthStore: Object.assign(select => select(auth), { getState: () => auth }),
    RoleCode: { PROJECT_MANAGER: 'PM' },
    displayStatus: value => value,
    resolveSegmentWidthInfo: () => ({ uniformWidthM: 4, isVariableWidth: false }),
    publishedSetForRoute: () => null,
    pendingSegment: () => null,
    verifySegments: () => {},
    segmentSetService: {
      list: async () => [dataset],
      read: async () => ({ data: dataset, etag: 'v' }),
      preview: async () => ({ totalLengthMeters: 100, segments: [{ ...row, id: null }] }),
    },
    alignmentService: {
      fetchGeometryPackage: async (...args) => {
        calls.push(args)
        return { schemaVersion: 'anh01.geometry.v1', projectId: 'project', route: geometry,
          segmentSet: { ...dataset, id: wrongPin ? 'foreign' : 'set', segments: [{ ...row, id: 'package-segment' }] } }
      },
    },
  }
  const module = { exports: {} }
  new Function('module', ...Object.keys(bindings), code)(module, ...Object.values(bindings))
  const render = () => {
    stateIndex = effectIndex = refIndex = 0
    return module.exports.useSegmentSetWorkflow('project', 'road', 'route', geometry, true, 0.1, () => {}, () => {})
  }
  const settle = async () => { render(); await new Promise(resolve => setImmediate(resolve)); return render() }
  let model = await settle()
  assert.equal(model.display, null, 'width intervals never become management segments')
  await model.loadPreview()
  model = render()
  assert.equal(model.display[0].id, 'preview-1')
  assert.equal(model.display[0].startKm, 1.2)
  assert.equal(model.display[0].endKm, 1.35)
  model.openSet('set')
  model = await settle()
  assert.equal(model.display[0].id, 'segment')
  assert.equal(calls.length, 0, 'a draft uses its own set geometry')
  dataset.status = 'SUPERSEDED'
  model.reload()
  model = await settle()
  assert.deepEqual(calls, [['project', { routeVersionId: 'route', segmentSetId: 'set' }]])
  assert.equal(model.display[0].id, 'package-segment')
  wrongPin = true
  model.reload()
  model = await settle()
  assert.equal(model.display, null)
  assert.match(model.error, /Gói hình học không khớp/)
})
