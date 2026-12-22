import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
const sources=await Promise.all(['utils/surveyScope.ts','api/services/surveyCreateCommands.ts','api/services/surveyActions.ts'].map(p=>readFile(new URL('../src/'+p,import.meta.url),'utf8')))
const {code}=await transform(sources.map(s=>s.replace(/^import .+$/gm,'')).join('\n'),{loader:'ts',format:'cjs'})
const scope=[{routeVersionId:'r',segmentSetId:'s',segmentIds:['one'],targetBand:'SURFACE'}]
const plannedAt=new Date(Date.now()+86400000).toISOString()
const input={scope,plannedAt,surveyType:'AD_HOC',operatorId:'op'}
function fixture(length=3000) {
 const stored=new Map(), posts=[], phases=new Map()
 let send=async(path,body)=>({data:{id:path.endsWith('survey-plans')?'plan':'task',projectId:'p'},headers:{}}), id=0
 const deps={RoleCode:{PROJECT_MANAGER:'PROJECT_MANAGER'},useAuthStore:{getState:()=>({authEpoch:1,user:{id:'pm',role:'PROJECT_MANAGER'}})},
 sessionStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v),removeItem:k=>stored.delete(k)},crypto:{randomUUID:()=>String(++id)},
 isAxiosError:e=>!!e.response,surveyTimeAtVietnam:v=>v,validateFutureDueAt:()=>'',
 surveyPlanningService:{operators:async()=>[{id:'op'}],projects:async()=>[{projectId:'p'}],routes:async()=>[{routeVersionId:'r',serverSet:{id:'s',routeVersionId:'r',segments:[{id:'one',fromOffsetMeters:0,toOffsetMeters:length}]}}],
 detail:async(p,key,kind)=>kind==='TASK'?{id:key,operatorId:'op',planId:'child',scope}:{id:key,scope,plannedAt,status:'IN_PROGRESS',warrantyId:'w',surveyType:'PERIODIC',occurrences:[{id:'occ',status:phases.get(key)||'SCHEDULED',surveyPlanId:phases.has(key)?'child':null,plannedStartAt:plannedAt}] }},
 apiClient:{post:async(path,body,config)=>{posts.push({path,body:structuredClone(body),config:structuredClone(config)});return send(path,body)}}}
 const m={exports:{}};new Function('module',...Object.keys(deps),code)(m,...Object.values(deps))
 return {...m.exports,stored,posts,phases,setSend:fn=>send=fn}
}
for(const length of [2999,3000,3001,3000.00001]) test('create command raw length '+length,async()=>{
 const f=fixture(length)
 if(length>3000){await assert.rejects(f.surveyCreateCommands.run('p',input),/3.000/);assert.equal(f.posts.length,0);assert.equal(f.stored.size,0)}
 else {await f.surveyCreateCommands.run('p',input);assert.equal(f.posts.length,2)}
})
for(const stage of ['survey-plans','survey-tasks']) test('503 '+stage+' retains original create body/key',async()=>{
 const f=fixture();let fail=true
 f.setSend(async(path)=>{if(fail&&path.endsWith(stage)){fail=false;throw {response:{status:503,data:{code:'survey_scope_busy'}}}};return {data:{id:path.endsWith('survey-plans')?'plan':'task',projectId:'p'}}})
 await assert.rejects(f.surveyCreateCommands.run('p',input));const first=f.posts.at(-1)
 await f.surveyCreateCommands.run('p');assert.deepEqual(f.posts.findLast(p=>p.path.endsWith(stage)),first)
})
test('recurring plan A pending cannot block B; each uses its own full pinned scope and occurrence',async()=>{
 const f=fixture(), busy={response:{status:503,data:{code:'survey_scope_busy'}}}
 f.setSend(async()=>{throw busy});await assert.rejects(f.surveyActions.scheduleOccurrence('p','A','occ',{operatorId:'op'}))
 f.setSend(async(path,body)=>{f.phases.set(body.planId,'IN_PROGRESS');return {data:{id:'task',projectId:'p'}}})
 await f.surveyActions.scheduleOccurrence('p','B','occ',{operatorId:'op'})
 assert.equal(f.posts[1].body.planId,'B');assert.equal(f.posts[1].body.occurrenceId,'occ');assert.deepEqual(f.posts[1].body.scope,scope)
 assert.ok(f.pendingSurveyOccurrence('p','A','occ','assign'))
 await f.surveyActions.scheduleOccurrence('p','A','occ',{operatorId:'op'});assert.deepEqual(f.posts[2],f.posts[0])
})
for(const [status,code] of [[422,'survey_scope_length_exceeded'],[409,'survey_scope_overlap'],[409,'survey_scope_comparison_required'],[409,'survey_source_scope_invalid']]) test('schedule returns original '+code+' context and keeps uncertain replay',async()=>{
 const f=fixture(), error={response:{status,data:{code,planId:'A'}}}
 f.setSend(async()=>{throw error});await assert.rejects(f.surveyActions.scheduleOccurrence('p','A','occ',{operatorId:'op'}),e=>e===error)
 assert.equal(f.pendingSurveyOccurrence('p','A','occ','assign'),null)
 f.setSend(async()=>{throw {response:{status:503,data:{code:'survey_scope_busy'}}}});await assert.rejects(f.surveyActions.scheduleOccurrence('p','A','occ',{operatorId:'op'}))
 const previous=f.posts.at(-1);f.setSend(async()=>{throw error});await assert.rejects(f.surveyActions.scheduleOccurrence('p','A','occ',{operatorId:'op'}),e=>e===error)
 assert.ok(f.pendingSurveyOccurrence('p','A','occ','assign'));assert.deepEqual(f.posts.at(-1),previous)
})
