import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
const source=await readFile('src/api/services/fieldTaskMapService.ts','utf8')
const code=(await transform(source.replace(/^import .+$/gm,''),{loader:'ts',format:'cjs'})).code
function setup(patch={},failSet=false) {
 const calls=[]; const route={projectId:'p',roadSectionId:'road',routeVersionId:'old',isCurrent:false,engineeringSrid:32648,wgs84Centerline:{type:'LineString',coordinates:[[106,10],[106.01,10.01]]}}
 const pkg={projectId:'p',route,...patch}
 const module={exports:{}}
 new Function('module','alignmentService','segmentSetService','validMapPoint','utmNorthToWgs84',code)(module,{
 fetchGeometryPackage:async(...args)=>{calls.push(args);return pkg},readProjectContext:async()=>({roadSections:[{roadSectionId:'road',currentVersionId:'new',name:'Tuyến lịch sử'}]})
 },{read:async(pins,id)=>{calls.push([pins,id]);if(failSet) throw new Error("unavailable");return {data:{segments:[]}}}},p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90,(x,y)=>[x,y])
 return {...module.exports,calls}
}
test('historical map explicitly requests task route and exact pinned segment set without current resolver',async()=>{
 const s=setup();const signal=new AbortController().signal
 const result=await s.readTaskMapGeometry({projectId:'p',routeVersionId:'old',segmentSetId:'old-set'},signal)
 assert.equal(result.name,'Tuyến lịch sử')
 assert.deepEqual(s.calls[0],['p',{routeVersionId:'old',segmentSetId:'old-set'},signal])
 assert.equal(s.calls[1][0].routeVersionId,'old');assert.equal(s.calls[1][1],'old-set')
})
test('foreign route/project never renders and unpinned set never substituted',async()=>{
 const s=setup({route:{projectId:'p',routeVersionId:'new'}})
 await assert.rejects(s.readTaskMapGeometry({projectId:'p',routeVersionId:'old'},new AbortController().signal))
 const t=setup();await t.readTaskMapGeometry({projectId:'p',routeVersionId:'old'},new AbortController().signal)
 assert.equal(t.calls.length,1)
})

test('missing historical segment data preserves the available route and reports the missing part',async()=>{
 const s=setup({},true)
 const result=await s.readTaskMapGeometry({projectId:'p',routeVersionId:'old',segmentSetId:'old-set'},new AbortController().signal)
 assert.equal(result.coords.length,2)
 assert.deepEqual(result.segments,[])
 assert.ok(result.warnings.some(w=>w.includes('phân đoạn')))
})
test('PM proposal offsets interpolate metric geometry only with trustworthy canonical metadata',()=>{
 const {proposedOffsetPoint}=setup()
 const geometry={metadataStatus:'COMPLETE',engineeringSrid:32648,lengthMeters:100,metricCenterline:{type:'LineString',coordinates:[[500000,1100000],[500100,1100000]]}}
 // Injected transform is identity; invalid geographic outputs are rejected rather than guessed.
 const small={...geometry,metricCenterline:{type:'LineString',coordinates:[[100,10],[100,110]]}}
 assert.deepEqual(proposedOffsetPoint(small,25),[100,35])
 for(const patch of [{sampleOnly:true},{metadataStatus:'PARTIAL'},{engineeringSrid:4326},{lengthMeters:120}]) assert.equal(proposedOffsetPoint({...small,...patch},25),null)
 for(const offset of [-1,101,NaN]) assert.equal(proposedOffsetPoint(small,offset),null)
})
