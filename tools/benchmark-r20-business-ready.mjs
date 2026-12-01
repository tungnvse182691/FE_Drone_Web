import {puppeteer} from 'file:///C:/Users/Admin/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js'
import { readFile, mkdir, appendFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const rows=(await readFile('C:/Users/Admin/Downloads/ROADGUARD-TAI-KHOAN-UBUNTU.md','utf8')).split(/\r?\n/)
const out=resolve('artifacts/roadguard-r20-business-ready')
await mkdir(out,{recursive:true})
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true})
const base='https://localhost:'+ (process.env.RG_R20_PORT || '4217')
let stage = 'login'

try {
 const role=process.env.RG_R20_ROLE || 'sup'
 if (!['pm','sup'].includes(role)) throw Error('Unsupported benchmark role')
 const i=role==='sup'?6:8
 const mode=process.env.RG_R20_MODE || 'document'
 if (!['document','cold','f5','warm'].includes(mode)) throw Error('Unsupported benchmark mode')
 const context=await browser.createBrowserContext()
 const page=await context.newPage()
 await page.setViewport({width:1920,height:1080})
 const fields=rows[i].split('|').map(s=>s.trim().replace(/^\x60|\x60$/g,''))
 await page.goto(base+'/login',{waitUntil:'domcontentloaded',timeout:20000})
 await page.waitForSelector('input[type=email]',{timeout:25000})
 await page.type('input[type=email]',fields[3])
 await page.type('input[type=password]',fields[4])
 const response=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/auth/web/login'),{timeout:25000})
 await page.click('button[type=submit]')
 const login=await response
 console.log(JSON.stringify({role,login:login.status()}))
 if(!login.ok())throw Error("WebSession login failed")
 await page.waitForFunction(role=>location.pathname.startsWith('/'+role+'/'),{timeout:20000},role)

 const projects = await page.evaluate(async () => {
   const response = await fetch('/api/v1/projects')
   if (!response.ok) throw Error('Project catalog HTTP '+response.status)
   return (await response.json()).items.map(row => ({id:row.projectId,name:row.name}))
 })
 await page.evaluateOnNewDocument(names => {
   let started=0
   let target=location.pathname
   window.rgBusiness={readyMs:null,dataRows:0}
   window.startBusinessNavigation=path=>{
     started=performance.now()
     target=path
     window.rgBusiness={readyMs:null,dataRows:0}
   }
   const observe = () => {
     const result=window.rgBusiness
     if (location.pathname!==target) return
     if (result.readyMs !== null) return
     const main = document.querySelector('main')
     if (!main) return
     const visible = node => !!node.getClientRects().length
     if (location.pathname.endsWith('/projects')) {
       const visibleProjects = [...main.querySelectorAll('h3')].filter(el => visible(el) && names.includes(el.textContent.trim()))
       if (!visibleProjects.length) return
       result.dataRows = visibleProjects.length
     } else if (location.pathname.endsWith('/proposals')) {
       const loading = [...main.querySelectorAll('[role=status]')].some(el => el.textContent.includes('Đang đọc gói và trạng thái hạng mục'))
       const proposals = [...main.querySelectorAll('tbody tr td:first-child [title]')].filter(visible)
       if (loading || !proposals.length) return
       result.dataRows = proposals.length
     } else return
     result.readyMs = performance.now()-started
   }
   new MutationObserver(observe).observe(document,{childList:true,subtree:true,characterData:true})
 }, projects.map(x=>x.name))
 const routes = process.env.RG_R20_ROUTE ? [process.env.RG_R20_ROUTE] : ['projects','proposals']
 for (const route of routes) {
   if (!['projects','proposals'].includes(route)) throw Error('No business-ready marker for route '+route)
   stage = route
   const path='/'+role+'/'+route
   const row = {role,route,mode,origin:base,date:new Date().toISOString(),http:[],timeouts:[],gets:0,itemPlanningGets:0}
   const waitReady = () => page.waitForFunction(()=>Number.isFinite(window.rgBusiness?.readyMs),{timeout:75000})
   await page.setCacheEnabled(mode!=='cold')
   if (mode==='f5'||mode==='warm') {
     await page.goto(base+path,{waitUntil:'domcontentloaded'})
     await waitReady()
     if (mode==='warm') {
       await page.goto(base+'/'+role+'/dashboard',{waitUntil:'domcontentloaded'})
       await page.waitForSelector('a[href="'+path+'"]',{visible:true})
     }
   }
   const responses=[]
   const onRequest = request => {
     const path = new URL(request.url()).pathname
     if (request.method() !== 'GET' || !path.startsWith('/api/v1/')) return
     row.gets++
     if (/\/repair-packages\/[^/]+\/items\/[^/]+\/planning$/.test(path)) row.itemPlanningGets++
   }
   const onResponse = response => {
     const path=new URL(response.url()).pathname
     if(!path.includes('/api/v1/') || response.status()<400 || response.request().method()!=='GET') return
     responses.push((async()=>{
       const body=await response.json().catch(()=>null)
       row.http.push({path,status:response.status(),code:body?.code??null,correlation:response.headers()['x-correlation-id']??null})
     })())
   }
   const onFailure=request=>{
     const path=new URL(request.url()).pathname
     if(path.includes('/api/v1/')&&request.method()==='GET')row.timeouts.push({path,error:request.failure()?.errorText})
   }
   page.on('response',onResponse)
   page.on('request',onRequest)
   page.on('requestfailed',onFailure)
   try {
     if (mode==='warm') {
       await page.evaluate(target=>{
         window.startBusinessNavigation(target)
         document.querySelector('a[href="'+target+'"]')?.click()
       },path)
     } else {
       const response=mode==='f5'
         ? await page.reload({waitUntil:'domcontentloaded'})
         : await page.goto(base+path,{waitUntil:'domcontentloaded'})
       row.documentStatus=response.status()
     }
     await waitReady().catch(()=>{})
     row.result=await page.evaluate(()=>window.rgBusiness)
     row.alerts=await page.evaluate(()=>[...document.querySelectorAll('main [role=alert]')].map(el=>el.textContent.slice(0,250)))
   } finally {
     page.off('response',onResponse)
     page.off('request',onRequest)
     page.off('requestfailed',onFailure)
   }
   await Promise.allSettled(responses)
   await appendFile(resolve(out,'samples.jsonl'),JSON.stringify(row)+'\n')
   console.log(JSON.stringify({route,origin:base,ready:row.result?.readyMs,rows:row.result?.dataRows,http:row.http.length,failed:row.timeouts.length,gets:row.gets,itemPlanningGets:row.itemPlanningGets}))
 }
} catch (error) {
  const failure = { origin:base, stage, date:new Date().toISOString(), error:error.message }
  await appendFile(resolve(out,'runner-errors.jsonl'),JSON.stringify(failure)+'\n')
  console.error(JSON.stringify(failure))
  process.exitCode = 1
} finally { await browser.close() }
