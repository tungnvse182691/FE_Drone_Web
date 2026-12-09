import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
const file = new URL('../src/utils/proposalMapChainage.ts', import.meta.url)
const module = { exports: {} }
try {
  const src = await readFile(file, 'utf8')
  const { code } = await transform(src.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'cjs' })
  new Function('module', code)(module)
} catch (e) { if (e.code !== 'ENOENT') throw e }
const { chainageReference, projectChainage, confirmedProposalRange } = module.exports
const geometry = () => ({ engineeringSrid: 32648, isCurrent: true, metadataStatus: 'COMPLETE', lengthMeters: 100,
  metricCenterline: { type: 'LineString', coordinates: [[500000, 1200000], [500100, 1200000]] },
  chainageCalibration: { sourceReference: 'Approved survey', controls: [
    { geometricOffsetMeters: 0, stationMeters: 1000 },
    { geometricOffsetMeters: 40, stationMeters: 1080 },
    { geometricOffsetMeters: 100, stationMeters: 1200 },
  ] } })
test('metric projection uses sourced calibrated station, not geometric offset or Crew observation', () => {
  assert.equal(typeof chainageReference, 'function', 'calibrated map selection must be implemented')
  const value = projectChainage(chainageReference(geometry()), [500025, 1200003])
  assert.equal(value.geometricOffsetMeters, 25)
  assert.equal(value.stationMeters, 1050)
  assert.deepEqual(value.metricPoint, [500025, 1200000])
})
test('piecewise calibration respects each interval and both route endpoints', () => {
  const g = geometry(); g.chainageCalibration.controls[2].stationMeters = 1140
  const ref = chainageReference(g)
  assert.equal(projectChainage(ref, [500070,1200000]).stationMeters, 1110)
  assert.equal(projectChainage(ref, [500000,1200000]).stationMeters, 1000)
  assert.equal(projectChainage(ref, [500100,1200000]).stationMeters, 1140)
})
test('missing, nonmonotone, partial or nonfinite calibration never synthesizes station origin', () => {
  for (const mutate of [g=>{delete g.chainageCalibration},g=>{g.chainageCalibration.sourceReference=''},g=>{g.chainageCalibration.controls[1].stationMeters=999},g=>{g.chainageCalibration.controls[0].geometricOffsetMeters=1},g=>{g.chainageCalibration.controls[2].geometricOffsetMeters=90},g=>{g.chainageCalibration.controls[1].stationMeters=NaN}]) {
    const g=geometry(); mutate(g); assert.throws(()=>chainageReference(g))
  }
})
test('unsupported CRS, historical/sample geometry and canonical-length mismatch disable conversion', () => {
  for (const patch of [{engineeringSrid:4326},{isCurrent:false},{sampleOnly:true},{metadataStatus:'PARTIAL'},{lengthMeters:101}]) assert.throws(()=>chainageReference({...geometry(),...patch}))
})
test('ambiguous crossing cannot silently pick the first route station', () => {
  const g=geometry(); g.metricCenterline.coordinates=[[500000,1200000],[500100,1200100],[500000,1200100],[500100,1200000]]
  g.lengthMeters=100+200*Math.SQRT2; g.chainageCalibration.controls=[{geometricOffsetMeters:0,stationMeters:0},{geometricOffsetMeters:g.lengthMeters,stationMeters:g.lengthMeters}]
  assert.throws(()=>projectChainage(chainageReference(g),[500050,1200050]), /nhiều vị trí/)
})
test('confirmation preserves selected stations and rejects reversed, empty or out-of-bounds ranges', () => {
  const start={stationMeters:1050},end={stationMeters:1110}, bounds={min:1000,max:1200}
  assert.deepEqual(confirmedProposalRange(start,end,bounds),{fromMeters:'1050',toMeters:'1110'})
  for (const pair of [[end,start],[start,start],[null,end],[start,{stationMeters:1201}]]) assert.throws(()=>confirmedProposalRange(...pair,bounds))
})
