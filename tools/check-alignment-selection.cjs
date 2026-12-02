const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),ts=require('typescript')
let reducedMotion=false
const window={innerHeight:768,matchMedia:query=>{assert.equal(query,'(prefers-reduced-motion: reduce)');return {matches:reducedMotion}}}
const plain=x=>JSON.parse(JSON.stringify(x));function load(file,mocks){const m={exports:{}},code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext(code,{module:m,exports:m.exports,require:n=>{if(n in mocks)return mocks[n];throw Error('missing '+n)},console,window});return m.exports}
class Bounds{constructor(){this.points=[]}extend(p){this.points.push(p);return this}}
const sel=load('src/pages/(pm)/alignment/alignmentSelection.ts',{'maplibre-gl':{LngLatBounds:Bounds},'./alignmentImportHelpers':{previewCenterlineCoordinates:(coords,srid)=>{assert.equal(srid,32648);return coords.map(([x,y])=>[x/100000,y/100000])}}})
let selected=null,calls=[],syncs=0;const react={useState:v=>[v,n=>{selected=n}],useRef:v=>({current:v})}
const hook=load('src/pages/(pm)/alignment/useAlignmentSegmentsState.ts',{'./alignmentSelection':sel,react,'./data':{SEGMENT_COLORS:[]},'./alignmentGeometryHelpers':{},'./alignmentSplitHelpers':{}}).useAlignmentSegmentsState
const view=hook({initialSegments:[],currentCoords:[[108,16],[109,17]],currentKmPoints:[],importedLengthKm:1,stationOriginKm:NaN,roadWidthM:NaN,showToast:()=>{},syncMap:()=>syncs++,mapRef:{current:{fitBounds:(b,o)=>calls.push({points:b.points,options:o})}},popupRef:{current:null},handleFitBounds:()=>{throw Error('stale camera')}})
assert.equal(calls.length,0)
for(const [i,coords]of [[[105,10],[105.1,10.1]],[[106,11],[106.1,11.1]],[[107,12],[107.1,12.1]]].entries()){view.handleSelectSegment({id:'id-'+i,serverCoordinates:coords,startKm:NaN,endKm:NaN});assert.equal(selected,'id-'+i);assert.deepEqual(plain(calls.at(-1).points),coords)}
const route={engineeringSrid:32648,wgs84Centerline:{coordinates:[[105,10],[106,11],[107,12]]}};view.handleSelectAllRoute(sel.confirmedRouteCoordinates(route));assert.equal(selected,'ALL');assert.deepEqual(plain(calls.at(-1).points),route.wgs84Centerline.coordinates);const count=calls.length;view.handleSelectSegment({id:'missing',startKm:0,endKm:1});assert.equal(calls.length,count);assert.equal(syncs,0);assert.equal(sel.fitServerCoordinates({fitBounds:()=>{throw Error('invalid')}},[[NaN,1],[2,3]]),false)
assert.deepEqual(plain(sel.confirmedRouteCoordinates({engineeringSrid:32648,metricCenterline:{coordinates:[[500000,1000000],[500010,1000010]]}})),[[5,10],[5.0001,10.0001]]);assert.deepEqual(plain(sel.confirmedRouteCoordinates({engineeringSrid:9999,metricCenterline:{coordinates:[[1,2],[3,4]]}})),[])
const scrolls=[]
const belowViewport={getBoundingClientRect:()=>({top:900,bottom:1400}),scrollIntoView:options=>scrolls.push(plain(options))}
const offscreenMap={getContainer:()=>belowViewport,fitBounds:(bounds,options)=>calls.push({points:bounds.points,options})}
for(const [reduce,behavior,duration] of [[false,'smooth',1000],[true,'instant',0]]){
 reducedMotion=reduce
 assert.ok(sel.fitServerCoordinates(offscreenMap,route.wgs84Centerline.coordinates,true))
 assert.deepEqual(scrolls.at(-1),{block:'nearest',behavior})
 assert.equal(calls.at(-1).options.duration,duration)
 assert.equal(calls.at(-1).options.animate,!reduce)
}
const state=fs.readFileSync('src/pages/(pm)/alignment/useAlignmentState.ts','utf8');assert.match(state,/get current\(\) \{ return mapState.mapRef.current/);assert.match(state,/selectedSegmentId: rightTab === 'SLABS' && pavementWorkflow/)
const labels=load('src/pages/(pm)/alignment/alignmentLabels.ts',{});assert.equal(labels.segmentSetLabel({status:'PUBLISHED',version:'server-etag'}),'Bộ phân đoạn · Đã công bố');assert.ok(!fs.readFileSync('src/pages/(pm)/alignment/useSegmentSetWorkflow.ts','utf8').includes('${s.sequence} · ${s.id}'))
console.log('PASS actual card handlers: select and fit exact server start/middle/end/full route; no stale interpolation, global maplibregl, fallback, sync or render camera')
console.log('PASS CRS adapter, unknown metadata, real mapRef binding and SLABS-only selection coercion; server sequence and set labels')
