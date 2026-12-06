import { appendFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'

// A fresh login, sidebar click, verified project switch, warm returns and a real reload.
const [origin, role, build, out] = process.argv.slice(2)
const base = new URL(origin)
if (!['127.0.0.1', 'localhost'].includes(base.hostname) || !['http:', 'https:'].includes(base.protocol) ||
    base.username || base.password || !['pm', 'sup'].includes(role) || !build || !out) throw Error('Expected localhost URL, pm|sup, build and JSONL output.')
const { chromium } = await import(process.env.RG_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.RG_PLAYWRIGHT_MODULE).href : 'playwright')
const browser = await chromium.launch({ channel: 'chrome' })
const result = { role, build, at: new Date().toISOString(), viewport: [1920, 1080], samples: [], errors: [], blockedWrites: 0 }
const hash = data => createHash('sha256').update(data).digest('hex').slice(0, 12)
const offline = '/' + role + '/offline'
const pages = new Map()
let reads = 0, deviceReads = 0, bytes = 0, login
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1920, height: 1080 } })
  await ctx.addInitScript(() => {
    const mark = () => { window.rgOfflineActionAt = performance.now() }
    document.addEventListener('click', event => {
      if (event.isTrusted && event.target.closest('aside a')) mark()
    }, true)
    document.addEventListener('change', event => {
      if (event.target.matches('select[aria-label="Dự án"]')) mark()
    }, true)
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(30000)
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  await ctx.route('**/api/**', route => {
    const req = route.request()
    if (['GET', 'OPTIONS', 'HEAD'].includes(req.method()) || /^\/api\/v1\/auth\/web\/(login|renew|logout)$/.test(new URL(req.url()).pathname)) return route.continue()
    result.blockedWrites++
    return route.abort('blockedbyclient')
  })
  page.on('request', req => {
    const path = new URL(req.url()).pathname
    if (req.method() === 'GET' && path.startsWith('/api/')) reads++
    if (path.endsWith('/offline/devices')) deviceReads++
  })
  const apiRequests = new Set()
  cdp.on('Network.requestWillBeSent', event => {
    if (new URL(event.request.url).pathname.startsWith('/api/')) apiRequests.add(event.requestId)
  })
  cdp.on('Network.loadingFinished', event => {
    if (apiRequests.delete(event.requestId)) bytes += event.encodedDataLength
  })
  page.on('response', async response => {
    const url = new URL(response.url())
    if (!url.pathname.startsWith('/api/')) return
    if (!response.ok()) {
      result.errors.push({ path: url.pathname.replace(/[0-9a-f-]{36}/gi, '{id}'), status: response.status() })
      return
    }
    const project = url.pathname.match(/^\/api\/v1\/projects\/([^/]+)\/offline\/devices$/)?.[1]
    if (!project) return
    try {
      const body = await response.json()
      if (!Array.isArray(body.items) || body.items.some(row => typeof row.id !== 'string')) throw Error()
      const cursor = url.searchParams.get('cursor')
      if (!cursor) pages.set(project, new Map())
      pages.get(project)?.set(cursor, { ids: body.items.map(row => row.id), next: body.nextCursor || null })
    } catch { result.errors.push({ path: 'offline/devices', parse: false }) }
  })
  const link = path => page.locator('aside a[href="' + path + '"]').first()
  const marker = page.getByTestId('offline-coordination')
  const readState = () => marker.evaluate(root => ({
    msSinceAction: performance.now() - (window.rgOfflineActionAt ?? 0),
    scope: root.querySelector('select[aria-label="Dự án"]')?.value,
    ids: [...root.querySelectorAll('li span.font-mono')].map(node => node.textContent),
    empty: root.textContent.includes('Chưa có thiết bị ở dự án này.'),
    canRefresh: [...root.querySelectorAll('button')].some(b => !b.disabled && b.textContent.trim() === 'Tải lại'),
    buttons: [...root.querySelectorAll('li button')].filter(b => !b.disabled && b.textContent.trim() === 'Chi tiết').length,
    error: !!root.querySelector('[role="alert"]'),
  }))
  async function measure(mode, action, expectedProject) {
    const start = performance.now(), counts = [reads, deviceReads, bytes]
    const row = { mode }
    result.samples.push(row)
    await action()
    await marker.waitFor()
    const stop = start + 30000
    while (performance.now() < stop) {
      const state = await readState()
      const byCursor = pages.get(state.scope)
      let cursor = null, ids = []
      const seen = new Set()
      do {
        if (seen.has(cursor) || !byCursor?.has(cursor)) { ids = null; break }
        seen.add(cursor)
        const part = byCursor.get(cursor)
        ids.push(...part.ids)
        cursor = part.next
      } while (cursor)
      if ((!expectedProject || state.scope === expectedProject) && !state.error &&
          ids && new Set(ids.map(id => id.slice(0, 8))).size === ids.length &&
          ids.length === state.ids.length && (ids.length || state.empty) &&
          ids.every((id, i) => id.slice(0, 8) === state.ids[i]) && state.canRefresh && state.buttons === ids.length) {
        row.readyMs = Math.round(state.msSinceAction)
        row.fromLoginMs = Math.round(performance.now() - login)
        row.records = ids.length
        row.idDigest = hash([state.scope, ...ids].join('/'))
        break
      }
      await page.waitForTimeout(20)
    }
    row.gets = reads - counts[0]
    row.deviceGets = deviceReads - counts[1]
    row.completedApiBytes = bytes - counts[2]
    if (row.readyMs == null) throw Error('offline-readiness-timeout')
  }
  await page.goto(base.origin + '/login')
  await page.locator('input[type=email]').fill(process.env['RG_' + role.toUpperCase() + '_EMAIL'])
  await page.locator('input[type=password]').fill(process.env['RG_' + role.toUpperCase() + '_PASSWORD'])
  login = performance.now()
  await page.locator('button[type=submit]').click()
  await page.waitForURL(url => url.pathname === '/' + role + '/dashboard')
  await measure('immediate-sidebar', () => link(offline).click())
  const select = marker.getByRole('combobox', { name: 'Dự án' })
  const scopes = await select.locator('option').evaluateAll(opts => opts.map(opt => opt.value))
  const initialProject = await select.inputValue()
  const otherProject = scopes.find(scope => scope !== initialProject)
  if (otherProject) {
    await measure('switch-project', () => select.selectOption(otherProject), otherProject)
    await measure('return-project', () => select.selectOption(initialProject), initialProject)
  }
  for (let i = 0; i < 5; i++) {
    await link('/' + role + '/dashboard').click()
    await marker.waitFor({ state: 'detached' })
    await measure('warm-sidebar', () => link(offline).click(), initialProject)
    await cdp.send('HeapProfiler.collectGarbage')
    const { usedSize } = await cdp.send('Runtime.getHeapUsage')
    Object.assign(result.samples.at(-1), { heapAfterGc: usedSize, ...await cdp.send('Memory.getDOMCounters') })
  }
  pages.clear()
  await measure('F5', () => page.reload({ waitUntil: 'domcontentloaded' }), initialProject)
} catch (error) {
  result.failure = error.name === 'TimeoutError' ? 'timeout' : error.message === 'offline-readiness-timeout' ? error.message : error.name
  process.exitCode = 1
} finally {
  await browser.close()
  await appendFile(out, JSON.stringify(result) + '\n')
  console.log(JSON.stringify(result))
}
