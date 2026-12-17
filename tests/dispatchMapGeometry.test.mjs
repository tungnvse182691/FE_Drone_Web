import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: ['src/features/dispatch/dispatchMapGeometry.ts'],
  bundle: true,
  format: 'esm',
  write: false,
  define: { 'import.meta.env': '{}' },
})
const { findDispatchMapMatch, dispatchMapLines } =
  await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const projectId = '11111111-1111-4111-8111-111111111111'
const roadSectionId = '33333333-1111-4111-8111-111111111111'
const routeVersionId = '22222222-1111-4111-8111-111111111111'
const otherId = '44444444-1111-4111-8111-111111111111'
const candidate = {
  projectId, roadSectionId, routeVersionId, routeId: routeVersionId,
  eligible: true, centerlineDistanceM: 4, insideEnds: true,
}
const properties = {
  projectId, roadSectionId, routeVersionId, isCurrent: false, projectName: 'Project A',
  projectStatus: 'ACTIVE', roadSectionCode: 'D01', versionNo: 1,
  effectiveFrom: '2026-10-01T00:00:00Z', geometryHash: 'test-version',
}
const centerline = [[106.7, 10.77], [106.701, 10.77]]
const companyLine = { type: 'LineString', coordinates: [[106.7, 10.77001], [106.701, 10.77001]] }
const selectedFeature = { id: routeVersionId, type: 'Feature', properties, geometry: companyLine }
const currentFeature = {
  ...selectedFeature, id: otherId,
  properties: { ...properties, routeVersionId: otherId, isCurrent: true },
  geometry: { ...companyLine, coordinates: [[106.7, 10.7701], [106.701, 10.7701]] },
}
const geometry = {
  projectId, roadSectionId, routeVersionId, versionNo: 1, isCurrent: false,
  effectiveFrom: '2026-10-01T00:00:00Z', engineeringSrid: 32648,
  lengthMeters: 109, stationOriginMeters: 1000,
  wgs84Centerline: { type: 'LineString', coordinates: centerline },
  widthProfile: [
    { fromOffsetMeters: 0, toOffsetMeters: 50, widthMeters: 3 },
    { fromOffsetMeters: 50, toOffsetMeters: 109, widthMeters: 4 },
  ],
}

test('a selected W07 candidate can read geometry only after a valid three-key CompanyMap join', () => {
  for (const key of ['projectId', 'roadSectionId', 'routeVersionId']) {
    assert.equal(findDispatchMapMatch([{ ...selectedFeature, properties: { ...properties, [key]: otherId } }], candidate), undefined)
  }
  assert.equal(findDispatchMapMatch([selectedFeature], undefined), undefined)
  assert.equal(findDispatchMapMatch([selectedFeature], { ...candidate, routeVersionId: undefined }), undefined)
  assert.equal(findDispatchMapMatch([selectedFeature], { ...candidate, routeId: otherId }), undefined)
  assert.equal(findDispatchMapMatch([selectedFeature], { ...candidate, eligible: false }), undefined)
  assert.equal(findDispatchMapMatch([currentFeature, selectedFeature], candidate), selectedFeature)
})

test('draws current routes and exactly two open selected-version edges at their actual widths', () => {
  const { features } = dispatchMapLines([currentFeature, selectedFeature], selectedFeature, geometry)
  assert.equal(features.length, 3)
  assert.equal(features[0].geometry.coordinates, currentFeature.geometry.coordinates)
  assert.equal(features[0].properties.kind, 'current')
  const [left, right] = features.slice(1)
  for (const edge of [left, right]) {
    assert.equal(edge.properties.kind, 'edge')
    assert.equal(edge.geometry.type, 'LineString')
    assert.notDeepEqual(edge.geometry.coordinates[0], edge.geometry.coordinates.at(-1))
  }
  const distanceAcrossAt = index => Math.abs(left.geometry.coordinates.at(index)[1] - right.geometry.coordinates.at(index)[1]) * 110574
  assert.ok(Math.abs(distanceAcrossAt(0) - 3) < 0.08)
  assert.ok(Math.abs(distanceAcrossAt(-1) - 4) < 0.08)
  assert.ok(left.geometry.coordinates.some(([longitude]) => Math.abs(longitude - 106.7004587) < 0.00001))
})

test('falls back to available centerlines for incomplete, absent or unmatched geometry', () => {
  for (const incomplete of [
    { ...geometry, metadataStatus: 'LEGACY_INCOMPLETE' },
    { ...geometry, widthProfile: null },
    { ...geometry, widthProfile: [geometry.widthProfile[0]] },
    { ...geometry, widthProfile: [geometry.widthProfile[0], { ...geometry.widthProfile[1], fromOffsetMeters: 51 }] },
  ]) {
    const result = dispatchMapLines([currentFeature, selectedFeature], selectedFeature, incomplete)
    assert.equal(result.features[1].properties.kind, 'selected')
    assert.deepEqual(result.features[1].geometry.coordinates, centerline)
  }
  for (const absent of [undefined, { ...geometry, wgs84Centerline: undefined }]) {
    const result = dispatchMapLines([currentFeature, selectedFeature], selectedFeature, absent)
    assert.equal(result.features[1].geometry.coordinates, companyLine.coordinates)
  }
  const withoutMatch = dispatchMapLines([currentFeature, selectedFeature], undefined, geometry)
  assert.deepEqual(withoutMatch.features.map(feature => feature.properties.kind), ['current'])
})
