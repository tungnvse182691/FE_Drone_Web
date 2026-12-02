import {puppeteer} from 'file:///C:/Users/Admin/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js'
import { readFile, mkdir, appendFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const rows=(await readFile('C:/Users/Admin/Downloads/ROADGUARD-TAI-KHOAN-UBUNTU.md','utf8')).split(/\r?\n/)
const out=resolve('artifacts/roadguard-ai-perf')
await mkdir(out,{recursive:true})
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true})
const base='https://localhost:'+ (process.env.RG_R20_PORT || '4220')
const playbackWindowMs = Number(process.env.RG_AI_PLAYBACK_WINDOW_MS || 0)
const measureFixedSeek = process.env.RG_AI_FIXED_SEEK === '1'
let stage = 'login'

try {
 const role='pm',i=8
 const context=await browser.createBrowserContext()
 const page=await context.newPage()
 await page.setViewport({width:1920,height:1080})
 if (playbackWindowMs > 0) {
   await page.evaluateOnNewDocument(() => {
     let renderer = 0
     window.rgPlaybackMetrics = { commits: 0, longTasks: [] }
     window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
       supportsFiber: true,
       inject: () => ++renderer,
       onCommitFiberRoot: () => { window.rgPlaybackMetrics.commits++ },
       onCommitFiberUnmount: () => {},
     }
     new PerformanceObserver(list => {
       window.rgPlaybackMetrics.longTasks.push(...list.getEntries().map(task => task.duration))
     }).observe({ type: 'longtask' })
   })
 }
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
 const mediaRequests = new Map()
 const decoderProperties = new Map()
 const cdp = measureFixedSeek || playbackWindowMs > 0 ? await page.createCDPSession() : null
 if (playbackWindowMs > 0) {
   const names = new Set(['kVideoDecoderName', 'kIsPlatformVideoDecoder', 'kVideoTracks', 'kResolution'])
   cdp.on('Media.playerPropertiesChanged', ({ playerId, properties }) => {
     for (const { name, value } of properties) {
       if (!names.has(name)) continue
       if (!decoderProperties.has(playerId)) decoderProperties.set(playerId, {})
       decoderProperties.get(playerId)[name] = value
     }
   })
   await cdp.send('Media.enable')
 }
 if (measureFixedSeek) {
   await cdp.send('Network.enable')
   const start = new Map()
   const byteMilestones = [256 * 1024, 1024 * 1024, 4 * 1024 * 1024, 16 * 1024 * 1024]
   cdp.on('Network.requestWillBeSent', event => {
     if (event.type !== 'Media') return
     const range = Object.entries(event.request.headers).find(([name]) => name.toLowerCase() === 'range')?.[1]
     start.set(event.requestId, event.timestamp)
     mediaRequests.set(event.requestId, { range: range ?? null, startEpochMs: event.wallTime * 1000, bytes: 0, byteMilestonesMs: {} })
   })
   cdp.on('Network.responseReceived', event => {
     const request = mediaRequests.get(event.requestId)
     if (!request) return
     request.status = event.response.status
     request.contentRange = Object.entries(event.response.headers).find(([name]) => name.toLowerCase() === 'content-range')?.[1] ?? null
     request.headersMs = Math.round((event.timestamp - start.get(event.requestId)) * 1000)
   })
   cdp.on('Network.dataReceived', event => {
     const request = mediaRequests.get(event.requestId)
     if (!request || event.dataLength <= 0) return
     const elapsed = Math.round((event.timestamp - start.get(event.requestId)) * 1000)
     request.firstChunkMs ??= elapsed
     request.lastChunkMs = elapsed
     request.largestChunkGapMs = Math.max(request.largestChunkGapMs ?? 0, elapsed - (request.previousChunkMs ?? elapsed))
     request.previousChunkMs = elapsed
     request.bytes += event.dataLength
     for (const bytes of byteMilestones) {
       if (request.bytes >= bytes) request.byteMilestonesMs[bytes] ??= elapsed
     }
   })
 }
 const row={origin:base, measuredAt:new Date().toISOString(), route, tail, tailReadyMs:null, playback:null, seek:null, gps:null}
 if (process.env.RG_AI_BUILD) row.build = process.env.RG_AI_BUILD
 if (process.env.RG_AI_PAIR) row.pair = process.env.RG_AI_PAIR
 const save=async()=>appendFile(resolve(out,'ui-acceptance.jsonl'),JSON.stringify(row)+'\n')
 page.on('request',r=>{ const path=new URL(r.url()).pathname;if(r.method()==='GET'&&path.startsWith('/api/v1/'))requests.push(path) })
 try {
   await page.goto(base+route+'&det='+tail,{waitUntil:'domcontentloaded'})
   await page.waitForFunction(id=>!![...document.querySelectorAll('a[href]')].find(a=>a.href.includes('/defects/'+id+'/verify-a')),{timeout:25000},tail)
   row.tailReadyMs=await page.evaluate(()=>performance.now())
   row.tailPrioritized=requests.find(path=>path.includes('/ai-candidates/'))?.endsWith('/'+tail)??false
   row.pinnedBeforeFullList=await page.evaluate(()=>!!document.querySelector('aside[aria-label="Phát hiện đang chọn"]'))
   await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2,{timeout:30000})
   if (measureFixedSeek) {
     await page.evaluate(async () => {
       const video = document.querySelector('video')
       video.pause()
       if (video.currentTime !== 100) {
         await new Promise((resolve, reject) => {
           const timeout = setTimeout(() => reject(Error('Could not seek to 100 s before measuring')), 25000)
           video.addEventListener('seeked', () => { clearTimeout(timeout); resolve() }, { once: true })
           video.currentTime = 100
         })
       }
       if (Math.abs(video.currentTime - 100) > 0.04 || video.seeking) throw Error('Fixed seek did not start from 100 s')
       document.querySelector('button[title="Tiến 5 giây"]').addEventListener('click', () => {
         const start = performance.now()
         const bufferedAtTarget = () => Array.from({ length: video.buffered.length }, (_, i) =>
           [video.buffered.start(i), video.buffered.end(i)]).find(([from, to]) => from <= 105 && to >= 105) ?? null
         const sample = window.rgFixedSeek = {
           from: video.currentTime, startEpochMs: performance.timeOrigin + start, initialTargetBuffer: bufferedAtTarget(),
         }
         const bufferTimer = setInterval(() => {
           const range = bufferedAtTarget()
           if (range && sample.targetBufferedMs === undefined) sample.targetBufferedMs = performance.now() - start
           if (range || performance.now() - start >= 25000) clearInterval(bufferTimer)
         }, 50)
         video.addEventListener('seeked', () => {
           sample.seekedMs = performance.now() - start
           sample.to = video.currentTime
           sample.targetBufferAtSeeked = bufferedAtTarget()
         }, { once: true })
         const presented = (_, frame) => {
           if (Math.abs(frame.mediaTime - 105) > 0.08) return video.requestVideoFrameCallback(presented)
           sample.frameMs = performance.now() - start
           sample.frameTime = frame.mediaTime
         }
         video.requestVideoFrameCallback(presented)
       }, { once: true, capture: true })
     })
     await page.click('button[title="Tiến 5 giây"]')
     await page.waitForFunction(() => Number.isFinite(window.rgFixedSeek?.seekedMs) &&
       Number.isFinite(window.rgFixedSeek?.frameMs), { timeout: 25000 }).catch(() => {})
     row.fixedSeek = await page.evaluate(() => window.rgFixedSeek)
     if (Math.abs((row.fixedSeek?.to ?? 0) - 105) > 0.08) throw Error('Fixed seek did not reach 105 s')
   } else {
   await page.evaluate(()=>{
     const v=document.querySelector('video')
     v.muted=true
     window.rgVideo={playing:false,presented:false,mediaTime:null}
     v.addEventListener('playing',()=>{
       window.rgVideo.playing=true
       const presented = (_, frame) => {
         const covered = [...v.parentElement.querySelectorAll('img')].some(img => img.classList.contains('z-[1]'))
         if (covered) return v.requestVideoFrameCallback(presented)
         window.rgVideo.presented=true
         window.rgVideo.mediaTime=frame.mediaTime
         window.rgVideo.visibleFrameMs=performance.now()
       }
       v.requestVideoFrameCallback(presented)
     },{once:true})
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
       const metrics = window.rgPlaybackMetrics
       const commitsBefore = metrics.commits
       const longTasksBefore = metrics.longTasks.length
       let peakHeapBytes = performance.memory?.usedJSHeapSize ?? null
       const processingMs = []
       const frameBudgetMs = 1000 / 25
       let frameCallback
       const presented = (_now, metadata) => {
         if (Number.isFinite(metadata.processingDuration)) processingMs.push(metadata.processingDuration * 1000)
         frameCallback = video.requestVideoFrameCallback(presented)
       }
       frameCallback = video.requestVideoFrameCallback?.(presented)
       const heapSampler = setInterval(() => {
         if (peakHeapBytes !== null) peakHeapBytes = Math.max(peakHeapBytes, performance.memory.usedJSHeapSize)
       }, 250)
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
         processingMs.sort((a, b) => a - b)
         const p95Index = Math.ceil(processingMs.length * 0.95) - 1
         return {
           windowMs: Math.round(performance.now() - start), mediaAdvancedMs: Math.round((video.currentTime - startTime) * 1000),
           waitingEvents: waitCount, waitingMs: Math.round(waitMs),
           frames: after.totalVideoFrames - before.totalVideoFrames, dropped: after.droppedVideoFrames - before.droppedVideoFrames,
           presentedFrameDecode: {
             samples: processingMs.length,
             p95Ms: processingMs[p95Index] ?? null,
             maxMs: processingMs.at(-1) ?? null,
             over40Ms: processingMs.filter(duration => duration > frameBudgetMs).length,
           },
           interrupted: interrupted || video.paused || video.seeking || !video.isConnected,
           reactRootCommits: commitsBefore > 0 ? metrics.commits - commitsBefore : null,
           longTasks: metrics.longTasks.slice(longTasksBefore).map(Math.round), peakSampledJsHeapBytes: peakHeapBytes,
         }
       } finally {
         clearInterval(heapSampler)
         if (frameCallback != null) video.cancelVideoFrameCallback(frameCallback)
         video.removeEventListener('waiting', waiting)
         video.removeEventListener('playing', playing)
         video.removeEventListener('pause', interrupt)
         video.removeEventListener('error', interrupt)
       }
     }, playbackWindowMs)
   }
   await page.evaluate(()=>{
     const video = document.querySelector('video')
     document.querySelector('button[title="Tiến 5 giây"]').addEventListener('click', () => {
       const start = performance.now()
       video.addEventListener('seeked', () => {
         window.rgVideo.seek = { latencyMs: performance.now() - start, mediaTime: video.currentTime }
       }, { once: true })
     }, { capture: true, once: true })
   })
   await page.click('button[title="Tiến 5 giây"]')
   await page.waitForFunction(()=>window.rgVideo.seek,{timeout:30000})
   const seek=await page.evaluate(()=>window.rgVideo.seek)
   row.seek=seek.mediaTime
   row.seekLatencyMs=seek.latencyMs
   const candidate='42288eb7-5bc8-53be-9f0d-0287bbc81a01'
   const card='[data-detection-id="'+candidate+'"]'
   await page.waitForSelector(card,{timeout:10000})
   await page.click(card)
   await page.waitForFunction(s=>document.querySelector(s)?.textContent.includes('GPS drone'),{timeout:25000},card)
   row.gps=await page.$eval(card,el=>[...el.querySelectorAll('p')].find(p=>p.textContent.includes('GPS drone'))?.textContent??null)
   if (!playbackWindowMs) await page.screenshot({path:resolve(out,'pm-review-ui.jpg'),quality:60})
   }
 } catch(error) { row.error=error.message;process.exitCode=1 }
 if (measureFixedSeek) row.mediaRequests = [...mediaRequests.values()]
 if (playbackWindowMs > 0) row.decoderProperties = [...decoderProperties.values()]
 row.candidateGets=requests.filter(path=>path.includes('/ai-candidates/')).length
 await save()
 console.log(JSON.stringify(row))
} catch(error) { console.error(error.message);process.exitCode=1 } finally { await browser.close() }
