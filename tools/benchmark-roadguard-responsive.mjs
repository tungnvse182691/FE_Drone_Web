import {puppeteer} from 'file:///C:/Users/Admin/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const rows=(await readFile('C:/Users/Admin/Downloads/ROADGUARD-TAI-KHOAN-UBUNTU.md','utf8')).split(/\r?\n/)
const out=resolve('artifacts/roadguard-r19-responsive')
await mkdir(out,{recursive:true})
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true})
const base='https://localhost:4216'
const result=[]
try {
for(const [role,i] of [['pm',8],['sup',6]]){
 const context=await browser.createBrowserContext()
 const page=await context.newPage()
 try {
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
 if(!login.ok())continue
 await page.waitForFunction(role=>location.pathname.startsWith('/'+role+'/'),{timeout:20000},role)
 const routes=role==='pm'?['risk-analytics','rpt-09']:['reports','rpt-09']
 for(const route of routes){
 const row={role,route,ready:false}
 const errors=[]
 const observe=r=>{if(r.status()>=400&&r.url().includes('/api/v1/'))errors.push({status:r.status(),route:new URL(r.url()).pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/ig,'{id}'),correlation:r.headers()['x-correlation-id']??null})}
 page.on('response',observe)
 try {
 await page.goto(base+'/'+role+'/'+route,{waitUntil:'domcontentloaded',timeout:15000})
 await page.waitForFunction(()=>document.querySelector('main h1,main h2'),{timeout:18000})
 if(route==='reports'||route==='risk-analytics'){
  await page.waitForFunction(()=>!!document.querySelector('canvas.maplibregl-canvas')||[...document.querySelectorAll('main [role=alert]')].some(e=>e.textContent.includes('Không tải')), {timeout:18000}).catch(()=>null)
 }
 if(route==='notifications')await page.waitForFunction(()=>!!document.querySelector('[data-testid=duty-panel] select option'),{timeout:15000}).catch(()=>null)
 if(route==='cases')await page.waitForFunction(()=>!document.body.innerText.includes('Đang tải hồ sơ'),{timeout:22000}).catch(()=>null)
 if(route==='rpt-09')await page.waitForFunction(()=>document.querySelector('main [role=status]')?.textContent.includes('Chưa có nguồn danh sách kết quả kiểm định'),{timeout:18000})
 await new Promise(r=>setTimeout(r,500))
 Object.assign(row,await page.evaluate(()=>({ready:!!document.querySelector('main h1,main h2')&&!location.pathname.includes('/login'),canvas:!!document.querySelector('canvas.maplibregl-canvas'),feed:document.querySelectorAll('[data-testid=notifications-hub] article').length,alerts:document.querySelectorAll('main [role=alert]').length,unavailableValidation:document.querySelector('main [role=status]')?.textContent.includes('Chưa có nguồn danh sách kết quả kiểm định')??false,api:performance.getEntriesByType('resource').filter(e=>e.name.includes('/api/v1/')).length})))
 for(const width of [1920,1366,390]){await page.setViewport({width,height:width===1366?768:1080});await new Promise(r=>setTimeout(r,150));const layout=await page.evaluate(()=>({viewport:innerWidth,pageWidth:document.documentElement.scrollWidth,overflow:document.documentElement.scrollWidth>innerWidth+1}));row.layouts??=[];row.layouts.push(layout);await page.screenshot({path:resolve(out,role+'-'+route+'-'+width+'.jpg'),quality:56,captureBeyondViewport:false})}await page.setViewport({width:390,height:844})
 const toggle = 'button[aria-controls=roadguard-navigation]'
 const nav = '#roadguard-navigation'
 await page.focus(toggle)
 await page.keyboard.press('Enter')
 await page.waitForSelector(nav + ' a[href]', {visible:true,timeout:3000})
 row.menu = await page.evaluate((selector) => ({visible:!!document.querySelector(selector)?.getClientRects().length, links:document.querySelectorAll(selector+' a[href]').length}),nav)
 await page.focus(nav+' a[href]')
 await page.keyboard.press('Escape')
 row.menu.escapeRestoresFocus = await page.evaluate(selector => document.activeElement?.matches(selector) && document.activeElement.getAttribute('aria-expanded')==='false',toggle)
 await page.click(toggle)
 await page.click(nav + ' a[href]')
 await page.waitForFunction(role => location.pathname === '/'+role+'/dashboard', {timeout:10000}, role)
 row.menu.navigationCloses = await page.evaluate(selector => document.querySelector(selector)?.getAttribute('aria-expanded')==='false', toggle)
 await page.setViewport({width:1920,height:1080})
 }catch(e){row.error=e.name;row.timeout=String(e.message).includes('timeout')}
 finally{page.off('response',observe)}
 row.httpErrors=errors
 result.push(row)
 console.log(JSON.stringify(row))
 await writeFile(resolve(out,'samples.json'),JSON.stringify(result,null,2))
 }
 }catch(e){console.log(JSON.stringify({role,error:e.name,timeout:String(e.message).includes('timeout')}))}
 finally{await context.close()}
}
}finally{await browser.close()}
