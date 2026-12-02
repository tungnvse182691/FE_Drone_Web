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
 if (routes.some(route => !['dashboard','projects','proposals','audit-trail','notifications','surveys',riskRoute].includes(route))) {
   throw Error('No business-ready marker for ' + routes.join(','))
 }
 if (mode === 'warm' && routes.includes('dashboard')) throw Error('Use a different origin route for warm Dashboard navigation')
 const context=await browser.createBrowserContext()
 const page=await context.newPage()
 await page.setViewport({width:1920,height:1080})
 const profile = process.env.RG_R20_PROFILE === '1'
 if (profile) await page.evaluateOnNewDocument(() => {
   let start = 0
   let rendererCount = 0
   let shiftWindow = { first: -Infinity, last: -Infinity, value: 0 }
   const supported = PerformanceObserver.supportedEntryTypes
   window.resetR20Profile = from => {
     start = from
     shiftWindow = { first: -Infinity, last: -Infinity, value: 0 }
     window.rgProfile = {
       commits: 0,
       sampledPeakHeapBytes: null,
       cls: supported.includes('layout-shift') ? 0 : null,
       longTaskCount: supported.includes('longtask') ? 0 : null,
       longTaskMs: supported.includes('longtask') ? 0 : null,
     }
   }
   window.resetR20Profile(0)
   window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
     supportsFiber: true,
     inject: () => ++rendererCount,
     onCommitFiberRoot: () => { window.rgProfile.commits++ },
     onCommitFiberUnmount: () => {},
   }
   window.sampleR20Profile = () => {
     const result = window.rgProfile
     const heap = performance.memory?.usedJSHeapSize
     if (Number.isFinite(heap)) result.sampledPeakHeapBytes = Math.max(result.sampledPeakHeapBytes ?? 0, heap)
     return { ...result, commits: rendererCount ? result.commits : null, observedMs: performance.now() - start }
   }
   setInterval(window.sampleR20Profile, 200)
   if (supported.includes('longtask')) new PerformanceObserver(list => {
     for (const entry of list.getEntries()) {
       if (entry.startTime < start) continue
       window.rgProfile.longTaskCount++
       window.rgProfile.longTaskMs += entry.duration
     }
   }).observe({ type: 'longtask' })
   if (supported.includes('layout-shift')) new PerformanceObserver(list => {
     for (const entry of list.getEntries()) {
       const at = entry.startTime
       if (at < start || entry.hadRecentInput) continue
       if (at - shiftWindow.last >= 1000 || at - shiftWindow.first >= 5000) {
         shiftWindow = { first: at, last: at, value: 0 }
       }
       shiftWindow.last = at
       shiftWindow.value += entry.value
       window.rgProfile.cls = Math.max(window.rgProfile.cls, shiftWindow.value)
     }
   }).observe({ type: 'layout-shift' })
 })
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
 const inspectGeometry = process.env.RG_R20_GIS === '1'
 if (inspectGeometry && !selectedProject) throw Error('GIS inspection requires a project selection')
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
     window.resetR20Profile?.(started)
   }
   const observe = () => {
     const result=window.rgBusiness
     if (location.pathname!==target) return
     const main = document.querySelector('main')
     if (!main) return
     const visible = node => !!node.getClientRects().length
     if (location.pathname.endsWith('/surveys')) {
       const calendar = main.querySelector('[aria-label="Lịch theo giờ"]')
       const summary = [...main.querySelectorAll('span')].find(el =>
         /^Hiển thị (?:\d+ mục sau gom nhóm · )?\d+ \/ \d+ hồ sơ (?:kế hoạch và nhiệm vụ|khảo sát)$/.test(el.textContent.trim()))
       if (!calendar || !summary || !visible(calendar) || !visible(summary)) return
       const records = Number(summary.textContent.match(/\/ (\d+) hồ sơ/)[1])
       if (result.readyMs === null) {
         result.readyMs = performance.now() - started
         result.dataRows = records
         result.calendarEntries = calendar.querySelectorAll('button[aria-label]').length
         result.state = records ? 'data' : 'empty'
       }
       const projectFilter = main.querySelector('select[title="Lọc danh mục đợt bay theo tuyến đường"]:enabled')
       const previous = main.querySelector('button[aria-label="Khoảng trước"]:enabled')
       const next = main.querySelector('button[aria-label="Khoảng sau"]:enabled')
       if (result.functionalMs == null && projectFilter && previous && next && [projectFilter, previous, next].every(visible)) {
         result.functionalMs = performance.now() - started
         result.fullReadyMs = result.functionalMs
       }
       return
     }
     if (location.pathname.endsWith('/notifications')) {
       const inbox = main.querySelector('section[aria-label="Thông báo đã nhận"]')
       if (!inbox) return
       const entries = [...inbox.querySelectorAll('article')].filter(visible)
       if (entries.length) {
         if (result.readyMs === null) {
           result.readyMs = performance.now()-started
           result.dataRows = entries.length
           result.state = 'data'
         }
         const filter = main.querySelector('input[aria-label="Tìm trong thông báo đã tải"]')
         const priority = main.querySelector('select[aria-label="Lọc theo ưu tiên"]')
         if (result.functionalMs == null && filter && priority && !filter.disabled && !priority.disabled &&
             [...entries[0].querySelectorAll('button[aria-expanded]')].some(button => visible(button) && !button.disabled)) {
           result.functionalMs = performance.now()-started
         }
       } else if (result.readyMs === null && [...inbox.querySelectorAll('p')].some(p =>
         visible(p) && p.textContent.trim() === 'Chưa có thông báo phù hợp.')) {
         result.readyMs = performance.now()-started
         result.state = 'empty'
       }
       return
     }
     if (location.pathname.endsWith('/dashboard')) {
       const isPM = target.startsWith('/pm/')
       const metrics = [...main.querySelectorAll(isPM ? '.pm-dashboard .pm-kpi-value' : '.font-sansation.text-3xl.text-slate-900.tracking-tight')]
         .filter(visible)
       const values = metrics.map(el => el.textContent.trim())
       const numeric = values.filter(value => /^\d[\d.,\s]*$/.test(value)).length
       if (result.readyMs === null && numeric) {
         result.readyMs = performance.now()-started
         result.dataRows = numeric
         result.state = numeric === values.length ? 'metrics' : 'partial-metrics'
       }
       const expected = isPM ? 4 : 3
       if (result.kpisSettledMs == null && values.length === expected && values.every(value => value === '—' || /^\d[\d.,\s]*$/.test(value))) {
         result.kpisSettledMs = performance.now()-started
         result.kpiValues = values
         if (numeric === expected) result.allKpisMs = result.kpisSettledMs
       }
       return
     }
     if (result.readyMs !== null) return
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
   new MutationObserver(observe).observe(document,{childList:true,subtree:true,characterData:true,attributeFilter:['disabled']})
 }, projects, riskRoute)
 for (const route of routes) {
   stage = route
   const path='/'+role+'/'+route
   const row = {role,route,mode,origin:base,date:new Date().toISOString(),http:[],timeouts:[],gets:0,itemPlanningGets:0}
   if (process.env.RG_R20_PAIR) row.pair = process.env.RG_R20_PAIR
   const trace = new Map()
   const measureRequests = process.env.RG_R20_TRACE === '1'
   const waitReady = () => page.waitForFunction(route => {
     const result = window.rgBusiness
     if (route === 'dashboard') return Number.isFinite(result?.kpisSettledMs)
     return Number.isFinite(result?.readyMs) &&
       (route !== 'surveys' || Number.isFinite(result.fullReadyMs)) &&
       (route !== 'notifications' || result.state === 'empty' || Number.isFinite(result.functionalMs))
   }, {timeout:75000}, route)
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
       entry.correlation = response.headers()['x-correlation-id'] ?? null
       if (timing?.receiveHeadersStart >= 0 && timing.sendStart >= 0) {
         entry.sendDelayMs = Math.round(timing.sendStart)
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
     if (profile) row.profile = await page.evaluate(() => window.sampleR20Profile())
     if (route === riskRoute && selectedProject && Number.isFinite(row.result?.readyMs)) {
       if (inspectGeometry) {
         await page.evaluate(async () => {
           const url = performance.getEntriesByType('resource').find(entry => /\/assets\/maplibre-[^/]+\.js$/.test(entry.name) && !entry.name.includes('-worker-'))?.name
           if (!url) throw Error('MapLibre production module was not loaded')
           const module = await import(url)
           const MapLibre = Object.values(module).find(value => typeof value === 'function' &&
             typeof value.prototype?.queryRenderedFeatures === 'function' && typeof value.prototype?.fitBounds === 'function')
           if (!MapLibre) throw Error('MapLibre class was not exported')
           const addLayer = MapLibre.prototype.addLayer
           MapLibre.prototype.addLayer = function (layer, ...args) {
             const result = addLayer.call(this, layer, ...args)
             if (layer.id === 'risk-segments-line') window.rgSegmentsMap = this
             return result
           }
           const fitBounds = MapLibre.prototype.fitBounds
           MapLibre.prototype.fitBounds = function (...args) {
             if (this.getContainer().closest('main')) window.rgSegmentsMap = this
             return fitBounds.apply(this, args)
           }
         })
       }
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
           result.focusableSegmentRows = rows.filter(tr =>
             tr.querySelector('button[title="Phóng to toàn bộ đoạn trên bản đồ"]:enabled')).length
         }
         return [result.kpiMs, result.mapCanvasMs, result.segmentMs].every(Number.isFinite)
       }, { timeout: 60000 }).catch(() => {})
       row.selection = await page.evaluate(() => window.rgSelected)
       row.selection.kpiServerCards = await summary
       if (row.selection.kpiCards !== row.selection.kpiServerCards) row.selection.kpiMs = null
       row.selection.projectCode = selectedCode
       row.selection.gets = row.gets - getsBeforeSelection
       if (inspectGeometry) {
         if (row.selection.focusableSegmentRows === 0) row.selection.focus = { unavailable: 'No segment row has an enabled map focus control' }
         const layers = page.waitForFunction(expectSegments => {
           const map = window.rgSegmentsMap
           if (!map?.getLayer('project-mainline-layer')) return false
           const lineCount = map.queryRenderedFeatures({ layers: ['project-mainline-layer'] }).length
           if (!expectSegments) return lineCount ? { lineCount, segmentCount: 0, readyMs: performance.now() - window.rgSelected.start } : false
           if (!map.getLayer('risk-segments-line')) return false
           const segmentCount = new Set(map.queryRenderedFeatures({ layers: ['risk-segments-line'] })
             .map(feature => feature.properties.id).filter(Boolean)).size
           return segmentCount && lineCount ? { lineCount, segmentCount, readyMs: performance.now() - window.rgSelected.start } : false
         }, { timeout: 15000 }, Boolean(row.selection.focusableSegmentRows)).then(result => result.jsonValue()).catch(async error => {
           const autoFitCaptured = await page.evaluate(() => Boolean(window.rgSegmentsMap))
           if (!autoFitCaptured) {
             const fit = await page.$('main button[title="Xem toàn bộ tim tuyến"]:enabled')
             await fit?.click()
             await fit?.dispose()
           }
           return { error: error.message, autoFitCaptured, ...(await page.evaluate(() => {
             const map = window.rgSegmentsMap
             if (!map) return { capturedMap: false }
             const layers = ['project-mainline-layer', 'risk-segments-line']
             return {
               capturedMap: true,
               zoom: map.getZoom(),
               styleLoaded: map.isStyleLoaded(),
               canvas: { width: map.getCanvas().clientWidth, height: map.getCanvas().clientHeight },
               layers: layers.map(id => ({
                 id, exists: Boolean(map.getLayer(id)),
                 rendered: map.getLayer(id) ? map.queryRenderedFeatures({ layers: [id] }).length : null,
               })),
             }
           })) }
         })
         row.selection.layers = await layers
         const canMeasureFocus = row.selection.focusableSegmentRows > 0 &&
           await page.evaluate(() => Boolean(window.rgSegmentsMap?.getLayer('risk-segments-selected')))
         if (canMeasureFocus) {
           await page.evaluate(() => {
             const map = window.rgSegmentsMap
             window.rgFocus = { uploads: { 'project-mainline': 0, 'risk-segments': 0 } }
             for (const sourceId of Object.keys(window.rgFocus.uploads)) {
               const source = map.getSource(sourceId)
               const setData = source.setData
               source.setData = function (...args) {
                 window.rgFocus.uploads[sourceId]++
                 return setData.apply(this, args)
               }
             }
             document.querySelector('main button[title="Phóng to toàn bộ đoạn trên bản đồ"]')
               .addEventListener('click', () => { window.rgFocus.start = performance.now() }, { capture: true, once: true })
           })
           await page.click('main button[title="Phóng to toàn bộ đoạn trên bản đồ"]')
           await page.waitForFunction(() => {
             const map = window.rgSegmentsMap
             const segmentId = map.getFilter('risk-segments-selected')?.[2]
             const highlighted = segmentId && map.queryRenderedFeatures({layers: ['risk-segments-selected']})
               .some(feature => feature.properties.id === segmentId)
             if (highlighted && !Number.isFinite(window.rgFocus.highlightMs)) window.rgFocus.highlightMs = performance.now() - window.rgFocus.start
             return highlighted && !map.isMoving()
           }, { timeout: 20000 }).catch(() => {})
           row.selection.focus = await page.evaluate(() => ({
             highlightMs: window.rgFocus.highlightMs ?? null,
             uploads: window.rgFocus.uploads,
             moving: window.rgSegmentsMap.isMoving(),
             zoom: window.rgSegmentsMap.getZoom(),
           }))
         }
       }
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
