import {puppeteer} from 'file:///C:/Users/Admin/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js'
import { readFile, mkdir, appendFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const rows=(await readFile('C:/Users/Admin/Downloads/ROADGUARD-TAI-KHOAN-UBUNTU.md','utf8')).split(/\r?\n/)
const out=resolve('artifacts/roadguard-ai-perf')
await mkdir(out,{recursive:true})
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true})
const base='https://localhost:'+ (process.env.RG_R20_PORT || '4220')
const playbackWindowMs = Number(process.env.RG_AI_PLAYBACK_WINDOW_MS || 0)
let stage = 'login'

try {
 const role='pm',i=8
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

 stage = 'ai-review'
 const route='/pm/drone-mission/d40770e0-0008-420c-b949-9d93cf5bd1a4?dataset=0b8d08b7-c008-446c-943d-adedb6ceb9b9&work=3825f8e3-e730-4408-bfc5-4d72ac837c42&job=61da5352-d1f5-40f0-a884-57a919596863'
 const tail='fc2d9446-2d5d-5811-a29b-fe25d3db8c81'
 const requests=[]
 const row={origin:base, measuredAt:new Date().toISOString(), route, tail, tailReadyMs:null, playback:null, seek:null, gps:null}
 if (process.env.RG_AI_BUILD) row.build = process.env.RG_AI_BUILD
 const save=async()=>appendFile(resolve(out,'ui-acceptance.jsonl'),JSON.stringify(row)+'\n')
 page.on('request',r=>{ const path=new URL(r.url()).pathname;if(r.method()==='GET'&&path.startsWith('/api/v1/'))requests.push(path) })
 try {
   await page.goto(base+route+'&det='+tail,{waitUntil:'domcontentloaded'})
   await page.waitForFunction(id=>!![...document.querySelectorAll('a[href]')].find(a=>a.href.includes('/defects/'+id+'/verify-a')),{timeout:25000},tail)
   row.tailReadyMs=await page.evaluate(()=>performance.now())
   row.tailPrioritized=requests.find(path=>path.includes('/ai-candidates/'))?.endsWith('/'+tail)??false
   row.pinnedBeforeFullList=await page.evaluate(()=>!!document.querySelector('aside[aria-label="Phát hiện đang chọn"]'))
   await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2,{timeout:30000})
   await page.evaluate(()=>{
     const v=document.querySelector('video')
     v.muted=true
     window.rgVideo={playing:false,presented:false,seeked:false,mediaTime:null}
     v.addEventListener('playing',()=>window.rgVideo.playing=true,{once:true})
     v.addEventListener('seeked',()=>window.rgVideo.seeked=true,{once:true})
     v.requestVideoFrameCallback((_,frame)=>{window.rgVideo.presented=true;window.rgVideo.mediaTime=frame.mediaTime})
   })
   await page.click('button[title="Phát"]')
   await page.waitForFunction(()=>window.rgVideo.playing&&window.rgVideo.presented,{timeout:35000})
   row.playback=await page.evaluate(()=>window.rgVideo)
   if (playbackWindowMs > 0) {
     row.playbackWindow = await page.evaluate(async duration => {
       const video = document.querySelector('video')
       const start = performance.now()
       const startTime = video.currentTime
       const before = video.getVideoPlaybackQuality()
       let waitingSince = video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA && !video.paused ? start : null
       let waitCount = waitingSince === null ? 0 : 1
       let waitMs = 0
       let interrupted = false
       const waiting = () => {
         if (waitingSince !== null || video.paused || video.seeking) return
         waitingSince = performance.now()
         waitCount++
       }
       const playing = () => {
         if (waitingSince === null) return
         waitMs += performance.now() - waitingSince
         waitingSince = null
       }
       const interrupt = () => { interrupted = true; playing() }
       video.addEventListener('waiting', waiting)
       video.addEventListener('playing', playing)
       video.addEventListener('pause', interrupt)
       video.addEventListener('error', interrupt)
       try {
         await new Promise(resolve => setTimeout(resolve, duration))
         playing()
         const after = video.getVideoPlaybackQuality()
         return {
           windowMs: Math.round(performance.now() - start), mediaAdvancedMs: Math.round((video.currentTime - startTime) * 1000),
           waitingEvents: waitCount, waitingMs: Math.round(waitMs),
           frames: after.totalVideoFrames - before.totalVideoFrames, dropped: after.droppedVideoFrames - before.droppedVideoFrames,
           interrupted: interrupted || video.paused || video.seeking || !video.isConnected,
         }
       } finally {
         video.removeEventListener('waiting', waiting)
         video.removeEventListener('playing', playing)
         video.removeEventListener('pause', interrupt)
         video.removeEventListener('error', interrupt)
       }
     }, playbackWindowMs)
   }
   await page.evaluate(()=>window.rgVideo.seeked=false)
   await page.click('button[title="Tiến 5 giây"]')
   await page.waitForFunction(()=>window.rgVideo.seeked,{timeout:30000})
   row.seek=await page.evaluate(()=>document.querySelector('video').currentTime)
   const candidate='42288eb7-5bc8-53be-9f0d-0287bbc81a01'
   const card='[data-detection-id="'+candidate+'"]'
   await page.waitForSelector(card,{timeout:10000})
   await page.click(card)
   await page.waitForFunction(s=>document.querySelector(s)?.textContent.includes('GPS drone'),{timeout:25000},card)
   row.gps=await page.$eval(card,el=>[...el.querySelectorAll('p')].find(p=>p.textContent.includes('GPS drone'))?.textContent??null)
   if (!playbackWindowMs) await page.screenshot({path:resolve(out,'pm-review-ui.jpg'),quality:60})
 } catch(error) { row.error=error.message;process.exitCode=1 }
 row.candidateGets=requests.filter(path=>path.includes('/ai-candidates/')).length
 await save()
 console.log(JSON.stringify(row))
} catch(error) { console.error(error.message);process.exitCode=1 } finally { await browser.close() }
