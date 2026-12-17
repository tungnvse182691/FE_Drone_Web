async page=>{
 const scroll=page.locator('.rg-v2-queue-scroll')
 const menu=page.getByRole('button',{name:'Mở điều hướng'})
 await menu.click()
 await page.keyboard.press('Escape')
 await page.waitForTimeout(300)
 const focus=await menu.evaluate(el=>el===document.activeElement)
 await page.getByText('Tải thêm',{exact:true}).click()
 const last=page.getByTestId('dispatch-row').last()
 await page.getByText('X2C97',{exact:true}).waitFor({state:'attached'})
 await last.scrollIntoViewIfNeeded()
 const before=await scroll.evaluate(e=>e.scrollTop)
 await last.click()
 await page.getByRole('button',{name:'Hàng chờ',exact:true}).click()
 await scroll.waitFor()
 return [focus,before,await scroll.evaluate(e=>e.scrollTop),await last.evaluate(e=>e===document.activeElement)]
}
