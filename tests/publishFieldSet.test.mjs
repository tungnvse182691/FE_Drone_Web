import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { transformSync } from 'esbuild'

function setup() {
  const saved = new Map(), calls = []
  const localStorage = { setItem:(k,v)=>saved.set(k,v), removeItem:k=>saved.delete(k) }
  const revision = code => ({id:'rev-'+code,defectTypeCode:code,revision:1,state:'PUBLISHED',measurements:[{}]})
  const service = {
    getPolicyRevision:async (_,id)=>revision(id.slice(4)),
    createPolicyDraft:async (_,input)=>{calls.push('create '+input.defectTypeCode);return {id:input.defectTypeCode,defectTypeCode:input.defectTypeCode,version:'v1'}},
    publishPolicy:async (_,id)=>{calls.push('publish '+id);return revision(id)},
  }
  let payload
  const deps = {
    './triageGeometryService':{triageGeometryService:{
      routes:async()=>[{currentVersionId:'route'}],sets:async()=>[{id:'published'}],
      package:async()=>({segments:parts})
    }},
    './fastTrackService':{fastTrackService:service},
    './fastTrackJournal':{fastTrackStorage:(_,op)=>op,fastTrackPending:(_,op)=>saved.get(op),
      fastTrackCommand:async (_,op,path,body,pre,read)=>{
        if (!saved.has(op)) { calls.push('set');payload=body;saved.set(op,true) }
        return read({id:'set-id'})
      }},
    './fieldPolicyR2':{setsPath:()=>'/sets',readSet:async ()=>({data:{...payload,id:'set-id',rules:[...payload.rules].reverse()}})}
  }
  const mod={exports:{}}
  const {code}=transformSync(readFileSync('src/api/services/publishFieldSet.ts','utf8'),{loader:'ts',format:'cjs'})
  new Function('module','require','localStorage',code)(mod,n=>deps[n],localStorage)
  const parts = [0,1].map(i=>({id:'s'+i,startStationMeters:100*i+1,endStationMeters:100*(i+1)+1,fromOffsetMeters:100*i,toOffsetMeters:100*(i+1)}))
  const plan={rangeBasis:'offset',name:'Test',originId:'origin',effectiveFrom:'2027-01-01',effectiveTo:'2027-02-01',
    entries:[{code:'A',revision:'rev-A'},...['B','C'].map(code=>({code,input:{defectTypeCode:code,reason:'test'}}))],
    ranges:mod.exports.buildRanges('route',parts,'-1','2')}
  const send=()=>mod.exports.publishFieldSet('project',JSON.parse(saved.get('set-plan')||JSON.stringify(plan)),()=>{},()=>{})
  return { ...mod.exports,plan,parts,calls,saved,send,service,deps,body:()=>payload }
}
test('build ranges from actual segments and reject empty, duplicate or incomplete scope',()=>{
  const {buildRanges,parts,plan}=setup()
  assert.deepEqual(plan.ranges.map(r=>[r.fromMeters,r.toMeters]),[[0,100],[100,200]])
  for(const bad of [[],[parts[0],parts[0]],[{...parts[0],fromOffsetMeters:null}]])assert.throws(()=>buildRanges('route',bad,'0','2'))
  assert.throws(()=>buildRanges('route',parts,'','2'))
  assert.throws(()=>buildRanges('route',parts,'2','2'))
})
test('reuse a published revision, publish only missing types, send one set with every type × segment',async()=>{
  const {calls,send,body,saved}=setup()
  assert.equal(await send(),'set-id')
  assert.deepEqual(calls,['create B','publish B','create C','publish C','set'])
  assert.deepEqual(body().rules.map(r=>r.policyRevisionId),['rev-A','rev-A','rev-B','rev-B','rev-C','rev-C'])
  assert.equal(saved.has('set-plan'),false)
})
test('failed publish resumes from same draft after reload without recreating completed types',async()=>{
  const {calls,send,service}=setup()
  const publish=service.publishPolicy
  service.publishPolicy=async(p,id)=>{if(id==='C')throw Error('timeout');return publish(p,id)}
  await assert.rejects(send(),/timeout/)
  service.publishPolicy=publish
  await send()
  assert.deepEqual(calls,['create B','publish B','create C','publish C','set'])
})
test('reject revoked policy before creating drafts',async()=>{
  const {calls,send,service}=setup()
  service.getPolicyRevision=async()=>({state:'REVOKED'})
  await assert.rejects(send(),/không còn hợp lệ/)
  assert.deepEqual(calls,[])
})
test('failed set readback retries receipt only',async()=>{
  const {calls,send,deps}=setup()
  const api=deps['./fieldPolicyR2'], read=api.readSet
  api.readSet=async()=>{throw Error('offline')}
  await assert.rejects(send(),/offline/)
  api.readSet=read
  await send()
  assert.equal(calls.filter(c=>c==='set').length,1)
})
test('station bounds stay inside the segment at millimetre precision',()=>{
  const {buildRanges}=setup()
  const range=(a,b,left='-1')=>buildRanges('route',[{id:'s',fromOffsetMeters:a,toOffsetMeters:b}],left,'2')[0]
  assert.equal(range(1200,1312.8523824269614).toMeters,1312.852)
  assert.equal(range(1.00001,2.00099).fromMeters,1.001)
  assert.equal(range(1.001,2.00099).toMeters,2)
  assert.equal(range(1.001,2.003).fromMeters,1.001)
  assert.throws(()=>range(1.0001,1.0009))
  assert.throws(()=>range(0,1,'-1.0001'))
})
test('resume old station-based plan with six published policies and six matching offsets',async()=>{
  const {plan,parts,saved,send,body,calls}=setup()
  delete plan.rangeBasis
  plan.entries=Array.from('ABCDEF',code=>({code,revision:'rev-'+code}))
  parts.splice(0,parts.length,...Array.from({length:6},(_,i)=>({id:'s'+i,fromOffsetMeters:100*i,toOffsetMeters:i===5?548.4609459872689:100*(i+1)})))
  plan.ranges=parts.map(p=>({...plan.ranges[0],segmentId:p.id,fromMeters:p.fromOffsetMeters+1,toMeters:p.toOffsetMeters+1}))
  saved.set('set-plan',JSON.stringify(plan))
  await send()
  assert.deepEqual(calls,['set'])
  assert.equal(body().rules.length,36)
  assert.deepEqual(body().rules.slice(0,6).map(r=>[r.fromMeters,r.toMeters]),[[0,100],[100,200],[200,300],[300,400],[400,500],[500,548.46]])
})
test('stop before writing if a saved segment disappeared',async()=>{
  const {plan,parts,saved,send,calls}=setup()
  delete plan.rangeBasis
  saved.set('set-plan',JSON.stringify(plan))
  parts.pop()
  await assert.rejects(send(),/phân đoạn/i)
  assert.deepEqual(calls,[])
})
test('resume rejected 6 × 5 set with original revisions and corrected final station',async()=>{
  const {plan,saved,send,body,calls}=setup()
  plan.entries=Array.from('ABCDEF',code=>({code,revision:'rev-'+code}))
  plan.ranges=Array.from({length:5},(_,i)=>({...plan.ranges[0],segmentId:'s'+i,fromMeters:300*i,toMeters:i===4?1312.8523824269614:300*(i+1)}))
  saved.set('set-plan',JSON.stringify(plan))
  await send()
  assert.deepEqual(calls,['set'])
  assert.equal(body().rules.length,30)
  assert.equal(body().rules.filter(r=>r.toMeters===1312.852).length,6)
})
