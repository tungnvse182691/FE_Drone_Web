import { appendFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const [origin, build, out] = process.argv.slice(2)
const base = new URL(origin)
if (!['localhost', '127.0.0.1'].includes(base.hostname) || !['https:', 'http:'].includes(base.protocol) ||
    base.username || base.password || !build || !out) throw Error('Expected localhost preview, build and output JSONL.')
const { chromium } = await import(process.env.RG_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.RG_PLAYWRIGHT_MODULE).href : 'playwright')
const browser = await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, ignoreHTTPSErrors: true })
const page = await context.newPage()
const result = { build, at: new Date().toISOString(), samples: [], blockedWrites: 0 }
let profileReads = 0, phoneReads = 0, domainReads = 0
let stage = 'anonymous'
const verifiedDocuments = new Set()
const cdp = await context.newCDPSession(page)
await cdp.send('Network.enable')
result.earlyReads = []
cdp.on('Network.responseReceived', ({ loaderId, response }) => {
  const path = new URL(response.url).pathname
  if (/^\/api\/v1\/auth\/web\/(session|login|renew)$/.test(path) && response.status >= 200 && response.status < 300) verifiedDocuments.add(loaderId)
  if (path === '/api/v1/auth/web/logout' && response.status === 204) verifiedDocuments.delete(loaderId)
})
cdp.on('Network.requestWillBeSent', ({ loaderId, request }) => {
  const path = new URL(request.url).pathname
  if (request.method === 'GET' && path.startsWith('/api/v1/') && !path.startsWith('/api/v1/auth/') && !verifiedDocuments.has(loaderId)) {
    result.earlyReads.push({ stage, path: path.replace(/[0-9a-f-]{36}/gi, '{id}') })
  }
})
const route = path => new URL(path, base).href
await context.route('**/api/**', request => {
  const method = request.request().method(), path = new URL(request.request().url()).pathname
  if (['HEAD', 'GET', 'OPTIONS'].includes(method) || (method === 'POST' && /^\/api\/v1\/auth\/web\/(login|renew|logout)$/.test(path))) return request.continue()
  result.blockedWrites++
  return request.abort('blockedbyclient')
})
page.on('request', req => {
  const path = new URL(req.url()).pathname
  if (req.method() !== 'GET' || !path.startsWith('/api/v1/') || path.startsWith('/api/v1/auth/')) return
  domainReads++
  if (path === '/api/v1/profile') profileReads++
  if (path === '/api/v1/me/phone-number') phoneReads++
})
async function readForm(selector, email, projectCount, modal) {
  await page.waitForFunction(({ selector, email, projectCount, modal }) => {
    const root = document.querySelector(selector)
    if (!root || root.querySelector('input[type=email]')?.value !== email ||
        !root.querySelector('input[type=text][required]')?.value ||
        !root.textContent.includes('phụ trách (' + projectCount + ')') ||
        root.querySelectorAll('span.inline-flex.items-center.bg-amber-50').length !== projectCount) return false
    if (modal) {
      const phone = root.querySelector('input[aria-label="Số điện thoại liên hệ"]')
      return !!phone?.value && !['Đang tải…', 'Không đọc được'].includes(phone.value)
    }
    const org = [...root.querySelectorAll('label')].find(label => label.textContent.trim() === 'Đơn vị công tác')?.nextElementSibling?.value
    return !!org && !/Đang đọc|Không tải|Không có quyền|Chưa có thông tin đơn vị/.test(org)
  }, { selector, email, projectCount, modal }, { timeout: 30000 })
}
try {
  await page.goto(route('/sup/profile'))
  await page.waitForURL(url => url.pathname === '/login')
  result.anonymous = { redirected: true, domainReads }
  for (const role of ['pm', 'sup']) {
    const email = process.env['RG_' + role.toUpperCase() + '_EMAIL']
    const password = process.env['RG_' + role.toUpperCase() + '_PASSWORD']
    if (!email || !password) throw Error('Missing role account.')
    stage = role + '-login'
    await page.locator('input[type=email]').fill(email)
    await page.locator('input[type=password]').fill(password)
    await page.locator('button[type=submit]').click()
    await page.waitForURL(url => url.pathname === '/' + role + '/dashboard')
    stage = role + '-wrong-role'
    const reads = profileReads
    await page.goto(route('/' + (role === 'pm' ? 'sup' : 'pm') + '/profile'))
    await page.waitForURL(url => url.pathname === '/' + role + '/dashboard')
    result.samples.push({ role, case: 'wrong-role-profile', redirected: true, profileGets: profileReads - reads })
    stage = role + '-profile'
    const catalog = page.waitForResponse(r => new URL(r.url()).pathname === '/api/v1/projects' && r.ok())
    const start = Date.now()
    await page.goto(route('/' + role + '/profile'))
    const data = await (await catalog).json()
    if (!Array.isArray(data.items) || data.nextCursor) throw Error('Expected complete project catalog for this fixture.')
    const count = data.items.length
    await readForm('main form', email, count, false)
    result.samples.push({ role, case: 'profile-direct', elapsed: Date.now() - start, projects: count })
    for (let i = 0; i < 3; i++) {
      stage = role + '-modal'
      const before = profileReads, phones = phoneReads
      const opened = Date.now()
      await page.locator('header button.group').click()
      await readForm('[role=dialog] form', email, count, true)
      result.samples.push({ role, case: 'profile-modal', elapsed: Date.now() - opened, projects: count,
        profileGets: profileReads - before, phoneGets: phoneReads - phones })
      await page.getByRole('dialog').locator('button[title="Đóng"]').click()
    }
    stage = role + '-logout'
    await page.locator('header button').filter({ hasText: /^logout$/ }).click()
    await page.waitForURL(url => url.pathname === '/login')
    await page.locator('input[type=email]').waitFor()
  }
} catch (error) {
  result.failure = { stage, type: error.name }
} finally {
  await browser.close()
  await appendFile(out, JSON.stringify(result) + '\n')
  console.log(JSON.stringify(result))
}
if (result.failure || result.blockedWrites || result.earlyReads.length ||
    result.samples.some(s => s.case === 'wrong-role-profile' && s.profileGets !== 0)) process.exitCode = 1
