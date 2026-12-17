import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pages/(pm)/alignment/operationsMapGeometry.ts'
      export * from './src/pages/(pm)/alignment/operationsMapReads.ts'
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
    name: 'operations-map-session',
    setup(build) {
      build.onResolve({ filter: /\/authStore(\.ts)?$/ }, () => ({ path: 'auth-store', namespace: 'fixture' }))
      build.onLoad({ filter: /./, namespace: 'fixture' }, () => ({
        contents: `
          let state
          export const useAuthStore = { getState: () => state, setState: next => { state = next } }
        `,
      }))
    },
  }],
})
const { isMapPosition, operationsRouteGeometry, routeMapQuery, apiClient, useAuthStore } =
  await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const projectId = '70000000-0000-4000-8000-000000000001'
const routeId = '70000000-0000-4000-8000-000000000002'
const session = [3, 'pm-1', 'PROJECT_MANAGER']
const centerline = [[106.7, 10.77], [106.78, 10.77]]
const widths = [
  { sectionId: 'road-a', fromM: 0, toM: 2600, widthM: 3 },
  { sectionId: 'road-a', fromM: 2600, toM: 3400, widthM: 4 },
  { sectionId: 'road-b', fromM: 3400, toM: 9000, widthM: 5 },
]

test('keeps two open edges, eases width changes and highlights the same range on both edges', () => {
  const { data, canDrawEdges, selectedLine } =
    operationsRouteGeometry(centerline, widths, { fromM: 3000, toM: 6000 })
  assert.equal(canDrawEdges, true)
  assert.equal(data.features.length, 6)
  assert.deepEqual(data.features[0].geometry.coordinates, centerline)

  const [, left, right, selectedLeft, selectedRight] = data.features.map(feature => feature.geometry.coordinates)
  assert.equal(left.length, right.length)
  for (const polyline of [left, right]) assert.notDeepEqual(polyline[0], polyline.at(-1))
  const halfWidth = point => Math.abs(point[1] - centerline[0][1]) * 110574
  const approx = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7)
  for (const polyline of [left, right]) {
    approx(halfWidth(polyline[0]), 1.5)
    approx(halfWidth(polyline.at(-1)), 2.5)
    assert.ok(polyline.some(point => halfWidth(point) > 1.6 && halfWidth(point) < 1.9))
  }
  approx(halfWidth(selectedLeft[0]), 2)
  approx(halfWidth(selectedRight[0]), 2)
  approx(halfWidth(selectedRight.at(-1)), 2.5)
  for (const polyline of [selectedLeft, selectedRight]) {
    assert.equal(polyline[0][0], selectedLine[0][0])
    assert.equal(polyline.at(-1)[0], selectedLine.at(-1)[0])
  }
  assert.ok(left[0][1] > right[0][1])
  const reverse = operationsRouteGeometry([...centerline].reverse(), widths)
  assert.ok(reverse.data.features[1].geometry.coordinates[0][1] < centerline[0][1])
})

test('draws only the centerline when widths are missing, overlapping, invalid or discontinuous', () => {
  for (const profile of [
    [], [{ ...widths[0], widthM: 0 }], [widths[1]], [widths[0], { ...widths[1], fromM: 2500 }],
    [widths[0], widths[2]],
  ]) {
    const result = operationsRouteGeometry(centerline, profile)
    assert.equal(result.canDrawEdges, false)
    assert.equal(result.data.features.length, 1)
  }
})

test('checks map positions without moving defects with missing GPS to a default location', () => {
  assert.equal(isMapPosition([106.7, 10.77]), true)
  for (const point of [null, undefined, [10.77, 106.7], ['106.7', 10.77], [106.7, NaN]]) {
    assert.equal(isMapPosition(point), false)
  }
})

test('W39 uses the route ID and checks project, actor and geometry version boundaries', async () => {
  const actor = { authEpoch: 3, isAuthenticated: true, user: { id: session[1], role: session[2] } }
  useAuthStore.setState(actor)
  const signal = new AbortController().signal
  const read = routeMapQuery(session, projectId, routeId, 'g1')
  let data = { routeId, geometryVersion: 'g1', centerline, sections: widths, sourceCurrent: false }
  let calls = 0
  apiClient.defaults.adapter = async config => {
    calls++
    assert.equal(config.url, `/projects/${projectId}/routes/${routeId}`)
    assert.equal(config.method, 'get')
    assert.equal(config.signal, signal)
    return { config, data, status: 200, statusText: 'OK', headers: {} }
  }
  assert.deepEqual(read.queryKey, ['operations-route-map', ...session, projectId, routeId, 'g1'])
  assert.deepEqual(await read.queryFn({ signal }), data)
  data = { ...data, routeId: projectId }
  await assert.rejects(() => read.queryFn({ signal }), /WGS84/)
  data = { ...data, routeId, geometryVersion: 'g2' }
  await assert.rejects(() => read.queryFn({ signal }), /Phiên bản/)
  useAuthStore.setState({ ...actor, authEpoch: 4 })
  await assert.rejects(() => read.queryFn({ signal }), /Phạm vi/)
  assert.equal(calls, 3)
})
