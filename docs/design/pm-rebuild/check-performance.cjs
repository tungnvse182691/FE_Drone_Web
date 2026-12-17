const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')
const dir = path.resolve(process.argv[2])
const files = ['B-Unslop.html', 'PM.html']
async function run() {
  const browser = await chromium.launch({channel:'chrome'})
  const results = {}
  try {
    for (let i=0; i<6; i++) for (const file of i%2 ? [...files].reverse() : files) {
      const local = path.join(dir,file)
      const page = await browser.newPage({viewport:{width:1280,height:800}, reducedMotion:'reduce'})
      const requested = []
      page.on('request', r => { if (/media-\d+\./.test(r.url())) requested.push(r.url()) })
      await page.route(/^https?:/, r=>r.abort())
      await page.addInitScript(()=>{
        addEventListener('pm-render',()=>{
          if(document.querySelector('.office-metrics')) requestAnimationFrame(()=>{
            window.metricsFrame ??= performance.now()
          })
        })
      })
      await page.goto(pathToFileURL(local).href+'#overview?project=kenh-dong')
      await page.locator('.office-metrics').waitFor()
      await page.waitForFunction(()=>performance.getEntriesByName('first-contentful-paint').length)
      const fcp = await page.evaluate(()=>performance.getEntriesByName('first-contentful-paint')[0].startTime)
      const data = results[file] ??= {bytes:fs.statSync(local).size, fcpMs:[],metricsFrameMs:[]}
      if(i) {
        data.fcpMs.push(fcp)
        const frame=await page.evaluate(()=>window.metricsFrame)
        assert(Number.isFinite(frame))
        data.metricsFrameMs.push(Math.round(frame))
      }
      assert.deepEqual(requested,[])
      if (i===5 && file==='PM.html') {
        await page.click('#picker')
        await page.locator('#choices').waitFor()
        await page.keyboard.press('Escape')
        await page.click('#toggle')
        await page.click('#theme')
        await page.evaluate(()=>location.hash='results?project=kenh-dong')
        await page.locator('.crew-result-photos img').first().waitFor()
        await page.evaluate(async()=>{
          await Promise.all([...document.querySelectorAll('.crew-result-photos img')].map(img=>img.decode()))
          const video = document.createElement('video')
          await new Promise((resolve,reject)=>{
            video.onloadedmetadata=resolve
            video.onerror=()=>reject(Error('MP4 unavailable'))
            video.src=demoVideo
          })
        })
      }
      await page.close()
    }
    for(const data of Object.values(results)) data.medianFcpMs=[...data.fcpMs].sort((a,b)=>a-b)[2]
    for(const data of Object.values(results)) data.medianMetricsFrameMs=[...data.metricsFrameMs].sort((a,b)=>a-b)[2]
    results['PM.html'].beforeMapBytes = results['PM.html'].bytes + fs.statSync(path.join(dir,'preview.js')).size
    results['PM.html'].withMapBytes = results['PM.html'].beforeMapBytes + fs.statSync(path.join(dir,'map-engine.js')).size
    console.log(results)
    fs.writeFileSync(path.join(dir,'performance.json'),JSON.stringify(results,null,2))
  } finally { await browser.close() }
}
run().catch(err=>{console.error(err);process.exitCode=1})
