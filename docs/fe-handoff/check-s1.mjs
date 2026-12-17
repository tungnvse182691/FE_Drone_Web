import fs from 'node:fs'
const read = file => JSON.parse(fs.readFileSync(new URL(file, import.meta.url),'utf8'))
const ops = read('operations.json')
const paths = read('contracts/swagger.runtime.json').paths
const manifest = read('S1.controls.json')
const expected = new Set(['searchRoutingInbox','W07','W41','Photo','CompanyMap','W08','W09'])
function check(m){
 if(m.role !== 'SUP' || m.screen !== 'S1') throw Error('Sai phạm vi S1')
 const seen = new Set()
 for(const [label,key] of m.controls){
  const matches = ops.filter(x=>x.key===key)
  const op = matches[0]
  if(!label || !expected.has(key) || seen.has(key) || matches.length!==1 || op.referenceOnly || !op.roles.includes(m.role) || !paths[op.path]?.[op.method.toLowerCase()]) throw Error('Không cho phép '+key)
  if(op.method!==(['W08','W09'].includes(key)?'POST':'GET')) throw Error('Sai method '+key)
  seen.add(key)
 }
 if(seen.size!==expected.size) throw Error('Thiếu thao tác S1')
}
check(manifest)
for(const key of ['W20','W31','DELETE_CASE','W08']){
 let blocked=false
 try{check({...manifest,controls:[...manifest.controls,['Test',key]]})}catch{blocked=true}
 if(!blocked) throw Error('Chưa chặn '+key)
}
console.log('PASS S1: 7 ánh xạ và 4 ca âm. Chưa kiểm DOM, quyền runtime hoặc payload.')
