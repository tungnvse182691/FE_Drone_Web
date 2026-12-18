import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { operationsRouteGeometry } from './src/pages/(pm)/alignment/operationsMapGeometry.ts'
      export { routeDensityQuery } from './src/pages/(pm)/alignment/operationsMapReads.ts'
      export { buildSegmentsSurfaceGeoJSON } from './src/pages/(pm)/alignment/data.ts'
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
    name: 'geo-workspace-session',
    setup(build) {
      build.onResolve({ filter: /\/authStore(\.ts)?$/ }, () => ({ path: 'auth-store', namespace: 'fixture' }))
      build.onLoad({ filter: /./, namespace: 'fixture' }, () => ({
        contents: 'let state; export const useAuthStore = { getState: () => state, setState: next => { state = next }, subscribe: () => () => {} }',
      }))
    },
  }],
})
const { operationsRouteGeometry, routeDensityQuery, buildSegmentsSurfaceGeoJSON, apiClient, useAuthStore } =
  await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const centerline = [[106.7, 10.77], [106.78, 10.77]]
const widths = [3, 4, 5].map((widthM, i) => ({ sectionId: 'route', fromM: i * 3000, toM: (i + 1) * 3000, widthM }))

test('width cards center the cross section within the selected W39 range and use full width', () => {
  for (const row of widths) {
    const { crossSection } = operationsRouteGeometry(centerline, widths, row)
    const expectedLng = 106.7 + 0.08 * ((row.fromM + row.toM) / 2) / 9000
    assert.ok(Math.abs(crossSection.center[0] - expectedLng) < 1e-10)
    assert.ok(Math.abs((crossSection.across[0][1] - crossSection.across[1][1]) * 110574 - row.widthM) < 1e-7)
  }
  assert.equal(operationsRouteGeometry(centerline, [], widths[0]).crossSection, undefined)
})

test('alignment retains the width hit area and draws two open edges without inventing a width', () => {
  const segment = { id: 'segment', startKm: 0, endKm: 9, roadWidthM: 4, serverCoordinates: centerline }
  const { features } = buildSegmentsSurfaceGeoJSON([segment], centerline, [], segment.id)
  assert.deepEqual(features.map(({ geometry }) => geometry.type), ['Polygon', 'LineString', 'LineString'])
  for (const { geometry: { coordinates }, properties } of features.slice(1)) {
    assert.notDeepEqual(coordinates[0], coordinates.at(-1))
    assert.equal(properties.isSelected, true)
    assert.equal(properties.roadWidthM, 4)
  }
  assert.equal(buildSegmentsSurfaceGeoJSON([{ ...segment, roadWidthM: 0 }], centerline, [], segment.id).features.length, 0)
})

test('W16 sends Vietnam calendar dates, keeps the server count and deduplicates only drawable points', async () => {
  const project = '70000000-0000-4000-8000-000000000001'
  const route = '70000000-0000-4000-8000-000000000002'
  const defect = '70000000-0000-4000-8000-000000000003'
  const session = [3, 'pm-1', 'PROJECT_MANAGER']
  const actor = { authEpoch: 3, isAuthenticated: true, user: { id: session[1], role: session[2] } }
  useAuthStore.setState(actor)
  const from = '2026-12-01'
  const to = '2026-12-14'
  const signal = new AbortController().signal
  const query = routeDensityQuery(session, project, route, from, to)
  assert.equal(query.enabled, true)
  assert.equal(routeDensityQuery(session, project, route, to, from).enabled, false)
  const position = { longitude: 106.7, latitude: 10.77 }
  let calls = 0
  apiClient.defaults.adapter = async config => {
    calls++
    assert.equal(config.url, `/projects/${project}/routes/${route}/density`)
    assert.deepEqual(config.params, { from, to })
    assert.equal(config.method, 'get')
    assert.equal(config.signal, signal)
    const data = { distinctCount: 2, points: [
      { defectId: defect, point: position }, { defectId: defect, point: position },
      { defectId: route, point: null },
    ] }
    return { config, data, status: 200, statusText: 'OK', headers: {} }
  }
  assert.deepEqual(await query.queryFn({ signal }), { count: 2, points: [[106.7, 10.77]] })
  useAuthStore.setState({ ...actor, authEpoch: 4 })
  await assert.rejects(() => query.queryFn({ signal }), /Phạm vi/)
  assert.equal(calls, 1)
})

test('alignment connects unequal 9 km sections with two open, tapered edges and preserves stations', () => {
  const stations = [0, 2600, 3400, 9000]
  const point = m => [m / (6378137 * Math.PI / 180), 0]
  const rows = [3, 4, 5].map((roadWidthM, i) => ({
    id: String(i), roadWidthM, startKm: stations[i] / 1000, endKm: stations[i + 1] / 1000,
    serverCoordinates: [point(stations[i]), point(stations[i + 1])]
  }))
  const before = structuredClone(rows)
  const { features } = buildSegmentsSurfaceGeoJSON(rows, [], [], 'ALL')
  assert.deepEqual(rows, before)
  const edges = features.filter(f => f.geometry.type === 'LineString')
  assert.equal(edges.length, 2)
  for (const { geometry: { coordinates } } of edges) {
    assert.equal(coordinates[0][0], 0)
    assert.ok(Math.abs(coordinates.at(-1)[0] - point(9000)[0]) < 1e-9)
    for (const [m, offset] of [[0, 1.5], [2600, 1.75], [3400, 2.25], [9000, 2.5]]) {
      const position = coordinates.find(([x]) => Math.abs(x - point(m)[0]) < 1e-9)
      assert.ok(position && Math.abs(Math.abs(position[1]) * 110574.276 - offset) < 1e-5)
    }
  }
  assert.equal(Math.sign(edges[0].geometry.coordinates[0][1]), -Math.sign(edges[1].geometry.coordinates[0][1]))
})

test('alignment retains the full width profile when a published segment crosses both transitions', () => {
  const centerline = [[0, 0], [9000 / (6378137 * Math.PI / 180), 0]]
  const row = {
    id: 'published', startKm: 0, endKm: 9, roadWidthM: Number.NaN, serverCoordinates: centerline,
    renderWidths: [
      { fromM: 0, toM: 2600, widthM: 3 }, { fromM: 2600, toM: 3400, widthM: 4 },
      { fromM: 3400, toM: 9000, widthM: 5 },
    ],
  }
  const { features } = buildSegmentsSurfaceGeoJSON([row], centerline, [], row.id)
  assert.equal(features.length, 2)
  for (const edge of features) {
    assert.equal(edge.geometry.type, 'LineString')
    assert.ok(edge.geometry.coordinates.length > 4)
    assert.ok(Math.abs(edge.geometry.coordinates.at(-1)[1]) > Math.abs(edge.geometry.coordinates[0][1]))
  }
  assert.ok(Number.isNaN(row.roadWidthM), 'a mixed-width segment cannot have a fabricated single width')
})
