import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
const source=await readFile('src/components/maps/TaskRouteMap.tsx','utf8')
const code=(await transform(source.replace(/^import .+$/gm,''),{loader:'tsx',format:'cjs'})).code
function setup(readOnly) {
 const refs=[],states=[],maps=[];let ri=0,si=0,effects=[]
 class FakeMap {
  handlers={};fits=[]
  constructor(){maps.push(this)}
  on(event,handler){if(typeof handler==='function')this.handlers[event]=handler}
  addControl(){} addSource(){} addLayer(){} moveLayer(){} resize(){} remove(){}
  fitBounds(...args){this.fits.push(args)}
 }
 const module={exports:{}}
 new Function('module','React','useRef','useState','useEffect','Map','NavigationControl','getMapLibreStyle','ResizeObserver','stationKmLabel',code)(module,
  {createElement:()=>null},initial=>{const i=ri++;return refs[i]??=( {current:i===0?{}:initial})},
  initial=>{const i=si++;states[i]??=initial;return [states[i],value=>{states[i]=typeof value==='function'?value(states[i]):value}]},
  effect=>effects.push(effect),FakeMap,class {},()=>({}),class {observe(){} disconnect(){}},String)
 const props={readOnly,singlePoint:false,coords:[[106,10],[106.01,10.01]],segments:[],markers:[{point:[107,11],label:'Ảnh ngoài tuyến'}],sourcesReady:true,reference:null,start:null,end:null,onPick:()=>{}}
 function render(){ri=0;si=0;effects=[];module.exports.RouteMap(props);return effects}
 return {render,maps}
}
test('read-only camera waits for this map style and includes exact off-route photo GPS',()=>{
 const s=setup(true);let effects=s.render();effects[0]();const first=s.maps[0]
 assert.equal(first.fits.length,0)
 first.handlers['style.load']();effects=s.render();effects[1]()
 assert.deepEqual(first.fits[0][0],[[106,10],[107,11]])
 assert.equal(first.handlers.load,undefined)
 // A replacement instance must not inherit the previous map ready/focused state.
 effects[0]();const replacement=s.maps[1];effects[1]();assert.equal(replacement.fits.length,0)
 replacement.handlers['style.load']();s.render()[1]()
 assert.deepEqual(replacement.fits[0][0],[[106,10],[107,11]])
})
test('editable chainage picker retains its existing route fit on load',()=>{
 const s=setup(false);s.render()[0]();const map=s.maps[0]
 assert.equal(map.handlers['style.load'],undefined)
 map.handlers.load()
 assert.deepEqual(map.fits[0][0],[[106,10],[106.01,10.01]])
})
