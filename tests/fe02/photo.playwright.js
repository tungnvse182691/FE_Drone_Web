async page=>{
  page.setDefaultTimeout(4000)
  const rows=page.getByTestId('dispatch-row')
  await page.route('**/content?*thumbnail=true',r=>r.fulfill({status:503,json:{code:'thumbnail_unavailable'}}),{times:1})
  await rows.first().click()
  await page.getByText('Mở ảnh gốc',{exact:true}).click()
  await page.locator('[role=dialog] img').waitFor()
  await page.keyboard.press('Escape')
  await page.route('**/content?*thumbnail=true',r=>r.fulfill({status:403,json:{code:'access_forbidden'}}),{times:1})
  await rows.nth(1).click()
  await page.getByText('Không thể xem ảnh với quyền hiện tại.').waitFor()
  return await page.locator('.dispatch-detail img').count()
}
