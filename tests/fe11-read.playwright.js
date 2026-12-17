// Run once per authenticated local QA context through Playwright MCP. No business writes.
async page => {
  const { origin, hostname, pathname, searchParams } = new URL(page.url())
  const role = pathname.split('/')[1]
  if (!['127.0.0.1','localhost'].includes(hostname) || !['pm','sup'].includes(role)) throw Error('Use a signed-in local workspace')
  const id = searchParams.get('projectId')
  if (!id) throw Error('Choose a project on the dashboard first')
  await page.setViewportSize({width:1280,height:720})
  const failures = [], results = []
  const onResponse = r => {
    if (new URL(r.url()).pathname.startsWith('/api/') && r.status() >= 400) failures.push(r.status())
  }
  const onError = () => failures.push('JS')
  const onConsole = m => { if (m.type() === 'error') failures.push('console') }
  page.on('response',onResponse).on('pageerror',onError).on('console',onConsole)
  try {
    const paths = ['dashboard','projects','calendar','map','alignment','defects','field-tasks','offline','proposals','acceptance','reports','personnel','notifications',
      ...(role === 'sup' ? ['cases','history','drones'] : ['surveys?flightMode=b6','surveys/create?mode=b6','ai-inbox'])]
    for (const path of paths) {
      const url = new URL('/'+role+'/'+path,origin)
      if (!['notifications','cases','drones'].includes(path)) url.searchParams.set(path==='surveys?flightMode=b6'?'flightProject':'projectId',id)
      await page.goto(url.href,{waitUntil:'domcontentloaded'})
      await page.waitForFunction(()=>document.querySelector('main')?.innerText.trim().length>8,null,{timeout:15000})
      await page.waitForTimeout(1500)
      const layout = await page.evaluate(()=>({
        fit: document.documentElement.scrollWidth <= innerWidth && innerWidth === 1280 && innerHeight === 720,
        clipped: [...document.querySelectorAll('button,[role=tab]')].filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+2).length,
        crashed: !!document.querySelector('vite-error-overlay') || document.body.innerText.includes('Không thể hiển thị màn hình hiện tại')
      }))
      results.push({path,...layout,errors:failures.splice(0)})
    }
    if (results.some(x=>!x.fit || x.clipped || x.crashed || x.errors.length)) throw Error(JSON.stringify(results))
    return results
  } finally {
    page.off('response',onResponse).off('pageerror',onError).off('console',onConsole)
  }
}
