const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),ts=require('typescript')
let reducedMotion=false
const window={innerHeight:768,matchMedia:query=>{assert.equal(query,'(prefers-reduced-motion: reduce)');return {matches:reducedMotion}}}
const plain=x=>JSON.parse(JSON.stringify(x));function load(file,mocks){const m={exports:{}},code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext(code,{module:m,exports:m.exports,require:n=>{if(n in mocks)return mocks[n];throw Error('missing '+n)},console,window,document:{createElement:()=>({})}});return m.exports}
class Bounds {
 constructor(){this.points=[]}
 extend(p){this.points.push(p);return this}
 isEmpty(){return this.points.length===0}
 getEast(){return Math.max(...this.points.map(p=>p[0]))}
 getWest(){return Math.min(...this.points.map(p=>p[0]))}
 getNorth(){return Math.max(...this.points.map(p=>p[1]))}
 getSouth(){return Math.min(...this.points.map(p=>p[1]))}
}
const sel=load('src/pages/(pm)/alignment/alignmentSelection.ts',{'maplibre-gl':{LngLatBounds:Bounds},'./alignmentImportHelpers':{previewCenterlineCoordinates:(coords,srid)=>{assert.equal(srid,32648);return coords.map(([x,y])=>[x/100000,y/100000])}}})
let selected=null,calls=[],syncs=0;const react={useState:v=>[v,n=>{selected=n}],useRef:v=>({current:v})}
let camera={center:[105.05,10.05],zoom:15.5,bearing:-18}
const map={
 fitBounds:(bounds,options)=>calls.push({method:'fitBounds',points:plain(bounds.points),options:plain(options)}),
 cameraForBounds:(bounds,options)=>{
  calls.push({method:'cameraForBounds',points:plain(bounds.points),options:plain(options)})
  return camera
 },
 getBearing:()=>-18,
 getContainer:()=>({getBoundingClientRect:()=>({top:10,bottom:500}),scrollIntoView:()=>{throw Error('map already visible')}}),
 flyTo:options=>calls.push({method:'flyTo',options:plain(options)}),
 jumpTo:options=>calls.push({method:'jumpTo',options:plain(options)})
}
const hook=load('src/pages/(pm)/alignment/useAlignmentSegmentsState.ts',{'./alignmentSelection':sel,react,'./data':{SEGMENT_COLORS:[]},'./alignmentGeometryHelpers':{},'./alignmentSplitHelpers':{}}).useAlignmentSegmentsState
const view=hook({initialSegments:[],currentCoords:[[108,16],[109,17]],currentKmPoints:[],importedLengthKm:1,stationOriginKm:NaN,roadWidthM:NaN,showToast:()=>{},syncMap:()=>syncs++,mapRef:{current:map},popupRef:{current:null},handleFitBounds:()=>{throw Error('stale camera')}})
assert.equal(calls.length,0)
for(const [i,coords] of [[[105,10],[105.1,10.1]],[[107,12],[107.1,12.1]],[[106,11],[106.1,11.1]]].entries()){
 const before=calls.length
 view.handleSelectSegment({id:'id-'+i,serverCoordinates:coords,startKm:NaN,endKm:NaN})
 assert.equal(selected,'id-'+i)
 assert.deepEqual(calls.slice(before),[
  {method:'cameraForBounds',points:coords,options:{padding:60,maxZoom:19,bearing:-18}},
  {method:'flyTo',options:{...camera,duration:2200,curve:2.2}}
 ])
}
const route={engineeringSrid:32648,wgs84Centerline:{coordinates:[[105,10],[106,11],[107,12]]}}
const beforeRoute=calls.length
view.handleSelectAllRoute(sel.confirmedRouteCoordinates(route))
assert.equal(selected,'ALL')
assert.deepEqual(calls.slice(beforeRoute),[
 {method:'cameraForBounds',points:route.wgs84Centerline.coordinates,options:{padding:60,maxZoom:19,bearing:-18}},
 {method:'flyTo',options:{...camera,duration:2200,curve:2.2}}
])
const count=calls.length
view.handleSelectSegment({id:'missing',startKm:0,endKm:1})
assert.equal(calls.length,count)
assert.equal(syncs,0)
assert.equal(sel.fitServerCoordinates(map,[[NaN,1],[2,3]]),false)
assert.deepEqual(plain(sel.confirmedRouteCoordinates({engineeringSrid:32648,metricCenterline:{coordinates:[[500000,1000000],[500010,1000010]]}})),[[5,10],[5.0001,10.0001]]);assert.deepEqual(plain(sel.confirmedRouteCoordinates({engineeringSrid:9999,metricCenterline:{coordinates:[[1,2],[3,4]]}})),[])
const scrolls=[]
const belowViewport={getBoundingClientRect:()=>({top:900,bottom:1400}),scrollIntoView:options=>scrolls.push(plain(options))}
const offscreenMap={...map,getContainer:()=>belowViewport}
for(const [reduce,behavior] of [[false,'smooth'],[true,'instant']]){
 reducedMotion=reduce
 assert.ok(sel.fitServerCoordinates(offscreenMap,route.wgs84Centerline.coordinates,true))
 assert.deepEqual(scrolls.at(-1),{block:'nearest',behavior})
 assert.deepEqual(calls.at(-1),reduce
  ? {method:'jumpTo',options:camera}
  : {method:'flyTo',options:{...camera,duration:2200,curve:2.2}})
}
camera=undefined
const before=calls.length
assert.equal(sel.fitServerCoordinates(offscreenMap,route.wgs84Centerline.coordinates,true),false)
assert.deepEqual(calls.slice(before).map(call=>call.method),['cameraForBounds'])

class Marker {
 setLngLat(){return this}
 addTo(){return this}
 remove(){}
}
class Popup extends Marker { setHTML(){return this} }
const {setupAlignmentMapInteractions}=load('src/pages/(pm)/alignment/alignmentMapInteractions.ts',{
 'maplibre-gl':{LngLatBounds:Bounds,Marker,Popup},
 './alignmentSelection':sel,
 './alignmentSlabPopup':{slabPopupValues:()=>({code:'Tấm 1'})}
})
const listeners=new Map(), picks=[]
setupAlignmentMapInteractions({
 ...map,
 on(event,layer,handler){if(event==='click')listeners.set(layer.join?.(',') ?? layer,handler)},
 getZoom:()=>18,
}, {current:null}, id=>picks.push(id))
const routeClick=[...listeners.entries()].find(([layers])=>typeof layers==='string'&&layers.startsWith('segments-surface-layer,'))[1]
const slabClick=listeners.get('slabs-fill-layer')
const coords=route.wgs84Centerline.coordinates
const feature={properties:{id:'segment-1'},geometry:{type:'LineString',coordinates:coords}}
const click={features:[feature],lngLat:{lng:105,lat:10},originalEvent:{}}
camera={center:[106,11],zoom:13,bearing:-18}
reducedMotion=false
const beforeMapClick=calls.length
routeClick(click)
assert.deepEqual(calls.slice(beforeMapClick),[
 {method:'cameraForBounds',points:coords,options:{padding:{top:70,bottom:70,left:80,right:80},maxZoom:15.2,bearing:-18}},
 {method:'flyTo',options:{...camera,duration:2200,curve:2.2}}
])
const slabEvent={...click,originalEvent:{},features:[{properties:{segmentId:'slab-segment'},geometry:{type:'Point',coordinates:coords[0]}}]}
slabClick(slabEvent)
routeClick({...click,originalEvent:slabEvent.originalEvent})
assert.deepEqual(picks,['segment-1','slab-segment'])
assert.equal(calls.length,beforeMapClick+3)
assert.deepEqual(calls.at(-1),{method:'flyTo',options:{center:click.lngLat,zoom:18.5,duration:2200}})
console.log('PASS MapLibre layer handlers: one flight per click, exact bounds and preserved slab zoom')

const state=fs.readFileSync('src/pages/(pm)/alignment/useAlignmentState.ts','utf8');assert.match(state,/get current\(\) \{ return mapState.mapRef.current/);assert.match(state,/selectedSegmentId: rightTab === 'SLABS' && pavementWorkflow/)
const labels=load('src/pages/(pm)/alignment/alignmentLabels.ts',{});assert.equal(labels.segmentSetLabel({status:'PUBLISHED',version:'server-etag'}),'Bộ phân đoạn · Đã công bố');assert.ok(!fs.readFileSync('src/pages/(pm)/alignment/useSegmentSetWorkflow.ts','utf8').includes('${s.sequence} · ${s.id}'))
console.log('PASS selection handlers: exact server bounds, one 2200 ms flight for segments and full routes, reduced-motion jump and off-screen scroll')
console.log('PASS CRS adapter, unknown metadata, real mapRef binding and SLABS-only selection coercion; server sequence and set labels')
