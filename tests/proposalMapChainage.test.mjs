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
const { metricMapCoordinates, chainageReference, projectChainage, confirmedProposalRange, proposalRangeAroundStation } = module.exports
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
test('missing origin and invalid, nonmonotone, partial or nonfinite calibration are rejected', () => {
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

test('NORMAL common distances yield an individual decimal range for each calibrated point', () => {
  const ref = chainageReference(geometry())
  const bounds = {min: 1000, max: 1200}
  const first = projectChainage(ref, [500025.0625, 1200003]).stationMeters
  const second = projectChainage(ref, [500040, 1200003]).stationMeters
  assert.deepEqual(proposalRangeAroundStation(first, 2.25, 3, bounds), {fromMeters:'1047.875', toMeters:'1053.125'})
  assert.deepEqual(proposalRangeAroundStation(second, 2.25, 3, bounds), {fromMeters:'1077.75', toMeters:'1083'})
})

test('NORMAL common scope rejects overlap with route boundaries instead of shortening the interval', () => {
  const bounds = {min: 1000, max: 1200}
  for (const values of [[1001,2,4],[1199,0,2],[1000,0.0001,1],[1050,0,0],[1050,-1,2],[NaN,1,1]]) {
    assert.throws(() => proposalRangeAroundStation(...values, bounds))
  }
})

test('null or absent calibration uses actual origin plus metric offset, including zero and nonzero origins', () => {
  for (const origin of [0, 1, 700, -20]) for (const calibration of [null, undefined]) {
    const g = {...geometry(), stationOriginMeters: origin, chainageCalibration: calibration}
    const ref = chainageReference(g)
    assert.equal(projectChainage(ref, [500025,1200003]).stationMeters, origin + 25)
    assert.equal(projectChainage(ref, [500100,1200000]).stationMeters, origin + 100)
  }
})
test('origin mode never invents missing, null, string or nonfinite origins', () => {
  for (const origin of [undefined, null, '1', NaN, Infinity]) {
    assert.throws(() => chainageReference({...geometry(), chainageCalibration:null, stationOriginMeters:origin}))
  }
})
test('present but invalid calibration cannot fall back to an otherwise valid origin', () => {
  for (const calibration of [{}, {controls:[]}, {...geometry().chainageCalibration,sourceReference:null}, {...geometry().chainageCalibration,controls:[{geometricOffsetMeters:0,stationMeters:1}]}]) {
    assert.throws(() => chainageReference({...geometry(), stationOriginMeters:1,chainageCalibration:calibration}))
  }
  assert.equal(projectChainage(chainageReference({...geometry(),stationOriginMeters:1}),[500025,1200000]).stationMeters,1050)
})
test('display geometry remains available when station conversion metadata is unavailable', () => {
  for (const patch of [{chainageCalibration:{}},{stationOriginMeters:null,chainageCalibration:null},{metadataStatus:'PARTIAL'},{lengthMeters:101},{sampleOnly:true}]) {
    const g={...geometry(),...patch}
    assert.deepEqual(metricMapCoordinates(g),g.metricCenterline.coordinates)
    assert.throws(()=>chainageReference(g))
  }
  assert.throws(()=>metricMapCoordinates({...geometry(),engineeringSrid:4326}))
})

const { validateChainagePick, chainageAtStation, selectedMetricLine, stationKmLabel } = module.exports

test('map click rejects reverse/equal endpoints immediately without imposing a minimum distance', () => {
  assert.equal(typeof validateChainagePick, 'function')
  const start = {stationMeters:500}, end = {stationMeters:700}
  assert.throws(() => validateChainagePick('end', {stationMeters:200}, start, end), /lớn hơn 500 m/)
  assert.throws(() => validateChainagePick('start', {stationMeters:800}, start, end), /nhỏ hơn 700 m/)
  assert.throws(() => validateChainagePick('end', start, start, end), /lớn hơn/)
  assert.doesNotThrow(() => validateChainagePick('end', {stationMeters:500.00000001}, start, end))
  assert.deepEqual(start, {stationMeters:500}); assert.deepEqual(end, {stationMeters:700})
})
test('station inverse uses calibration or actual origin and never extrapolates Crew observations', () => {
  assert.equal(typeof chainageAtStation, 'function')
  assert.deepEqual(chainageAtStation(chainageReference(geometry()),1050).metricPoint,[500025,1200000])
  const ref=chainageReference({...geometry(),chainageCalibration:null,stationOriginMeters:1})
  assert.equal(chainageAtStation(ref,26).geometricOffsetMeters,25)
  for(const value of [0,102,NaN]) assert.throws(()=>chainageAtStation(ref,value))
})
test('selected highlight follows intermediate metric vertices instead of a straight endpoint chord', () => {
  assert.equal(typeof selectedMetricLine, 'function')
  const g={...geometry(),chainageCalibration:null,stationOriginMeters:1,metricCenterline:{type:'LineString',coordinates:[[0,0],[50,0],[50,50]]}}
  const ref=chainageReference(g)
  assert.deepEqual(selectedMetricLine(ref,chainageAtStation(ref,26),chainageAtStation(ref,76)),[[25,0],[50,0],[50,25]])
})
test('station map labels format display only without rounding meters or altering selected precision', () => {
  assert.equal(typeof stationKmLabel, 'function')
  assert.equal(stationKmLabel(1),'Km 0+001')
  assert.equal(stationKmLabel(200),'Km 0+200')
  assert.equal(stationKmLabel(1271.999),'Km 1+271')
})

test('observed offsets convert on nonlinear calibration and actual origin at both endpoints', () => {
  const g=geometry(); g.chainageCalibration.controls[2].stationMeters=1140
  const ref=chainageReference(g)
  for(const [offset,station] of [[0,1000],[25,1050],[70,1110],[100,1140]]) {
    assert.equal(module.exports.chainageAtOffset(ref,offset).stationMeters,station)
    assert.equal(module.exports.chainageAtStation(ref,station).geometricOffsetMeters,offset)
  }
  g.chainageCalibration=null;g.stationOriginMeters=1
  assert.equal(module.exports.chainageAtOffset(chainageReference(g),100).stationMeters,101)
  assert.throws(()=>module.exports.chainageAtOffset(ref,101))
})

const { snapChainage } = module.exports
test('integer station snap moves the actual marker using nonzero origin', () => {
  assert.equal(typeof snapChainage, 'function')
  const ref=chainageReference({...geometry(),chainageCalibration:null,stationOriginMeters:1})
  for (const [station,expected] of [[13.8123,14],[13.2,13]]) {
    const selected=snapChainage(ref,[500000+station-1,1200000])
    assert.equal(selected.stationMeters,expected)
    assert.equal(selected.geometricOffsetMeters,expected-1)
    assert.deepEqual(selected.metricPoint,[500000+expected-1,1200000])
  }
})
test('snap inverts nonlinear calibration without rounding geometric offset', () => {
  const g=geometry(); g.chainageCalibration.controls[2].stationMeters=1160
  const ref=chainageReference(g), selected=snapChainage(ref,[500040.4,1200000])
  assert.equal(selected.stationMeters,1081)
  assert.equal(selected.geometricOffsetMeters,40.75)
  assert.deepEqual(selected.metricPoint,[500040.75,1200000])
  assert.deepEqual(selectedMetricLine(ref,chainageAtStation(ref,1080),selected),[[500040,1200000],[500040.75,1200000]])
})
test('snap respects fractional bounds and rejects a range without an integer station', () => {
  const ref=chainageReference({...geometry(),chainageCalibration:null,stationOriginMeters:0.2})
  assert.equal(snapChainage(ref,[500000,1200000]).stationMeters,1)
  assert.equal(snapChainage(ref,[500100,1200000]).stationMeters,100)
  assert.equal(snapChainage(ref,[500010,1200000],{min:12.2,max:15.8}).stationMeters,13)
  assert.throws(()=>snapChainage(ref,[500010,1200000],{min:12.2,max:12.8}),/nguyên mét/)
  const a=snapChainage(ref,[500013,1200000]),b=snapChainage(ref,[500013.2,1200000])
  assert.throws(()=>validateChainagePick('end',b,a,null))
})

test('segment containment is evaluated on snapped station after crossing a fractional boundary',()=>{
 const ref=chainageReference({...geometry(),chainageCalibration:null,stationOriginMeters:1})
 const segments=[{sequence:1,startStationMeters:1,endStationMeters:13.5},{sequence:2,startStationMeters:13.5,endStationMeters:101}]
 const click=projectChainage(ref,[500012.49,1200000]),snapped=snapChainage(ref,[500012.49,1200000])
 assert.equal(segments.find(s=>click.stationMeters>=s.startStationMeters&&click.stationMeters<=s.endStationMeters).sequence,1)
 assert.equal(snapped.stationMeters,13)
 const clickAfter=projectChainage(ref,[500012.51,1200000]),snapAfter=snapChainage(ref,[500012.51,1200000])
 assert.equal(segments.find(s=>clickAfter.stationMeters>=s.startStationMeters&&clickAfter.stationMeters<=s.endStationMeters).sequence,2)
 assert.equal(snapAfter.stationMeters,14)
 const crossing=snapChainage(ref,[500012.49,1200000],{min:13.6,max:101})
 assert.equal(segments.find(s=>crossing.stationMeters>=s.startStationMeters&&crossing.stationMeters<=s.endStationMeters).sequence,2)
})
