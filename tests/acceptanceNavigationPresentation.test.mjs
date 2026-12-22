import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {transform} from 'esbuild'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
async function load(path, deps={}) {
 const source=await readFile(new URL('../src/'+path,import.meta.url),'utf8')
 const {code}=await transform(source.replace(/^import .*$/gm,''),{loader:'tsx',format:'cjs'})
 const m={exports:{}};new Function('module','React',...Object.keys(deps),code)(m,React,...Object.values(deps));return m.exports
}
const {repairTaskDestination}=await load('pages/(pm)/field-tasks/FieldTaskReadDetails.tsx')
test('repair navigation uses bound item state for both roles and repair modes',()=>{
 for(const role of ['PROJECT_MANAGER','SUPERVISOR'])for(const mode of ['Normal','FastTrack']){
  const binding={projectId:'p',packageId:'pkg',itemId:'item',taskId:'task',mode}
  for(const state of ['Assigned','InProgress']){
   const target=repairTaskDestination({...binding,state},role,'p','task')
   assert.equal(target.label,'Xem gói sửa chữa');assert.equal(target.to,`${role==='SUPERVISOR'?'/sup':'/pm'}/work-packages/pkg?projectId=p&itemId=item&taskId=task`)
  }
  for(const state of ['Submitted','Reviewed','CorrectionRequired','Confirmed'])assert.match(repairTaskDestination({...binding,state},role,'p','task').to,/\/acceptance\/pkg\?/)
  for(const state of ['Draft','Cancelled','Unknown'])assert.equal(repairTaskDestination({...binding,state},role,'p','task'),null)
  assert.equal(repairTaskDestination({...binding,state:'Submitted'},role,'other','task'),null)
  assert.equal(repairTaskDestination({...binding,state:'Submitted'},role,'p','other'),null)
 }
 assert.equal(repairTaskDestination(null,'PROJECT_MANAGER','p','task'),null)
})
const {FieldSubmissionSummary}=await load('pages/(pm)/field-tasks/FieldSubmissionBlock.tsx',{FIELD_MEASUREMENT_TYPES:[]})
const render=measurements=>renderToStaticMarkup(React.createElement(FieldSubmissionSummary,{submission:{revision:1,locationProof:{observedChainageMeters:200},measurements},phase:'Đo sau sửa chữa'}))
test('measurement without GPS hides coordinate column but retains meaningful reasons and observed distance',()=>{
 const html=render([{value:3,unit:'cm',locationReason:'Không thể đứng tại điểm đo do xe lưu thông'}])
 assert.doesNotMatch(html,/<th>Vị trí đo<\/th>/);assert.match(html,/Không thể đứng tại điểm đo/)
 assert.match(html,/Khoảng cách quan sát từ đầu tuyến/);assert.match(html,/200 m/);assert.doesNotMatch(html,/Lý trình bản nộp/)
})
test('mixed GPS samples show a dash without substituting observed distance',()=>{
 const html=render([{value:3,longitude:106.7,latitude:10.8},{value:2},{value:1,longitude:181,latitude:11}])
 assert.match(html,/<th>Vị trí đo<\/th>/);assert.equal(html.match(/data-testid="measurement-gps"/g)?.length,1)
 assert.equal(html.match(/data-testid="measurement-location">—/g)?.length,2)
})

const codecSource=await readFile(new URL('../src/utils/taskLocationInstructions.ts',import.meta.url),'utf8')
const codecModule={exports:{}};new Function('module',(await transform(codecSource,{loader:'ts',format:'cjs'})).code)(codecModule)
const {serializeTaskLocation,parseTaskLocation,locationDifference}=codecModule.exports
const location={kind:'repair',itemId:'11111111-1111-4111-8111-111111111111',routeVersionId:'22222222-2222-4222-8222-222222222222',segmentSetId:null,frame:'UNKNOWN',fromMeters:118,toMeters:232,fromOffset:null,toOffset:null,offsetFromMeters:1,offsetToMeters:5}
let queryResult={data:{location,issue:'Chưa xác định hệ lý trình từ API'}}
const {RepairLocationPanel}=await load('pages/(pm)/repair-proposals/RepairLocationPanel.tsx',{useAuthStore:()=>1,useQuery:()=>queryResult,serializeTaskLocation})
test('assigned scope hides internal metadata while preserving length and real read errors',()=>{
 const renderPanel=human=>renderToStaticMarkup(React.createElement(RepairLocationPanel,{projectId:'p',itemId:location.itemId,obligationId:'o',pins:{},human}))
 const html=renderPanel('Đặt biển báo')
 assert.match(html,/Phạm vi sửa chữa được giao/);assert.match(html,/118 – 232/)
 assert.doesNotMatch(html,/UNKNOWN|API|1000|ký tự|11111111/)
 assert.match(renderPanel('a'.repeat(850)),/Chỉ dẫn quá dài, vui lòng rút gọn nội dung/)
 assert.throws(()=>serializeTaskLocation(location,'a'.repeat(850)),/1000/)
 queryResult={data:{location:null,issue:'Không đọc được phạm vi chính thức'},isError:true}
 assert.match(renderPanel(''),/role="alert"/)
})
const {TaskLocationSummary}=await load('pages/(pm)/field-tasks/TaskLocationSummary.tsx',{parseTaskLocation,locationDifference})
test('valid instructions only show human text even when the copied repair binding mismatches',()=>{
 const instructions=serializeTaskLocation(location,'Đặt biển báo')
 const task={id:'task',mode:'Normal',routeVersionId:location.routeVersionId,segmentSetId:null,instructions}
 for(const itemId of [location.itemId,'other']){
  const html=renderToStaticMarkup(React.createElement(TaskLocationSummary,{task,itemId}))
  assert.match(html,/Đặt biển báo/);assert.doesNotMatch(html,/UNKNOWN|11111111|22222222/)
  if(itemId==='other')assert.match(html,/không khớp/)
 }
 assert.equal(parseTaskLocation(instructions,'Normal').human,'Đặt biển báo')
 assert.equal(repairTaskDestination({projectId:'p',taskId:'t',packageId:'pkg',itemId:'i',state:'Submitted'},undefined,'p','t'),null)
})

const {fieldGps}=await load('pages/(pm)/field-tasks/FieldSubmissionBlock.tsx',{FIELD_MEASUREMENT_TYPES:[]})
const {TechnicalCriteriaCard}=await load('pages/(sup)/evidence-closeout/TechnicalCriteriaCard.tsx',{fieldGps,fieldMeasurementName:()=> 'Độ sâu lún',NO_DATA:'Chưa có thông tin'})
test('acceptance measurement table preserves observed distance and conditionally shows sample GPS',()=>{
 for(const gps of [false,true]){
  const measurements=[{value:3,unit:'cm',state:'KNOWN',locationReason:'Không thể đứng tại điểm đo',...(gps?{longitude:106.7,latitude:10.8}:{})},{value:2,unit:'cm',state:'KNOWN'}]
  const html=renderToStaticMarkup(React.createElement(TechnicalCriteriaCard,{currentItem:{task_code:'REPAIR-12345678',chainage:'200 m',measurements},isSupervisorView:false,onAcceptItem:()=>{}}))
  assert.match(html,/Khoảng cách quan sát từ đầu tuyến/);assert.match(html,/200 m/);assert.match(html,/Không thể đứng tại điểm đo/)
  assert.equal(html.includes('Vị trí đo'),gps)
  if(gps){assert.match(html,/10.800000, 106.700000/);assert.match(html,/>—<\/td>/)}
 }
})
