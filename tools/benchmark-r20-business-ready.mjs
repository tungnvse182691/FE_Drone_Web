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
 const routes = process.env.RG_R20_ROUTE ? [process.env.RG_R20_ROUTE] : ['projects','proposals']
 const riskRoute = role === 'sup' ? 'reports' : 'risk-analytics'
 if (routes.some(route => !['projects','proposals','audit-trail',riskRoute].includes(route))) {
   throw Error('No business-ready marker for ' + routes.join(','))
 }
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

 const projects = routes.some(route => route === 'projects' || route === riskRoute) ? await page.evaluate(async () => {
   const response = await fetch('/api/v1/projects')
   if (!response.ok) throw Error('Project catalog HTTP '+response.status)
   return (await response.json()).items.map(row => ({id:row.projectId,name:row.name,code:row.projectCode}))
 }) : []
 const selectedCode = process.env.RG_R20_PROJECT_CODE
 const selectedProject = selectedCode && projects.find(project => project.code === selectedCode)
 if (selectedCode && (!routes.includes(riskRoute) || !selectedProject)) throw Error('Select a project in the report route and current scope')
 await page.evaluateOnNewDocument((projects, riskRoute) => {
   const names = new Set(projects.map(project => project.name))
   const ids = new Set(projects.map(project => project.id))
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
       const visibleProjects = [...main.querySelectorAll('h3')].filter(el => visible(el) && names.has(el.textContent.trim()))
       if (!visibleProjects.length) return
       result.dataRows = visibleProjects.length
     } else if (location.pathname.endsWith('/proposals')) {
       const loading = [...main.querySelectorAll('[role=status]')].some(el => el.textContent.includes('Đang đọc gói và trạng thái hạng mục'))
       const proposals = [...main.querySelectorAll('tbody tr td:first-child [title]')].filter(visible)
       if (loading || !proposals.length) return
       result.dataRows = proposals.length
     } else if (location.pathname.endsWith('/audit-trail')) {
       const audit = main.querySelector('[data-testid="audit-trail"]')
       if (!audit) return
       const rows = [...audit.querySelectorAll('tbody tr')].filter(row => visible(row) && row.querySelector('button[aria-pressed]'))
       const status = [...audit.querySelectorAll('[role=status], .rg-empty p, .rg-skeleton + p')].filter(visible).map(el => el.textContent.trim())
       if (status.some(text => text.startsWith('Đang tải'))) return
       if (rows.length) {
         result.dataRows = rows.length
         result.state = status.some(text => text.includes('Nguồn lịch sử chưa đầy đủ')) ? 'partial' : 'data'
       } else if (status.some(text => text.includes('Máy chủ chưa trả sự kiện nào'))) result.state = 'empty'
       else if (status.some(text => text.includes('Nguồn lịch sử chưa khả dụng'))) result.state = 'unavailable'
       else return
     } else if (location.pathname.endsWith('/'+riskRoute)) {
       const options = [...main.querySelectorAll('select')].filter(visible).flatMap(select => [...select.options])
       result.dataRows = new Set(options.map(option => option.value).filter(id => ids.has(id))).size
       if (!result.dataRows) return
       result.state = 'project-options'
     } else return
     result.readyMs = performance.now()-started
   }
   new MutationObserver(observe).observe(document,{childList:true,subtree:true,characterData:true})
 }, projects, riskRoute)
 for (const route of routes) {
   stage = route
   const path='/'+role+'/'+route
   const row = {role,route,mode,origin:base,date:new Date().toISOString(),http:[],timeouts:[],gets:0,itemPlanningGets:0}
   if (process.env.RG_R20_PAIR) row.pair = process.env.RG_R20_PAIR
   const trace = new Map()
   const measureRequests = process.env.RG_R20_TRACE === '1'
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
   const started = performance.now()
   const onRequest = request => {
     const path = new URL(request.url()).pathname
     if (request.method() !== 'GET' || !path.startsWith('/api/v1/')) return
     row.gets++
     if (/\/repair-packages\/[^/]+\/items\/[^/]+\/planning$/.test(path)) row.itemPlanningGets++
     if (measureRequests) trace.set(request, { path, startMs: Math.round(performance.now() - started) })
   }
   const onResponse = response => {
     const path=new URL(response.url()).pathname
     const entry = trace.get(response.request())
     if (entry) {
       const timing = response.timing()
       entry.status = response.status()
       entry.headersMs = Math.round(performance.now() - started)
       if (timing?.receiveHeadersStart >= 0 && timing.sendStart >= 0) {
         entry.ttfbMs = Math.round(timing.receiveHeadersStart - timing.sendStart)
       }
     }
     if(!path.includes('/api/v1/') || response.status()<400 || response.request().method()!=='GET') return
     responses.push((async()=>{
       const body=await response.json().catch(()=>null)
       row.http.push({path,status:response.status(),code:body?.code??null,correlation:response.headers()['x-correlation-id']??null})
     })())
   }
   const onFailure=request=>{
     const path=new URL(request.url()).pathname
     if(path.includes('/api/v1/')&&request.method()==='GET')row.timeouts.push({path,error:request.failure()?.errorText})
     const entry = trace.get(request)
     if (entry) {
       entry.failedMs = Math.round(performance.now() - started)
       entry.error = request.failure()?.errorText
     }
   }
   const onFinished = request => {
     const entry = trace.get(request)
     if (entry) entry.endMs = Math.round(performance.now() - started)
   }
   page.on('response',onResponse)
   page.on('request',onRequest)
   page.on('requestfailed',onFailure)
   page.on('requestfinished',onFinished)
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
     if (route === riskRoute && selectedProject && Number.isFinite(row.result?.readyMs)) {
       const getsBeforeSelection = row.gets
       const summaryPath = '/api/v1/projects/' + selectedProject.id + '/reports/summary'
       const summary = page.waitForResponse(response => new URL(response.url()).pathname === summaryPath,
         { timeout: 20000 }).then(async response => {
         if (!response.ok()) return null
         const body = await response.json()
         const codes = ['surveyTasksByStatus', 'baselineCoverageByBand', 'reportsReceived', 'casesByStatus', 'defectsByStatus']
         return Array.isArray(body.metrics) ? body.metrics.filter(metric => codes.includes(metric.code)).length : null
       }).catch(() => null)
       await page.evaluate(id => {
         const select = [...document.querySelectorAll('main select')].find(el =>
           el.options[0]?.value === 'ALL' && [...el.options].some(option => option.value === id))
         if (!select || select.value === id) throw Error('Expected a change from all projects to the target project')
         window.rgSelected = { start: performance.now(), kpiMs: null, mapCanvasMs: null, segmentMs: null }
         select.value = id
         select.dispatchEvent(new Event('change', { bubbles: true }))
       }, selectedProject.id)
       await page.waitForFunction(() => {
         const result = window.rgSelected
         const now = () => performance.now() - result.start
         const visible = node => node?.getClientRects().length && getComputedStyle(node).visibility === 'visible'
         const heading = [...document.querySelectorAll('main h2')].find(el =>
           el.textContent.trim() === 'Bộ lọc phạm vi dữ liệu báo cáo & KPI')
         const report = heading?.closest('section')
         if (result.kpiMs === null && report) {
           const grid = report.querySelector('[data-testid="reporting-metric-cards"]')
           const received = [...report.querySelectorAll('span')].some(el => el.textContent.trim().startsWith('Đọc lúc '))
           const cards = [...(grid ?? (received ? report : null))?.querySelectorAll('article') ?? []].filter(visible)
           const empty = [...report.querySelectorAll('p')].some(el =>
             visible(el) && el.textContent.trim() === 'Không có chỉ số tổng quan trong phạm vi này.')
           if (cards.length || empty) {
             result.kpiMs = now()
             result.kpiCards = cards.length
             result.kpiState = empty ? 'empty' : 'data'
           }
         }
         if (result.mapCanvasMs === null && visible(document.querySelector('main canvas.maplibregl-canvas'))) result.mapCanvasMs = now()
         const segments = [...document.querySelectorAll('main h3')].find(el => el.textContent.trim().startsWith('Danh sách phân đoạn kỹ thuật'))
         const table = segments?.closest('.shadow-2xs')?.querySelector('table')
         const rows = [...(table?.querySelectorAll('tbody tr') ?? [])].filter(tr => visible(tr) && tr.querySelector('button'))
         if (result.segmentMs === null && rows.length) {
           result.segmentMs = now()
           result.segmentRows = rows.length
         }
         return [result.kpiMs, result.mapCanvasMs, result.segmentMs].every(Number.isFinite)
       }, { timeout: 60000 }).catch(() => {})
       row.selection = await page.evaluate(() => window.rgSelected)
       row.selection.kpiServerCards = await summary
       if (row.selection.kpiCards !== row.selection.kpiServerCards) row.selection.kpiMs = null
       row.selection.projectCode = selectedCode
       row.selection.gets = row.gets - getsBeforeSelection
     }
     row.alerts=await page.evaluate(()=>[...document.querySelectorAll('main [role=alert]')].map(el=>el.textContent.slice(0,250)))
   } finally {
     page.off('response',onResponse)
     page.off('request',onRequest)
     page.off('requestfailed',onFailure)
     page.off('requestfinished',onFinished)
   }
   await Promise.allSettled(responses)
   if (measureRequests) {
     row.browser = await browser.version()
     row.build = process.env.RG_R20_BUILD || null
     row.getTrace = Array.from(trace.values())
   }
   await appendFile(resolve(out,'samples.jsonl'),JSON.stringify(row)+'\n')
   console.log(JSON.stringify({route,origin:base,ready:row.result?.readyMs,rows:row.result?.dataRows,selection:row.selection,http:row.http.length,failed:row.timeouts.length,gets:row.gets,itemPlanningGets:row.itemPlanningGets}))
 }
} catch (error) {
  const failure = { origin:base, stage, date:new Date().toISOString(), error:error.message,
    pair:process.env.RG_R20_PAIR, role:process.env.RG_R20_ROLE, route:process.env.RG_R20_ROUTE, mode:process.env.RG_R20_MODE }
  await appendFile(resolve(out,'runner-errors.jsonl'),JSON.stringify(failure)+'\n')
  console.error(JSON.stringify(failure))
  process.exitCode = 1
} finally { await browser.close() }
