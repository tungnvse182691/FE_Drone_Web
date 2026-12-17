async page=>{
  if(new URL(page.url()).origin!=='http://127.0.0.1:5186'||!await page.evaluate(async()=> (await fetch('/api/v1/auth/web/session')).headers.get('x-dispatch-fixture')==='local'))throw Error('Load local fixture first')
  const click=name=>page.getByRole('button',{name,exact:true}).click({timeout:2500})
  const wait=()=>page.waitForTimeout(850)
  const check=(ok,label)=>{if(!ok)throw Error(label)}
  const size=async()=>{
    await wait()
    const m=await page.locator('[data-zoom]').evaluate(el=>{
      const c=el.querySelector('canvas')
      return {width:el.clientWidth,height:el.clientHeight,zoom:Number(el.dataset.zoom),fit:Math.abs(c.clientWidth-el.clientWidth)<=1&&Math.abs(c.clientHeight-el.clientHeight)<=1,scroll:scrollY}
    })
    check(m.fit,'Canvas resize')
    return m
  }
  if(await page.getByRole('button',{name:'Mở rộng điều hướng'}).isVisible())await click('Mở rộng điều hướng')
  await page.getByTestId('dispatch-row').first().click()
  await page.getByRole('radio').first().check()
  const first=await size()
  await page.locator('.maplibregl-canvas').hover()
  for(let i=0;i<4;i++){await page.mouse.wheel(0,-600);await page.waitForTimeout(720)}
  const zoomed=await size()
  check(zoomed.zoom>first.zoom&&zoomed.scroll===first.scroll,'Wheel')
  let calls=0
  const count=r=>{if(r.url().includes('/api/v1/'))calls++}
  page.on('request',count)
  await click('Thu gọn điều hướng')
  const compact=await size()
  page.off('request',count)
  check(compact.width>first.width&&calls<=2,'Sidebar requests '+calls)
  await page.locator('.rg-v2-nav-parent').first().hover()
  await page.getByRole('tooltip').waitFor({timeout:2500})
  check(await page.evaluate(()=>localStorage.getItem('roadguard.v2.sidebar')==='collapsed'),'Preference')
  await click('Thu gọn hàng chờ')
  const wide=await size()
  check(wide.width>compact.width,'Queue')
  await click('Mở hàng chờ')
  await click('Mở rộng điều hướng')
  await wait()
  await click('Mở rộng bản đồ')
  const large=await size()
  check(large.height>first.height,'Expand')
  await page.keyboard.press('Escape')
  const back=await size()
  check(back.width===first.width&&back.zoom===zoomed.zoom,'Restore')
  await page.getByRole('button',{name:/Mở ảnh gốc/}).first().click()
  await page.locator('[role="dialog"] img').first().waitFor({timeout:3000})
  await page.keyboard.press('Escape')
  await wait()
  check(await page.getByRole('radio').first().isChecked(),'Selection')
  return {first,zoomed,compact,calls,wide,large,back}
}
