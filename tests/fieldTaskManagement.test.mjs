import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {transform} from 'esbuild'
const source=await readFile(new URL('../src/api/services/fieldTaskActions.ts',import.meta.url),'utf8')
const {code}=await transform(source.replace(/^import .*$/gm,''),{loader:'ts',format:'cjs'})
function setup(task){
 const module={exports:{}},saved=new Map(),posts=[]
 const sessionStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)}
 const user={id:'pm',role:'PROJECT_MANAGER'}
 const current={id:'task',projectId:'project',version:'v1',...task}
 let reads=0
 const read={submission:async(p,t,id)=>({id,taskId:t}),detail:async()=>++reads===1?current:{...current,version:'v2',assignedToUserId:'new',status:'CANCELLED'}}
 const api={post:async(path,body)=>{posts.push(body);return {data:{id:'task',projectId:'project',version:'v2'}}}}
 new Function('module','useAuthStore','fieldTaskReadService','apiClient','sessionStorage','isAxiosError',code)(module,{getState:()=>({user,authEpoch:1})},read,api,sessionStorage,()=>false)
 return {actions:module.exports.fieldTaskActions,posts}
}
test('unstarted reassignment omits handover; started cancel preserves provenance and combined content',async()=>{
 const a=setup({});await a.actions.run('project','task','reassign',{reason:'Lý do',assignedToUserId:'new'})
 assert.deepEqual(a.posts,[{reason:'Lý do',assignedToUserId:'new'}])
 const b=setup({firstStartOriginId:'origin',latestSubmissionId:'sub'})
 await b.actions.run('project','task','cancel',{reason:'Lý do và bàn giao',handover:{performedPortionState:'CAPTURED_INTAKE',summary:'Lý do và bàn giao'}})
 assert.deepEqual(b.posts,[{reason:'Lý do và bàn giao',handover:{performedPortionState:'CAPTURED_INTAKE',summary:'Lý do và bàn giao',startOriginId:'origin',submissionIds:['sub'],recipientUserId:null}}])
})
test('rejects empty/invalid progress, captured without submission and oversized reason without mutation',async()=>{
 for(const portion of ['', 'INVALID','CAPTURED_INTAKE']){
  const a=setup({firstStartOriginId:'origin'})
  await assert.rejects(a.actions.run('project','task','cancel',{reason:'Lý do',handover:{performedPortionState:portion,summary:'Bàn giao'}}))
  assert.equal(a.posts.length,0)
 }
 const a=setup({});await assert.rejects(a.actions.run('project','task','cancel',{reason:'x'.repeat(2001)}));assert.equal(a.posts.length,0)
})

test('management UI uses separate actions and one required handover content with no default progress',async()=>{
 const ui=await readFile(new URL('../src/pages/(pm)/field-tasks/FieldTaskReadDetails.tsx',import.meta.url),'utf8')
 assert.ok(!ui.includes('aria-label="Thao tác nhiệm vụ"'))
 assert.ok(!ui.includes('Tóm tắt bàn giao'))
 assert.ok(ui.includes('Lý do và nội dung bàn giao'))
 assert.ok(ui.includes('disabled={!validSubmission}'))
 assert.ok(ui.includes("useState<''|'NONE'|'PARTIAL'|'CAPTURED_INTAKE'|'UNKNOWN'>('')"))
})
