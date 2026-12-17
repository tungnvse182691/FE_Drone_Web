async page=>{
  if(new URL(page.url()).origin!=='http://127.0.0.1:5186'||!await page.evaluate(async()=> (await fetch('/api/v1/auth/web/session')).headers.get('x-dispatch-fixture')==='local'))throw Error('Load dispatch.playwright.js first')
  page.setDefaultTimeout(4000)
  const rows=page.getByTestId('dispatch-row'), btn=name=>page.getByRole('button',{name,exact:true})
  const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
  await page.route('**/routing?reportId=*010',async r=>{await new Promise(res=>setTimeout(res,650));await r.fallback()},{times:1})
  await rows.first().click()
  await rows.nth(1).click()
  await page.waitForTimeout(920)
  assert(await page.getByRole('heading',{name:'Phản ánh C4H81'}).isVisible(),'stale report')
  const checks=[]
  for(const status of [409,412,428]){
    let posts=0
    const intercept=r=>{posts++;return r.fulfill({status,json:{code:'routing_source_stale'}})}
    await page.route('**/supplement-requests',intercept)
    await btn('Yêu cầu bổ sung').click()
    await page.locator('textarea').fill('Cần thêm hình ảnh rõ hơn.')
    const read=page.waitForResponse(r=>r.url().includes('/routing?reportId='))
    await btn('Gửi yêu cầu').click()
    await read
    await btn('Yêu cầu bổ sung').click()
    assert(await page.locator('textarea').inputValue()==='Cần thêm hình ảnh rõ hơn.'&&posts===1,'Lost draft or duplicate')
    await page.locator('textarea').fill('')
    await page.keyboard.press('Escape')
    await page.unroute('**/supplement-requests',intercept)
    checks.push(status)
  }
  return checks
}
