import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'

const source = await readFile(new URL('../src/pages/(pm)/repair-proposals/ProposalChainageMap.tsx', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })

function render(official, positions, selectedDefectOnly = true) {
  const module = { exports: {} }
  const page = {
    location: official, items: [{ sourceKind: 'REPORT', evidence: positions.map(longitude => ({ gps: { latitude: 10, longitude, source: 'REPORT' } })) }],
    measurementEvidence: [{ gps: { latitude: 10, longitude: 108, source: 'PHOTO' } }],
  }
  let crewEnabled
  const deps = {
    React, RouteMap: 'route-map', Button: 'button', useAuthStore: () => 1,
    useState: value => [value], useEffect() {}, useMemo: fn => fn(),
    useQuery({ queryKey, enabled }) {
      if (queryKey[0] === 'proposal-chainage-crew') {
        crewEnabled = enabled
        return { data: [{ point: [107, 10], crew: true }], isPending: true }
      }
      return { data: { road: {}, segments: [], geometry: { wgs84Centerline: { type: 'LineString', coordinates: [[105,10],[106,10]] } } } }
    },
    useInfiniteQuery: () => ({ data: { pages: [page] }, isSuccess: true }),
    defectGpsPoint: () => null, defectSourceGps: gps => gps, sourceGpsText: gps => [gps.latitude, gps.longitude].join(','),
    chainageReference: () => ({ stationOriginMeters: 0 }), confirmedProposalRange: () => undefined,
  }
  new Function('module', ...Object.keys(deps), code)(module, ...Object.values(deps))
  const tree = module.exports.default({ selectedDefectOnly })
  function find(node) {
    if (!React.isValidElement(node)) return
    if (node.type === 'route-map') return node.props
    return React.Children.toArray(node.props.children).map(find).find(Boolean)
  }
  return { ...find(tree), crewEnabled }
}

test('create package uses only the selected GPS despite cached Crew data and photos', () => {
  const result = render('10, 105', [106, 107])
  assert.equal(result.crewEnabled, false)
  assert.equal(result.sourcesReady, true)
  assert.deepEqual(result.markers.map(m => m.point), [[105, 10]])
  assert.equal(result.markers[0].defect, true)
})
test('no official GPS: distinguish one source from conflicting sources and measurement photos', () => {
  assert.equal(render(null, [105, 105]).markers[0].referenceOnly, true)
  assert.deepEqual(render(null, [105, 106]).markers, [])
  assert.deepEqual(render(null, []).markers, [])
})
test('other picker modes retain Crew and photo references', () => {
  assert.equal(render('10, 105', [106], false).markers.length, 4)
})
