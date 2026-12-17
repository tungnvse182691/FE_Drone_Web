const {chromium}=require('playwright-core'),dir=process.argv[2],assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 try{
 for(const role of ['PM','SUP']){
 const page=await browser.newPage({reducedMotion:'reduce'})
 const layers=new Set()
 page.on('pageerror',e=>{process.exitCode=1;console.log(e.message)})
 page.on('response',r=>{
 const m=r.url().match(/google\.com\/vt\/lyrs=(m|s)/)
 if(m&&r.ok())layers.add(m[1])
 if(r.url().includes('tile.openstreetmap.org'))throw Error('Wrong source')
 })
 const pm=role==='PM'
 const file=require('url').pathToFileURL(dir+'/'+role+'.html').href
 page.setDefaultTimeout(7500)
 await page.goto(file+'#calendar',{waitUntil:'domcontentloaded'})
 if(!pm)await page.evaluate(()=>{
   const proto=maplibregl.Map.prototype,get=proto.getContainer
   proto.getContainer=function(...args){
    const el=get.apply(this,args)
    el.testMap=this
    return el
   }
 })
 for(const width of [1280,390]){
 await page.setViewportSize({width,height:850})
 for(const key of process.argv.includes('--overview')?['overview']:pm?['overview','map']:['overview','projects','map','routing/HS101?reportId=PA101','alignment','preview','history-version']){
 await page.goto(file+'#'+(['preview','history-version'].includes(key)?'alignment':key)+(key.includes('?')?'':'?'+(pm?'project':'projectId')+'=kenh-dong'),{waitUntil:'domcontentloaded'})
 if(key==='preview')await page.locator('[data-pr-preview]').click()
 if(key==='alignment'||key==='history-version')await page.getByRole('button',{name:'Mở bản đồ Tuyến Kênh Đông',exact:true}).click()
 if(key==='history-version')await page.selectOption('[data-pr-version]',{index:1})
 const map=page.locator('.map-shell:visible').first()
 await map.locator('canvas.maplibregl-canvas').waitFor()
 await map.scrollIntoViewIfNeeded()
 const button=name=>map.locator('[data-map="'+name+'"]')
 await page.waitForLoadState('networkidle',{timeout:10000});await page.waitForTimeout(410)
 await map.screenshot({path:dir+'/'+role+'-map-'+key.split('/')[0]+'-'+width+'.png'})
 const h=(await map.boundingBox()).height
 if(key==='overview')assert.equal(h,width===390?250:202)
 if(!pm||key==='map'){
  const cards=page.locator('.road-parts:visible button')
  assert((await cards.count())>=2)
  await cards.nth(1).click()
  const expected=await cards.nth(1).locator('b').innerText()
  assert((await map.locator('.width-label').innerText()).includes(expected))
  if(!pm){
   const data=await map.locator('.map-box').evaluate(el=>{
    const m=el.testMap
    const edge=m.getStyle().sources.edges.data.features[0].geometry
    const [a,b]=m.getStyle().sources['cross-section'].data.geometry.coordinates
    return {zoom:m.getZoom(),shape:edge.type,count:edge.coordinates.length,width:Math.hypot((b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180),(b[1]-a[1])*110574)}
   })
   assert.equal(data.shape,'MultiLineString')
   assert.equal(data.count,2)
   assert.equal(data.zoom,19.5)
   assert(Math.abs(data.width-parseFloat(expected.replace(',','.')))<.03,JSON.stringify(data))
   if(key==='history-version')assert.equal(expected,'7 m')
   if(key==='alignment'){
    assert.equal(expected,'9 m')
    const canvas=map.locator('.map-box')
    const pos=await canvas.evaluate(el=>el.testMap.getCenter().toArray())
    await cards.first().click()
    await canvas.evaluate((el,center)=>el.testMap.jumpTo({center,zoom:19.5}),pos)
    await page.waitForFunction(()=>document.querySelector('.ux-canvas').testMap.loaded())
    await canvas.locator('canvas').click()
    assert.equal(await cards.nth(1).getAttribute('aria-pressed'),'true')
   }
  }
 }
 await button('expand').click()
 if(!pm){
  await page.waitForTimeout(480)
  assert.equal(await map.locator('.map-box').evaluate(el=>el.testMap.getZoom()),19.5)
  await page.evaluate(()=>window.scrollTo(0,0))
  if(!pm&&(key==='map'||key==='alignment'))await page.screenshot({path:dir+'/SUP-mat-cat-'+key+'-'+width+'.png',fullPage:true})
 }
 await page.waitForTimeout(260)
 assert.equal(await button('expand').getAttribute('aria-pressed'),'true')
 assert((await map.boundingBox()).height>h,'map did not grow')
 await button('fit').click()
 await button('base').click()
 await page.waitForTimeout(380);await page.waitForLoadState('networkidle',{timeout:10000});await page.waitForTimeout(420)
 assert.equal(await button('base').getAttribute('aria-pressed'),'true')
 if(key==='overview')await page.waitForTimeout(2200)
 if(key==='overview')await map.screenshot({path:dir+'/'+role+'-sat-'+width+'.png'})
 await button('base').click()
 await button('expand').click()
 await page.waitForTimeout(240)
 assert.equal(await button('expand').getAttribute('aria-pressed'),'false')
 assert.equal((await map.boundingBox()).height,h)
 console.log(role,width,key,h,await page.evaluate(()=>maplibregl.getVersion?.()||maplibregl.version),[...layers])
 if(!pm&&key==='map'){
  await button('density').click()
  assert.equal(await page.locator('#density-range output').innerText(),'3 lỗi')
  await page.fill('#density-range [name=to]','2026-12-17')
  assert.equal(await page.locator('#density-range output').innerText(),'2 lỗi')
  await button('density').click()
  await page.locator('[data-route-fit]').last().click()
  assert.equal(await page.locator('.road-parts button').count(),2)
  await page.locator('[data-focus-pin]').first().click()
  assert.equal(await page.locator('.road-widths select').evaluate(el=>el.selectedIndex),0)
  await page.locator('[data-route-fit]').first().click()
  assert.equal(await page.locator('.road-parts button').count(),3)
  await button('fit').click()
  await page.waitForTimeout(650)
  await map.locator('.ux-pin').first().click();await page.locator('[data-field-map-selection]').getByText(/L101/).waitFor()}
 }
 }
 assert(layers.has('m')&&layers.has('s'))
 await page.close()
 }
 }finally{await browser.close()}
})()