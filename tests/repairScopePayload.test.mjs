import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
async function load(path,deps) {
 const src=await readFile(new URL('../src/'+path,import.meta.url),'utf8')
 const {code}=await transform(src.replace(/^import .+$/gm,''),{loader:'ts',format:'cjs'}),m={exports:{}}
 new Function('module',...Object.keys(deps),code)(m,...Object.values(deps));return m.exports
}
for(const mode of ['normal','fast']) test(mode+' sends the exact admitted decimal scope to package POST',async()=>{
 const memory=new Map(), gets=[], posts=[], stopped=new Error('fixture stops at package transport; no live write')
 const storage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)}
 const apiClient={get:async(path,config)=>{gets.push({path,config});return path.endsWith('eligibility')?{data:{eligible:true,reason:'FORMAL_SCOPE_AVAILABLE_NOT_EXECUTION_AUTHORITY'}}:{data:{id:'d',projectId:'p',roadSectionVersionId:'r',version:'v'},headers:{etag:'"v"'}}},post:async(path,body)=>{posts.push({path,body:structuredClone(body)});throw stopped}}
 const {repairScopeDecimalError}=await load('utils/repairScopeDecimal.ts',{})
 const {requireAvailableFormalScope}=await load('api/services/formalRepairScope.ts',{apiClient,repairScopeDecimalError,isAxiosError:()=>false,aiApiErrorText:e=>e.message})
 const deps={apiClient,requireAvailableFormalScope,useAuthStore:{getState:()=>({authEpoch:1,user:{id:'pm',role:'PROJECT_MANAGER'}})},verifiedVersionEtag:()=>true,sessionStorage:storage,localStorage:storage,crypto:{randomUUID:()=> 'fixture-key'}}
 const input={fromMeters:14,toMeters:50,offsetFromMeters:1.123,offsetToMeters:2.001,reason:'Căn cứ',repairPlan:'Phương án',checklistVersion:'published',segmentSetId:null}
 if(mode==='normal') {
 const {repairWorkflowService}=await load('api/services/repairWorkflowService.ts',deps)
 await assert.rejects(repairWorkflowService.createAndPropose('p',{...input,defectId:'d',physicalRoadId:'road',routeVersionId:'r'}),e=>e===stopped)
 } else {
 const {fastTrackService}=await load('api/services/fastTrackService.ts',{...deps,fastTrackStorage:(p,k)=>p+k,fastTrackPending:()=>null,triageGeometryService:{routes:async()=>[{roadSectionId:'road',currentVersionId:'r'}]},fastTrackCommand:async(p,k,path,body)=>apiClient.post(path,body)})
 await assert.rejects(fastTrackService.prepareItem({id:'d',projectId:'p'},{...input,layoutRevisionId:null,slabId:null}),e=>e===stopped)
 }
 const admission=gets.find(g=>g.path.endsWith('eligibility'));assert.ok(admission);assert.equal(posts.length,1)
 const scope=posts[0].body.obligations[0].scope
 for(const [key,value]of Object.entries(scope))if(value!=null)assert.equal(admission.config.params['scope.'+key],value,key)
 assert.equal(scope.fromMeters,14);assert.equal(scope.offsetFromMeters,1.123)
})
