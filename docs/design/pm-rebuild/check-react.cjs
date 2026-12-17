// Run against a local production bundle, without a server or account.
const {chromium}=require('playwright')
const path=require('node:path')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const origin='https://pm-test.invalid'
const projectId='00000000-0000-4000-8000-000000000001'
const pm={verificationCases:4,verifiedDefects:3,pendingResults:2,returnedPackages:1,acceptedCrews:3,submittedCrews:2,missions:4,completeMissions:1}
const project={projectId,pm,projectCode:'KD-01',name:'Kênh Đông',status:'ACTIVE',openDefects:3}
const out=path.resolve(process.argv[2])
fs.mkdirSync(out,{recursive:true})
async function run(){
 const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 try {
 for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'})
  page.setDefaultTimeout(7000)
  const errors=[],calls=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(value=>localStorage.setItem('roadguard.theme',value),theme)
  await page.route('**/*',r=>{
   const url=new URL(r.request().url()), p=url.pathname
   if(/^mt[0-3]\.google\.com$/.test(url.hostname))return r.fulfill({contentType:'image/png',headers:{'access-control-allow-origin':'*'},body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==','base64')})
   if(url.origin!==origin && !p.startsWith('/api/'))return r.abort()
   if(!p.startsWith('/api/'))return r.fulfill({path:path.resolve(process.argv[3] || 'dist',p.startsWith('/assets/')?p.slice(1):'index.html')})
   calls.push(p)
   const now=new Date().toISOString()
   const json=p.endsWith('/auth/web/session')?{user:{id:'demo-pm',displayName:'Hoàng Anh',role:'PROJECT_MANAGER'},issuedAt:now,absoluteExpiresAt:null,idleExpiresAt:null,renewable:false,ticketLifetimeSeconds:900,mustChangePassword:false}
    :p.endsWith('/operations/summary')?{asOf:now,projects:[project],totals:{pm,projects:1,routes:4,openCrewTasks:2,openDefects:3,openPackages:1}}
    :p.endsWith('/operations/priorities')?{asOf:now,nextCursor:null,items:['CREW_TASK','CREW_RESULT','REPAIR_PACKAGE','CREW_TASK','DEADLINE_CLOCK','CREW_RESULT'].map((sourceKind,i)=>({id:'CV-0'+(31+i),targetId:'CV-0'+(31+i),projectId,sourceKind,overdue:i===0}))}
    :p.endsWith('/operations/tasks')?{items:[{projectId,taskId:'1',state:'SUBMITTED'},{projectId,taskId:'2',state:'OFFERED'}],nextCursor:null}
    :{asOf:now,nextCursor:null,items:p.endsWith('/projects')?[project]:p.endsWith('/operations/defects')?[{projectId,defectId:'10000000-0000-4000-8000-000000000010',defectCode:'D4R7N',typeName:'Ổ gà',coordinates:[106.7,10.77]}]:[]}
   return r.fulfill({json,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'}})
  })
  await page.goto(origin+'/pm/dashboard?projectId='+projectId)
  const counters=page.locator('[aria-label="Công việc theo vai trò"] button')
  await counters.first().waitFor()
  assert.equal(await counters.count(),4)
  assert.equal(await page.locator('.pm-dashboard .operations-metrics').count(),1)
  await counters.nth(1).click()
  await page.getByRole('dialog').waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({state:'hidden'})
  await page.locator('[data-map-expand]').waitFor()
  await page.locator('.pm-progress').waitFor()
  assert.equal(await page.locator('html').getAttribute('data-theme'),theme)
  for(const width of [1280,768,390]){
    await page.setViewportSize({width,height:width===1280?800:844})
    await page.evaluate(()=>document.fonts.ready)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    assert(await page.locator('.rg-office-find').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'search contents overflow')
    await page.screenshot({path:path.join(out,'PM-'+theme+'-'+width+'.png'),fullPage:true})
    const toggle=page.locator('[data-map-expand]')
    await toggle.click()
    await page.locator('[data-map-expand][aria-pressed="true"]').waitFor()
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    if(width===1280)await page.waitForFunction(()=>{
      const layout=document.querySelector('.pm-dashboard-layout')
      return layout && layout.querySelector('.pm-dashboard-map').offsetWidth > layout.offsetWidth*.65
    },null,{timeout:3000})
    const ratio=await page.evaluate(()=>document.querySelector('.pm-dashboard-map').offsetWidth/document.querySelector('.pm-dashboard-layout').offsetWidth)
    if(width===1280)assert(ratio>.65 && ratio<.72,ratio)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    await toggle.click()
  }
  await page.getByRole('button',{name:'Tạo công việc',exact:true}).click()
  const flightUrl=new URL(await page.getByRole('link',{name:'Lập kế hoạch bay'}).getAttribute('href'),origin)
  assert.equal(flightUrl.searchParams.get('projectId'),projectId)
  assert.equal(flightUrl.searchParams.get('mode'),'b6')
  await page.keyboard.press('Escape')
  assert(!calls.some(p=>p.endsWith('/schedule')))
  await page.getByRole('link',{name:'Lịch công việc',exact:true}).last().click()
  await page.locator('.pm-calendar-target').waitFor()
  assert(calls.some(p=>p.endsWith('/schedule')))
  await page.setViewportSize({width:1280,height:800})
  const nav = page.locator('.rg-office-navigation')
  assert.equal(await nav.locator('a[aria-current=page]').count(), 1)
  await nav.getByRole('button', {name: /Dự án & tuyến/}).click()
  assert.equal(await nav.locator('button[aria-expanded=true]').count(), 1)
  await nav.getByRole('link', {name:'Chính sách sửa nhanh'}).click()
  await page.waitForURL(u=>u.searchParams.get('view')==='policy')
  assert.equal(new URL(page.url()).searchParams.get('projectId'),projectId)
  await nav.getByRole('button', {name:/Điều phối hiện trường/}).click()
  await nav.getByRole('link', {name:'Lịch công việc'}).click()
  await page.locator('.pm-calendar-target').waitFor()
  assert.equal(new URL(page.url()).searchParams.get('projectId'),projectId)
  assert.equal(await nav.locator('a[aria-current=page]').count(), 1)
  for (const section of ['map', 'defects']) {
    await page.goto(origin+'/pm/'+section+'?projectId='+projectId)
    await page.getByRole('heading',{name:section==='map'?'Bản đồ tuyến':'Kho lỗi',exact:true}).first().waitFor()
    await page.getByText('D4R7N',{exact:true}).first().waitFor()
    for (const width of [1280,768,390]) {
      await page.setViewportSize({width,height:844})
      await page.evaluate(()=>document.fonts.ready)
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
      await page.screenshot({path:path.join(out,'PM-'+section+'-'+theme+'-'+width+'.png'),fullPage:true})
    }
  }
  await page.goto(origin+'/pm/defects?projectId=outside')
  await page.getByText('Dự án không thuộc phạm vi tài khoản hiện tại.').waitFor()
  assert(!calls.some(p=>p.includes('/outside/')))
  assert.deepEqual(errors,[])
  console.log(theme,'passed',calls.length,'mock requests')
  await page.close()
 }
 }finally{await browser.close()}
}
run().catch(err=>{console.error(err);process.exitCode=1})
