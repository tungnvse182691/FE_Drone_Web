import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {transform} from 'esbuild'
import {webcrypto} from 'node:crypto'
const compiled = new Map()
async function load(path,deps={},globals={}) {
  if(!compiled.has(path))compiled.set(path,(await transform(await readFile(new URL('../src/'+path,import.meta.url),'utf8'),{loader:'ts',format:'cjs'})).code)
  const m={exports:{}}
  new Function('module','require',...Object.keys(globals),compiled.get(path))(m,n=>deps[n]??{},...Object.values(globals))
  return m.exports
}
const codec=await load('utils/taskLocationInstructions.ts'),chainage=await load('utils/proposalMapChainage.ts'),time=await load('utils/fieldDueAt.ts'),etag=await load('api/versionEtag.ts'),measurement=await load('api/services/fastTrackMeasurementScope.ts')
const storage=()=>{const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k),values}}
const project='project',route='22222222-2222-4222-8222-222222222222',set='33333333-3333-4333-8333-333333333333'
const first='11111111-1111-4111-8111-111111111111',second='44444444-4444-4444-8444-444444444444'
const auth={getState:()=>({authEpoch:1,isAuthenticated:true,user:{id:'pm',role:'PROJECT_MANAGER'}})}
const geometry={projectId:project,roadSectionId:'road',routeVersionId:route,crsProfileRevisionId:null,engineeringSrid:32648,isCurrent:true,metadataStatus:'COMPLETE',lengthMeters:300,metricCenterline:{type:'LineString',coordinates:[[500000,1200000],[500300,1200000]]},stationOriginMeters:1,chainageCalibration:null}

test('MEASURE_ONLY creates the shared origin fixture, retains Offline/retry snapshot and readback receipt',async()=>{
  const sessionStorage=storage(),posts=[]
  const packageHash = 'a'.repeat(64)
  let lose=true,wrong=true,reads=0,lastBody
  const receipt=()=>({...lastBody,id:'task',projectId:project,version:'1'})
  const apiClient={get:async path=>{reads++;return {data:path.endsWith('/geometry')?geometry:{id:'defect',projectId:project,status:'OPEN',version:'v',roadSectionVersionId:route}}},post:async(path,body,config)=>{lastBody=JSON.parse(config.transformRequest[0](body));posts.push({body:lastBody,headers:config.headers});if(lose)throw Error('lost');return {data:receipt()}}}
  const deps={'../../utils/taskLocationInstructions':codec,'../../utils/proposalMapChainage':chainage,'../client':{apiClient},'../../store/authStore':{useAuthStore:auth},'../../types/enums':{RoleCode:{PROJECT_MANAGER:'PROJECT_MANAGER'}},'./triageGeometryService':{triageGeometryService:{routes:async()=>[{roadSectionId:'road',currentVersionId:route}],sets:async()=>[{id:set}],package:async()=>({geometryVersion:packageHash})}},'./fieldTaskReadService':{fieldTaskReadService:{detail:async()=>({...receipt(),instructions:wrong?'stale':lastBody.instructions})}},'./fieldMeasurementTypes':{isFieldMeasurementCode:v=>v===1},'../../utils/errorNormalizer':{dueAtValidationMessage:()=>null},'../../utils/fieldDueAt':time}
  const service=(await load('api/services/fieldCreateCommands.ts',deps,{sessionStorage,crypto:webcrypto})).fieldCreateCommands
  service.source=async()=>({sourceKind:'REPORTER'});service.crews=async()=>[{id:'crew'}]
  const input={defectId:'defect',defectVersion:'v',assignedToUserId:'crew',requiredMeasurementType:1,instructions:'Đối chiếu thực địa',dueAt:'2027-01-01T12:00:00Z',routeVersionId:route,pins:{routeVersionId:route,segmentSetId:set,geometryVersion:packageHash},proposedLocation:{kind:'measure',stationMeters:201,geometricOffsetMeters:200,segmentSequence:null}}
  await assert.rejects(service.request(project,{...input,pins:undefined}),/bộ phân đoạn/)
  assert.equal(posts.length,0)
  await assert.rejects(service.request(project,input),/lost/)
  assert.equal(lastBody.segmentSetId,set)
  for (const name of ['layoutRevisionId','slabId','mapPublicationId']) assert.equal(lastBody[name],null)
  const readCount=reads,held=service.pending(project)
  assert.equal(codec.parseTaskLocation(held.body.instructions,'MEASURE_ONLY').location.geometricOffsetMeters,200)
  assert.equal(codec.locationDifference(codec.parseTaskLocation(held.body.instructions,'MEASURE_ONLY').location,215),15)
  lose=false
  await assert.rejects(service.request(project,input),/Chỉ dẫn vị trí/)
  assert.equal(reads,readCount,'replay must not fetch newer geometry or regenerate body')
  assert.deepEqual(posts[0],posts[1])
  assert.ok(service.pending(project).received)
  wrong=false
  await service.request(project,input)
  assert.equal(posts.length,2,'receipt recovery is GET-only')
  assert.equal(service.pending(project),null)
})

test('Fast Track multi-item headers are individual and pending replay preserves exact body/key',async()=>{
  const localStorage=storage(),posts=[],items=new Map(),tasks=new Map()
  for(const [id,n] of [[first,201],[second,401]])items.set(id,{id,projectId:project,defectId:'defect-'+id,obligationId:'obligation-'+id,mode:'FastTrack',state:'ReadyToAssign',version:'1',checklistVersion:'checklist',from:n})
  let lose=true
  const apiClient={get:async path=>{const value=path.includes('field-inspection-tasks')?tasks.get(path.split('/').at(-1)):items.get(path.split('/').at(-1));return {data:{...value},headers:{etag:'"1"'}}},post:async(path,body,config)=>{
    const wire=JSON.parse(config.transformRequest[0](body)),id=path.split('/').at(-2)
    posts.push({path,body:wire,headers:config.headers})
    const item=items.get(id),receipt={itemId:id,taskId:'task-'+id,assignmentId:'assignment-'+id,policyRevisionId:'policy',obligationId:item.obligationId,routeVersionId:route}
    Object.assign(item,{state:'Assigned'})
    tasks.set(receipt.taskId,{...wire.task,id:receipt.taskId,projectId:project,assignmentId:receipt.assignmentId,version:'1'})
    if(lose){lose=false;throw Error('lost')}
    return {data:receipt}
  }}
  const common={'../client':{apiClient},'../../store/authStore':{useAuthStore:auth}}
  const journal=await load('api/services/fastTrackJournal.ts',common,{localStorage,crypto:webcrypto})
  const deps={...common,'./fastTrackJournal':journal,'../versionEtag':etag,'../../utils/fieldDueAt':time,'../../utils/taskLocationInstructions':codec,'./fastTrackMeasurementScope':measurement,'./fastTrackFormSources':{fastTrackFormSources:{readDefect:async ref=>({id:ref.defectId,version:'d',roadSectionVersionId:route,defectTypeCode:'CRACK'}),resolve:async()=>({derived:true,pins:{}})}},'./repairLocationInstructions':{readRepairLocation:async(p,id,obligation,pins)=>{assert.equal(items.get(id).obligationId,obligation);return {location:{kind:'repair',itemId:id,routeVersionId:pins.routeVersionId,segmentSetId:set,frame:'UNKNOWN',fromMeters:items.get(id).from,toMeters:items.get(id).from+20,fromOffset:null,toOffset:null,offsetFromMeters:2,offsetToMeters:3}}}}}
  const service=(await load('api/services/fastTrackService.ts',deps,{localStorage})).fastTrackService
  service.getCrews=async()=>[{id:'crew'}]
  service.getPolicyRevision=async()=>({checklistVersion:'checklist',state:'PUBLISHED',defectTypeCode:'CRACK'})
  const payload={projectId:project,items:[...items.values()].map(i=>({itemId:i.id,packageId:'package',defectId:i.defectId,obligationId:i.obligationId})),crewName:'crew',notes:'Kiểm tra trước thi công',task:{policyRevisionId:'policy',sourceTaskId:'source',segmentSetId:set,requiredMeasurementType:1,measurementScope:'{}',dueAt:'2027-01-01T12:00:00Z'}}
  await assert.rejects(service.executeDispatch(payload),/lost/)
  await service.executeDispatch(payload)
  assert.deepEqual(posts[0],posts[1])
  const a=codec.parseTaskLocation(posts[1].body.task.instructions,'CONDITIONAL_FT').location,b=codec.parseTaskLocation(posts[2].body.task.instructions,'CONDITIONAL_FT').location
  assert.equal(a.itemId,first);assert.equal(a.fromMeters,201)
  assert.equal(b.itemId,second);assert.equal(b.fromMeters,401)
  assert.equal(posts[2].body.reason,payload.notes)
  assert.deepEqual(JSON.parse(posts[2].body.task.measurementScope),{})
  await service.executeDispatch(payload)
  assert.equal(posts.length,3,'receipt reconciliation does not dispatch again')
})
