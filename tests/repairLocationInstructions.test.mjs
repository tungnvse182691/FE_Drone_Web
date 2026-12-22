import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {transform} from 'esbuild'
import {webcrypto} from 'node:crypto'
const load=async path=>(await transform(await readFile(new URL(path,import.meta.url),'utf8'),{loader:'ts',format:'cjs'})).code
const codec={exports:{}};new Function('module',await load('../src/utils/taskLocationInstructions.ts'))(codec)
const code=await load('../src/api/services/repairLocationInstructions.ts')
const item='11111111-1111-4111-8111-111111111111',route='22222222-2222-4222-8222-222222222222'
const pins={routeVersionId:route,segmentSetId:null}
const json=JSON.stringify({...pins,layoutRevisionId:null,slabId:null,crsProfileRevisionId:null})
const hash='h4-frame-v1:'+Buffer.from(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(json))).toString('hex')
function fixture(scopes,fail=false){const m={exports:{}};new Function('module','require','crypto',code)(m,n=>n==='./repairWorkflowService'?{repairWorkflowService:{coverage:async p=>{assert.equal(p,'project');if(fail)throw Error('403');return {scopes}}}}:codec.exports,webcrypto);return m.exports.readRepairLocation}
const scope={obligationId:'obligation',locationVersion:hash,from:201,to:221,offsetFrom:2,offsetTo:3}
test('official scope preserves longitudinal and lateral precision, does not invent frame or offsets',async()=>{
 const result=await fixture([scope])('project',item,'obligation',pins)
 assert.equal(result.location.frame,'UNKNOWN');assert.equal(result.location.fromOffset,null)
 assert.equal(result.location.fromMeters,201);assert.equal(result.location.offsetFromMeters,2)
 assert.equal(codec.exports.locationDifference(result.location,215),null)
})
test('multi-item scope lookup never reuses the first obligation',async()=>{
 const read=fixture([scope,{...scope,obligationId:'second',from:401,to:421}])
 const a=await read('project',item,'obligation',pins),b=await read('project','33333333-3333-4333-8333-333333333333','second',pins)
 assert.equal(a.location.fromMeters,201);assert.equal(b.location.fromMeters,401);assert.notEqual(a.location.itemId,b.location.itemId)
})
test('wrong route/set/frame rejects; missing, ambiguous and unauthorized sources stay plain instructions',async()=>{
 for(const change of [{routeVersionId:item},{segmentSetId:item}])await assert.rejects(fixture([scope])('project',item,'obligation',{...pins,...change}),/khớp/)
 for(const scopes of [[],[scope,scope],[{...scope,locationVersion:null}]])assert.equal((await fixture(scopes)('project',item,'obligation',pins)).location,null)
 assert.equal((await fixture([],true)('project',item,'obligation',pins)).location,null)
})
test('malformed official numeric data cannot be serialized',async()=>{
 for(const change of [{to:201},{offsetTo:2},{from:NaN}])assert.equal((await fixture([{...scope,...change}])('project',item,'obligation',pins)).location,null)
})

test('repair comparison requires exact project, defect, submission, attempt, assignment and binding',()=>{
 const m={exports:{}};new Function('module','require','crypto',code)(m,n=>n==='./repairWorkflowService'?{}:codec.exports,webcrypto)
 const matches=m.exports.repairSubmissionLocationMatches
 const source={projectId:'p',item:{id:'i',projectId:'p',defectId:'d'},task:{id:'t',projectId:'p',defectId:'d'},version:{submissionId:'s',taskId:'t',attemptId:'a'},submission:{id:'s',taskId:'t',currentRepair:{itemId:'i',attemptId:'a',bindingId:'b'}},attempt:{id:'a',itemId:'i',taskId:'t',assignmentId:'assignment'},binding:{id:'b',taskId:'t',assignmentId:'assignment'}}
 assert.equal(matches(source),true)
 for(const [key,field] of [['task','projectId'],['task','defectId'],['task','id'],['version','submissionId'],['version','attemptId'],['attempt','itemId'],['attempt','assignmentId'],['binding','id'],['binding','taskId'],['binding','assignmentId']]){
  const changed=structuredClone(source);changed[key][field]='other';assert.equal(matches(changed),false,`${key}.${field}`)
 }
 for(const id of [undefined,null,''])assert.equal(matches({...source,binding:{...source.binding,id}}),false)
})
