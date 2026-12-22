import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
async function load(name) {
  try { const src=await readFile(new URL('../src/utils/'+name+'.ts',import.meta.url),'utf8')
    const {code}=await transform(src,{loader:'ts',format:'cjs'});const module={exports:{}};new Function('module',code)(module);return module.exports
  } catch(e) {if(e.code!=='ENOENT')throw e;return {}}
}
const {repairScopeDecimalError}=await load('repairScopeDecimal')
const {surveyScopeLength,surveyScopeLengthError,surveyScopeProblem}=await load('surveyScope')
test('all four manual repair scope fields enforce decimal(18,3) without rounding',()=>{
  assert.equal(typeof repairScopeDecimalError,'function')
  const valid={fromMeters:13.123,toMeters:14,offsetFromMeters:-1.5,offsetToMeters:2.001}
  assert.equal(repairScopeDecimalError(valid),'')
  for(const key of Object.keys(valid)) for(const value of [1.2345,NaN,Infinity,1e15,'1.2345']) assert.ok(repairScopeDecimalError({...valid,[key]:value}),key)
  assert.equal(repairScopeDecimalError({...valid,fromMeters:'13.1230'}),'')
  assert.equal(valid.fromMeters,13.123)
})
const scopes=(ids,band='SURFACE')=>({routeVersionId:'r',segmentSetId:'s',segmentIds:ids,targetBand:band})
const sets=(segments)=>[{id:'s',routeVersionId:'r',segments}]
const seg=(id,from,to)=>({id,fromOffsetMeters:from,toOffsetMeters:to,startStationMeters:999,endStationMeters:1000})
test('survey sums actual offsets, deduplicates across bands and excludes disconnected gaps',()=>{
  assert.equal(typeof surveyScopeLength,'function')
  assert.equal(surveyScopeLength([scopes(['a','b']),scopes(['a'],'LEFT_EDGE')],sets([seg('a',0,1000),seg('b',2000,4000)])),3000)
})
test('survey compares raw length at 2999,3000,3001 and subdisplay precision',()=>{
  for(const length of [2999,3000,3001,3000.00001]) {
    const actual=surveyScopeLength([scopes(['a'])],sets([seg('a',0,length)]))
    assert.equal(actual,length);assert.equal(Boolean(surveyScopeLengthError(actual)),length>3000)
  }
})
test('survey missing offsets, invalid source and nonpositive lengths never become zero',()=>{
  for(const data of [[],sets([seg('a',0,undefined)]),sets([seg('a',1,1)]),sets([seg('a',-1,2)]),sets([seg('a',0,NaN)])]) assert.throws(()=>surveyScopeLength([scopes(['a'])],data))
})
test('scope ProblemDetails reads top-level context and preserves correct record kinds',()=>{
  assert.equal(typeof surveyScopeProblem,'function')
  const p=surveyScopeProblem({response:{status:409,data:{code:'survey_scope_overlap',existingPlanId:'p',existingTaskId:'t',conflicts:[{startStationMeters:300,endStationMeters:400,fromOffsetMeters:10,toOffsetMeters:20},{startStationMeters:null,endStationMeters:null,fromOffsetMeters:25,toOffsetMeters:30}]}}})
  assert.match(p.message,/300.*400/);assert.match(p.message,/25.*30/);assert.match(p.message,/hình học/)
  assert.deepEqual(p.links,[{id:'p',kind:'PLAN'},{id:'t',kind:'TASK'}])
  for(const code of ['survey_scope_comparison_required','survey_source_scope_invalid','survey_scope_busy']) assert.ok(surveyScopeProblem({response:{data:{code,planId:'source'}}}).message)
  const length=surveyScopeProblem({response:{data:{code:'survey_scope_length_exceeded',selectedLengthMeters:3001,maxLengthMeters:3000,taskId:'source'}}})
  assert.match(length.message,/3.001/);assert.deepEqual(length.links,[{id:'source',kind:'TASK'}])
  assert.equal(surveyScopeProblem({response:{data:{code:'unknown'}}}),null)
})

test('formal admission uses every original scope value and rejects invalid decimals before GET', async()=>{
 const src=await readFile(new URL('../src/api/services/formalRepairScope.ts',import.meta.url),'utf8')
 const {code}=await transform(src,{loader:'ts',format:'cjs'}),m={exports:{}},gets=[]
 new Function('module','require',code)(m,name=>name.includes('repairScopeDecimal')?{repairScopeDecimalError}:name==='../client'?{apiClient:{get:async(path,config)=>{gets.push({path,config});return {data:{eligible:true,reason:'FORMAL_SCOPE_AVAILABLE_NOT_EXECUTION_AUTHORITY'}}}}}:name==='axios'?{isAxiosError:()=>false}:{aiApiErrorText:e=>e.message})
 const scope={physicalRoadId:'road',routeVersionId:'route',segmentSetId:'set',fromMeters:14,toMeters:25,offsetFromMeters:1.123,offsetToMeters:2.001}
 await m.exports.requireAvailableFormalScope('project','defect',scope)
 for(const [field,value] of Object.entries(scope))assert.equal(gets[0].config.params['scope.'+field],value)
 for(const field of ['fromMeters','toMeters','offsetFromMeters','offsetToMeters'])await assert.rejects(m.exports.requireAvailableFormalScope('project','defect',{...scope,[field]:1.2345}),/3 chữ số/)
 assert.equal(gets.length,1)
})
