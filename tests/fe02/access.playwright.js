async page=>{
  const url='http://127.0.0.1:5186/sup/cases'
  const result=[]
  page.setDefaultTimeout(5000)
  for(const status of [200,403,503]){
    const mock=r=>r.fulfill({status,json:status===200?{items:[],nextCursor:null}:{code:status===403?'access_forbidden':'service_unavailable'}})
    await page.route('**/operations/routing-inbox*',mock)
    await page.goto(url)
    const msg=page.locator('.rg-v2-queue-error,.rg-v2-queue-scroll .rg-v2-state').first()
    await msg.waitFor()
    result.push([status,await msg.innerText()])
    await page.unroute('**/operations/routing-inbox*',mock)
  }
  await page.route('**/auth/web/session',r=>r.fulfill({json:{user:{id:'70000000-0000-4000-8000-000000000099',displayName:'QA PM',role:'PM'},mustChangePassword:false,issuedAt:new Date().toISOString(),absoluteExpiresAt:null,idleExpiresAt:null,renewable:true,ticketLifetimeSeconds:3600}}),{times:1})
  let calls=0
  const monitor=r=>{if(/routing-inbox|\/routing\?|\/files\//.test(r.url()))calls++}
  page.on('request',monitor)
  await page.goto(url)
  await page.waitForTimeout(1000)
  page.off('request',monitor)
  result.push([page.url(),calls,await page.locator('.rg-v2-shell').count(),(await page.locator('body').innerText()).slice(0,65)])
  return result
}
