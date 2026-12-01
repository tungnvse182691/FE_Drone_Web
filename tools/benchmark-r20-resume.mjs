import {puppeteer} from 'file:///C:/Users/Admin/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js'
import {readFile,mkdir,appendFile} from 'node:fs/promises'
import {resolve} from 'node:path'
const accountLines=(await readFile('C:/Users/Admin/Downloads/ROADGUARD-TAI-KHOAN-UBUNTU.md','utf8')).split(/\r?\n/)
const output=resolve('artifacts/roadguard-v2-r20')
await mkdir(output,{recursive:true})
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true})
const prior=[]
for (const name of ['r20-navigation.jsonl','r20-navigation-resumed.jsonl','r20-navigation-retry.jsonl']) {
 try { for(const line of (await readFile(resolve(output,name),'utf8')).trim().split('\n').filter(Boolean)) prior.push({...JSON.parse(line),source:name}) } catch(e) { if(e.code!=='ENOENT')throw e }
}
const warning='Chính sách và số liệu khiếm khuyết gốc hiện chỉ PM đọc được. Giám sát xem hạng mục sửa chữa và xác nhận độ phủ tại đây.'
const valid=r=>!(r.role==='sup'&&r.route==='acceptance'&&r.api===50)&&!r.acceptanceReadError&&(r.state==='rendered'||r.emptyCreateScope||(r.role==='sup'&&r.route==='fast-track'&&r.alertText?.length===1&&r.alertText[0]===warning))&&!r.measureTimeout&&r.pendingApi===0&&!(r.httpErrors?.length)&&!r.requestFailures?.length&&Number.isFinite(r.lastApiMs)
const skip=new Set(prior.filter(r=>valid(r)&&(r.build==='baseline'||r.source!=='r20-navigation.jsonl')).map(r=>[r.role,r.route,r.pass,r.build].join('|')))
// HTTP errors are application evidence, not a broken measurement to repeat.
for(const r of prior)if(r.httpErrors?.length)skip.add([r.role,r.route,r.pass,r.build].join('|'))
// Preserve already diagnosed application failures until conditions change.
if(process.env.RG_R20_RETRY_BLOCKED!=='1')for(const r of prior){if(r.source==='r20-navigation-retry.jsonl'&&(r.measureTimeout||r.requestFailures?.length||r.state==='alert'))skip.add([r.role,r.route,r.pass,r.build].join('|'))}
const common=['dashboard','projects','project-detail','alignment','surveys','fast-track','field-tasks','proposals','acceptance','offline','research-validation','rpt-09','audit-trail','personnel','profile','notifications']
const ports={baseline:4213,current:4214}
const origin=port=>'https://localhost:'+port
const write=async row=>{
 await appendFile(resolve(output,'r20-navigation-retry.jsonl'),JSON.stringify(row)+'\n')
 console.log(JSON.stringify({role:row.role,build:row.build,route:row.route,state:row.state,api:row.api,elapsed:row.elapsed,httpErrors:row.httpErrors?.length}))
}
try{
 for(const [role,index] of [['sup',6],['pm',8]]){
  const context=await browser.createBrowserContext()
  const page=await context.newPage()
  try{
   await page.setViewport({width:1920,height:1080})
   const credentials=accountLines[index].split('|').map(s=>s.trim().replace(/^\x60|\x60$/g,''))
   await page.goto(origin(4214)+'/login',{waitUntil:'domcontentloaded',timeout:20000})
   await page.waitForSelector('input[type=email]',{timeout:25000})
   await page.type('input[type=email]',credentials[3])
   await page.type('input[type=password]',credentials[4])
   const response=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/auth/web/login'),{timeout:25000})
   await page.click('button[type=submit]')
   const login=await response
   console.log(JSON.stringify({role,stage:'login',status:login.status()}))
   if(!login.ok())continue
   await page.waitForFunction(r=>location.pathname.startsWith('/'+r+'/'),{timeout:20000},role)
   const project=await page.evaluate(async()=>{const r=await fetch('/api/v1/projects');if(!r.ok)return null;const rows=(await r.json()).items;return rows.find(p=>p.projectCode==='DS2')?.projectId??rows[0]?.projectId??null})
   await page.evaluateOnNewDocument(()=>{
    const metrics={cls:0,longTaskCount:0,longTaskTotalMs:0,firstHeadingMs:null}
    window.rgMetrics=metrics
    if(PerformanceObserver.supportedEntryTypes.includes('layout-shift')){
     new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)metrics.cls+=e.value}).observe({type:'layout-shift',buffered:true})
    }
    if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
     new PerformanceObserver(list=>{for(const e of list.getEntries()){metrics.longTaskCount++;metrics.longTaskTotalMs+=e.duration}}).observe({type:'longtask',buffered:true})
    }
    const headings=new MutationObserver(()=>{if(document.querySelector('main h1,main h2,main h3,main h4,main [role=heading]')){metrics.firstHeadingMs=performance.now();headings.disconnect()}})
    headings.observe(document,{childList:true,subtree:true})
   })
   const routes=[...common, ...(role==='pm'?['surveys/create','ai-inbox','repair-batches/assign','reports','retention']:['cases','risk-analytics','system-control'])]
   for(let pass=1;pass<=2;pass++){
    for(const route of routes){
     if(process.env.RG_R20_ONLY && !process.env.RG_R20_ONLY.split(',').includes(role+':'+route))continue
     if((route==='project-detail'||route==='alignment')&&!project)continue
     const pagePath=route==='project-detail'?'projects/'+encodeURIComponent(project):route==='alignment'?'projects/'+encodeURIComponent(project)+'/alignment':route
     for(const build of (pass===1?['baseline','current']:['current','baseline'])){
      if(skip.has([role,route,pass,build].join('|'))) continue; const row={role,route,build,pass,state:'tool_error',httpErrors:[], measuredAt:new Date().toISOString(),port:ports[build],measurementVersion:2,requestFailures:[]}
      const pending=new Set()
      let completed=0,lastCompletion=Date.now()
      const isApi=r=>r.method()==='GET'&&new URL(r.url()).pathname.includes('/api/v1/')
      const onRequest=r=>{if(isApi(r))pending.add(r)}
      const onFinish=r=>{if(pending.delete(r)){completed++;lastCompletion=Date.now()}}
      const onResponse=r=>{if(isApi(r.request())&&r.status()>=400)row.httpErrors.push({status:r.status(),endpoint:new URL(r.url()).pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/ig,'{id}'),correlation:r.headers()['x-correlation-id']??null})}
      const onFailed=r=>{if(isApi(r))row.requestFailures.push({endpoint:new URL(r.url()).pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/ig,'{id}'),error:r.failure()?.errorText})}; page.on('requestfailed',onFailed); page.on('request',onRequest);page.on('requestfinished',onFinish);page.on('requestfailed',onFinish);page.on('response',onResponse)
      const started=Date.now()
      try{
       const response=await page.goto(origin(ports[build])+'/'+role+'/'+pagePath,{waitUntil:'domcontentloaded',timeout:16000})
       row.documentHttp=response.status()
       while(Date.now()-started<45000){
        if(completed>=2 && pending.size===0 && Date.now()-lastCompletion>1000)break
        if(page.url().endsWith('/login')&&Date.now()-started>3500)break
        await new Promise(r=>setTimeout(r,100))
       }
       row.pendingApi=pending.size
       Object.assign(row,await page.evaluate(()=>{
        const entries=performance.getEntriesByType('resource')
        const api=entries.filter(e=>typeof e.name==='string'&&e.initiatorType!=='img'&&e.name.includes('/api/v1/'))
        const nav=performance.getEntriesByType('navigation')[0]
        const ms=values=>values.length?Math.round([...values].sort((x,y)=>x-y)[Math.floor(values.length/2)]):null
        const main=document.querySelector('main')
        return {acceptanceReadError:location.pathname.endsWith('/acceptance')&&main?.innerText.includes('Không tải được danh sách nghiệm thu:'),emptyCreateScope:!!main?.querySelector('select[aria-label="Dự án khảo sát server"]')&&!!main?.querySelector('select[aria-label="Chọn tuyến server"]')&&main.innerText.includes('Chọn tuyến đã xác nhận từ máy chủ'),alertText:[...document.querySelectorAll('main [role=alert]')].map(e=>e.textContent?.slice(0,600)),tableRows:main?.querySelectorAll('tbody tr').length??0,loadingText:[...document.querySelectorAll('main [role=status],main .rg-skeleton')].map(e=>e.textContent?.slice(0,150)),state:location.pathname==='/login'?'login':main?.querySelector('[role=alert]')?'alert':main?.querySelector('h1,h2,h3,h4,[role=heading]')?'rendered':'heading_absent',api:api.length,duplicateApi:api.length-new Set(api.map(e=>e.name)).size,apiBytes:api.reduce((sum,e)=>sum+e.transferSize,0),scriptBytes:entries.filter(e=>e.initiatorType==='script').reduce((sum,e)=>sum+e.transferSize,0),lastApiMs:Math.round(Math.max(0,...api.map(e=>e.responseEnd))),apiTtfbMs:ms(api.map(e=>e.responseStart-e.requestStart)),apiBeforeSendMs:ms(api.map(e=>e.requestStart-e.startTime)),navigationTtfbMs:Math.round((nav?.responseStart??0)-(nav?.requestStart??0)),heapBytes:performance.memory?.usedJSHeapSize??null,firstHeadingMs:window.rgMetrics?.firstHeadingMs??null,cls:window.rgMetrics?.cls??null,longTaskCount:window.rgMetrics?.longTaskCount??null,longTaskTotalMs:window.rgMetrics?.longTaskTotalMs??null}
       }))
       if(Date.now()-started>=45000)row.measureTimeout=true
       if(false&&build==='current'&&pass===1&&row.state==='rendered'&&['dashboard','surveys','reports','risk-analytics','research-validation','notifications','audit-trail'].includes(route)) {
        await page.screenshot({path:resolve(output,role+'-'+route+'.jpg'),quality:48})
       }
      }catch(error){row.error=error.name;row.measureTimeout=String(error.message).includes('timeout');row.errorKind=String(error.message).match(/Connection closed|Target closed|Execution context was destroyed|Cannot read properties of undefined|Navigation timeout|Invalid URL/)?.[0]??null}
      finally{page.off('requestfailed',onFailed);page.off('request',onRequest);page.off('requestfinished',onFinish);page.off('requestfailed',onFinish);page.off('response',onResponse)}
      row.elapsed=Date.now()-started
      await write(row)
     }
    }
   }
  }catch(e){console.log(JSON.stringify({role,stage:'runner',error:e.name}))}
  finally{await context.close().catch(()=>undefined)}
 }
}finally{await browser.close()}
