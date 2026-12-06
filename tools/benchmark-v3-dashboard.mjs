import { appendFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'

const { values } = parseArgs({ options: {
  base: { type: 'string' }, role: { type: 'string' }, build: { type: 'string' }, projects: { type: 'string' },
  out: { type: 'string' }, timeout: { type: 'string', default: '120000' }, help: { type: 'boolean' },
} })
if (values.help) {
  console.log('node tools/benchmark-v3-dashboard.mjs --base <localhost preview> --role pm|sup --build <SHA> --projects <expected count> --out <raw.jsonl> [--timeout <ms>]')
  console.log('One fresh login per invocation. Set RG_PM_EMAIL/PASSWORD or RG_SUP_EMAIL/PASSWORD (RG_<ROLE>_EMAIL and RG_<ROLE>_PASSWORD). RG_PLAYWRIGHT_MODULE may point to an installed Playwright index.mjs. RG_CHROME_PATH may specify Chrome.')
  process.exit(0)
}
const base = new URL(values.base)
const { role, build, out } = values
const projects = Number(values.projects)
const timeout = Number(values.timeout)
if (!['localhost','127.0.0.1','[::1]'].includes(base.hostname) || !['http:','https:'].includes(base.protocol) ||
    base.username || base.password || !['pm','sup'].includes(role) || !build || !out ||
    !Number.isSafeInteger(projects) || projects < 0 || !Number.isSafeInteger(timeout) || timeout < 1) throw Error('Invalid arguments; see --help.')
const email = process.env[`RG_${role.toUpperCase()}_EMAIL`]
const password = process.env[`RG_${role.toUpperCase()}_PASSWORD`]
if (!email || !password) throw Error('Missing role credentials in environment.')
const { chromium } = await import(process.env.RG_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.RG_PLAYWRIGHT_MODULE).href : 'playwright')

// DOM checks mirror PMDashboard and SupDashboard. Only store counts, flags and timings.
function observeDashboard({ role, projects, action }) {
  const state = window.rgDashboard = { submit: null, T1: null, T2: null, click: null, sections: {} }
  const now = () => performance.timeOrigin + performance.now()
  const numeric = value => /^\d+$/.test(value ?? '')
  function observe() {
    const head = document.querySelector('main h1')
    if (!head || location.pathname !== `/${role}/dashboard`) return requestAnimationFrame(observe)
    const root = role === 'pm' ? head.closest('.pm-dashboard') : document.querySelector('main')
    if (!root) return requestAnimationFrame(observe)
    const text = root.innerText
    let sections, first, broken
    if (role === 'pm') {
      const kpis = [...root.querySelectorAll('.pm-kpi-value')].map(el => el.textContent.trim())
      const rows = [...root.querySelectorAll('button')].filter(el => el.textContent.includes('Xử Lý'))
      const reporterRows = rows.filter(el => {
        const code = el.parentElement.querySelector('span.font-mono')?.textContent
        const shown = el.parentElement.querySelector('.truncate')?.textContent.split('•')[0].trim()
        return Object.hasOwn(window.rgReporters ?? {}, code) && shown === window.rgReporters[code]
      })
      const repairRows = (text.match(/Quy mô kỹ thuật:/g) || []).length
      state.visibleRepairs = [...root.querySelectorAll('span.break-all')].map(el => ({
        id: el.textContent.trim(),
        count: Number(el.closest('.grid')?.textContent.match(/• (\d+) hạng mục TCVN/)?.[1]),
      }))
      const clockRows = root.querySelectorAll('button[title="Gửi yêu cầu xin gia hạn SLA"]').length
      const clockEmpty = text.includes('Không có đồng hồ thời hạn nào trong CSDL.')
      sections = {
        survey: numeric(kpis[0]), ai: numeric(kpis[1]), citizenCount: numeric(kpis[2]), repairCount: numeric(kpis[3]),
        citizenRows: numeric(kpis[2]) && (kpis[2] === '0' ? text.includes('Không có ca người dân trong CSDL.') :
          rows.length === Math.min(3, Number(kpis[2])) && reporterRows.length === rows.length),
        repairRows: numeric(kpis[3]) && (kpis[3] === '0' ? text.includes('Không có đợt sửa chữa trong CSDL.') : repairRows === Math.min(3, Number(kpis[3]))),
        repairPlanning: !text.includes('Đang tải kế hoạch gói…') && !text.includes('Không đọc được kế hoạch từ máy chủ.'),
        clocks: clockEmpty || clockRows > 0,
      }
      first = kpis.some(numeric) || sections.clocks
      broken = !!root.querySelector('[role="alert"]') || /Không tải được (kế hoạch|phát hiện|phản ánh|thời hạn xử lý|đợt sửa chữa)|Còn thêm đồng hồ chưa nạp hết/.test(text)
      state.kpis = kpis.map(value => numeric(value) ? Number(value) : null)
      // Current fetchPackagesFromApi generates these titles and fixes total_items to 1.
      state.generatedRepairRows = repairRows > 0 && /Gói sửa chữa công trình #\d+/.test(text) && text.includes('1 hạng mục TCVN')
    } else {
      const labels = [...root.querySelectorAll('span')]
      const metric = label => labels.find(el => el.textContent === label)?.parentElement.nextElementSibling?.firstElementChild?.textContent.trim()
      const projectCount = root.querySelector('select')?.options.length - 1
      const activity = [...root.querySelectorAll('h3')].find(el => el.textContent === 'Hoạt động gần đây')?.parentElement.nextElementSibling
      const repairRows = [...root.querySelectorAll('span')].filter(el => /^\d+ hạng mục$/.test(el.textContent))
      state.repairDisplays = ['Đã nghiệm thu đóng hồ sơ', 'Đang xử lý / Chờ nghiệm thu']
        .map(label => labels.find(el => el.textContent === label)?.nextElementSibling?.textContent.trim() ?? null)
      const catalog = projectCount === projects && (projectCount > 0 || text.includes('Dữ liệu cập nhật lúc') || repairRows.length === 2)
      sections = {
        catalog, active: numeric(metric('Dự án đang bảo hành')), warranty: numeric(metric('Dự án sắp hết hạn (≤30 ngày)')),
        openDefects: numeric(metric('Khiếm khuyết đang mở')),
        length: projects === 0 || (text.includes('Tổng chiều dài tuyến hiện hành:') && !text.includes('(chưa đủ dự án)')),
        repair: repairRows.length === 2,
        activities: !!activity && (activity.textContent.includes('Không có hoạt động nào trong CSDL.') || !!activity.querySelector('p.text-slate-700')),
      }
      first = (projectCount > 0 || catalog) && sections.active
      broken = !!root.querySelector('[role="alert"]')
    }
    state.sections = sections
    state.sourceError = broken
    if (first && !state.T1) state.T1 = now()
    const settled = !root.querySelector('[role="status"]') && !text.includes('Đang tải hoạt động từ máy chủ...')
    if (broken && settled) { state.terminal = 'source-error-or-partial'; return }
    // Missing overview fields can persist after the final summary; preserve the failed sections.
    if (role === 'sup' && sections.repair && settled && !Object.values(sections).every(Boolean)) {
      state.terminal = 'incomplete-scope-or-overview'; return
    }
    if (!broken && Object.values(sections).every(Boolean)) { state.T2 = now(); return }
    requestAnimationFrame(observe)
  }
  document.addEventListener('submit', event => {
    if (event.isTrusted && location.pathname === '/login' && !state.submit) {
      state.submit = now()
      requestAnimationFrame(observe)
    }
  }, true)
  document.addEventListener('click', event => {
    if (state.T2 && event.isTrusted && event.target.closest('button')?.textContent.includes(action)) state.click = now()
  }, true)
}

const action = role === 'pm' ? 'Gom Đợt Sửa Chữa Mới' : 'Thẩm duyệt đợt sửa'
const hash = value => createHash('sha256').update(value).digest('hex').slice(0, 16)
const uuid = /[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/gi
const result = { at: new Date().toISOString(), base: base.origin, role, build, projects, mode: 'cold-login', viewport: [1920,1080] }
const browser = await chromium.launch(process.env.RG_CHROME_PATH ? { executablePath: process.env.RG_CHROME_PATH } : { channel: 'chrome' })
const requests = new Map()
let measurement = {}, ack, stage = 'login'
try {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1920, height: 1080 } })
  const page = await context.newPage()
  page.setDefaultTimeout(timeout)
  const session = await context.newCDPSession(page)
  await session.send('Network.enable')
  await session.send('Network.setCacheDisabled', { cacheDisabled: true })
  result.browser = browser.version()
  session.on('Network.requestWillBeSent', event => {
    const url = new URL(event.request.url)
    if (url.origin !== base.origin || !url.pathname.startsWith('/api/')) return
    const path = url.pathname.replace(uuid, ':id')
    const scopeId = url.pathname.match(/\/projects\/([a-f0-9-]{36})(?:\/|$)/i)?.[1] ?? url.searchParams.get('projectId')
    requests.set(event.requestId, { method: event.request.method, path, scope: scopeId ? hash(scopeId) : undefined,
      signature: hash(url.pathname + url.search), start: event.wallTime * 1000, mono: event.timestamp })
  })
  for (const name of ['responseReceived','loadingFinished','loadingFailed']) {
    session.on('Network.' + name, event => {
      const row = requests.get(event.requestId)
      if (!row) return
      const at = row.start + (event.timestamp - row.mono) * 1000
      if (name === 'responseReceived') { row.status = event.response.status; row.headersAt = at }
      else { row.end = at; row.bytes = event.encodedDataLength; row.failed = name === 'loadingFailed' }
    })
  }
  const catalogIds = new Set()
  const reads = []
  const reportersByCase = new Map()
  const packagePages = new Map()
  const itemPages = new Map()
  const partialResponses = new Set()
  const dashboardOverview = new Map()
  const dashboardRepair = new Map()
  let collectDashboardSources = true
  page.on('response', response => {
    const url = new URL(response.url())
    if (!collectDashboardSources || url.origin !== base.origin || !response.ok()) return
    const catalog = url.pathname === '/api/v1/projects'
    const repair = role === 'pm' && /\/projects\/[^/]+\/repair-packages$/.test(url.pathname)
    const items = role === 'pm' && url.pathname.match(/\/repair-packages\/([^/]+)\/items$/)?.[1]
    const caseId = role === 'pm' && url.pathname.match(/\/cases\/([a-f0-9-]{36})\/reports$/i)?.[1]
    const overview = role === 'sup' && url.pathname === '/api/v1/projects/overviews'
    const summary = role === 'sup' && /\/reports\/summary$/.test(url.pathname)
    const timeline = role === 'sup' && /\/reports\/timeline$/.test(url.pathname)
    if (!catalog && !repair && !items && !caseId && !overview && !summary && !timeline) return
    reads.push(response.json().then(async body => {
      if (overview) {
        const expected = url.searchParams.getAll('ids')
        if (Array.isArray(body)) for (const row of body) dashboardOverview.set(hash(row.projectId), {
          lengthAvailability: row.lengthAvailability ?? null, lengthPresent: Number.isFinite(row.totalLengthMeters),
        })
        if (!Array.isArray(body) || body.length !== expected.length || expected.some(id => !body.some(row =>
          row.projectId === id && Array.isArray(row.warranties) && row.lengthAvailability === 'AVAILABLE' &&
          Number.isFinite(row.totalLengthMeters) && row.openDefects?.availability === 'AVAILABLE' && Number.isFinite(row.openDefects.value)))) {
          partialResponses.add('incomplete-overview')
        }
        return
      }
      if (summary) {
        if (Array.isArray(body.metrics)) dashboardRepair.set(hash(body.projectId), body.metrics
          .filter(metric => metric.code === 'repairItemsByStatus')
          .map(metric => ({ availability: metric.availability, status: metric.dimensions?.status ?? null, value: metric.value ?? null })))
        if (body.projectId !== url.pathname.split('/')[4]) partialResponses.add('summary-project-mismatch')
        if (!Array.isArray(body.metrics)) partialResponses.add('summary-metrics-missing')
        else if (body.metrics.some(metric => metric.code === 'repairItemsByStatus' && !Number.isFinite(metric.value))) partialResponses.add('repair-summary-unavailable')
        return
      }
      if (!Array.isArray(body.items)) { partialResponses.add('invalid-page'); return }
      if (catalog) for (const item of body.items) catalogIds.add(hash(item.projectId))
      if (repair || items) {
        const table = repair ? packagePages : itemPages
        const key = repair ? url.pathname.split('/')[4] : items
        const pages = table.get(key) ?? { ids: new Set(), requested: new Set(), cursors: [] }
        pages.requested.add(url.searchParams.get('cursor'))
        if (body.nextCursor) pages.cursors.push(body.nextCursor)
        for (const item of body.items) if (typeof item.id === 'string') pages.ids.add(item.id)
        table.set(key, pages)
      }
      if (caseId) {
        const names = reportersByCase.get(caseId) ?? new Set()
        for (const item of body.items) if (item.reporterDisplayName) names.add(item.reporterDisplayName)
        reportersByCase.set(caseId, names)
        if (!body.nextCursor) {
          const [first = ''] = names
          const display = names.size > 1 ? `${first} (+${names.size - 1} người)` : first
          await page.evaluate(([code, name]) => {
            window.rgReporters ??= {}
            window.rgReporters[code] = name
          }, ['#CAS-' + caseId.slice(0, 8).toUpperCase(), display])
        }
      }
    }).catch(() => partialResponses.add('invalid-page')))
  })
  await page.addInitScript(observeDashboard, { role, projects, action })
  await page.goto(new URL('/login', base).href, { waitUntil: 'domcontentloaded' })
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill(password)
  try {
    await page.locator('button[type=submit]').click()
    await page.waitForURL(url => url.pathname === `/${role}/dashboard`)
    stage = 'dashboard'
    await page.waitForFunction(() => window.rgDashboard.T2 || window.rgDashboard.terminal)
    if (await page.evaluate(() => !!window.rgDashboard.T2)) {
      collectDashboardSources = false
      stage = 'click'
      await page.getByRole('button', { name: new RegExp(action) }).click()
      await page.waitForURL(url => url.pathname === `/${role}/proposals`)
      await page.getByRole('heading', { name: 'Danh mục gói đề xuất sửa chữa kỹ thuật' }).waitFor()
      ack = await page.evaluate(() => performance.timeOrigin + performance.now())
    }
  } catch (error) { result.failure = { stage, type: error.name } }
  finally { measurement = await page.evaluate(() => window.rgDashboard) }
  await Promise.all(reads)
  result.scope = { count: catalogIds.size, fingerprint: hash([...catalogIds].sort().join(',')) }
  if (role === 'sup') result.scopeMetrics = [...catalogIds].sort().map(project => ({ project,
    overview: dashboardOverview.get(project) ?? null, repair: dashboardRepair.get(project) ?? null }))
  const issues = [...partialResponses]
  if (role === 'pm' && measurement.generatedRepairRows) issues.push('repair-item-count-generated')
  if (role === 'pm' && measurement.T2) {
    const pages = [...packagePages.values(), ...itemPages.values()]
    if (pages.some(page => page.cursors.some(cursor => !page.requested.has(cursor)))) issues.push('repair-page-truncated')
    const count = [...packagePages.values()].reduce((total, page) => total + page.ids.size, 0)
    if (count !== measurement.kpis[3]) issues.push('repair-list-count')
    if (!measurement.generatedRepairRows && measurement.visibleRepairs.some(row => itemPages.get(row.id)?.ids.size !== row.count)) issues.push('repair-item-count')
  }
  if (catalogIds.size !== projects) issues.push('project-count')
  const beforeT2 = [...requests.values()].filter(r => r.end <= measurement.T2 && r.status >= 200 && r.status < 300 && !r.failed)
  if (!beforeT2.some(r => r.path === '/api/v1/projects') && measurement.T2) issues.push('catalog-missing')
  const suffixes = role === 'pm' ? ['/survey-plans','/ai-mock-runs','/cases','/clocks','/repair-packages'] : ['/reports/summary','/reports/timeline']
  if (measurement.T2) for (const suffix of suffixes) {
    const matched = beforeT2.filter(r => r.path === (suffix === '/cases' ? '/api/v1/cases' : '/api/v1/projects/:id' + suffix))
    const scopes = new Set(matched.map(r => r.scope))
    if ([...catalogIds].some(id => !scopes.has(id))) issues.push('scope' + suffix)
  }
  result.validationIssues = issues
} catch (error) {
  // Playwright messages can contain rendered user data and login details.
  result.failure = { stage, type: error.name }
} finally {
  const { submit, T1, T2, click, visibleRepairs, ...flags } = measurement || {}
  const verified = T2 && result.validationIssues?.length === 0
  const rows = [...requests.values()]
  const login = rows.find(r => r.method === 'POST' && r.path === '/api/v1/auth/web/login' && r.status >= 200 && r.status < 300)
  const catalogRead = rows.some(r => r.path === '/api/v1/projects' && r.status >= 200 && r.status < 300 && r.end <= T1)
  const markers = { loginResponse: login?.end, T1: catalogRead ? T1 : null, observedFullDom: T2,
    T2: verified ? T2 : null, T3: verified && ack ? click : null, click, destinationMounted: ack }
  result.flags = flags
  result.timingMs = Object.fromEntries(Object.entries(markers).map(([key, time]) => [key, time && submit ? Math.round(time - submit) : null]))
  function counts(at) {
    const started = rows.filter(r => r.start <= at)
    const ended = started.filter(r => r.end <= at)
    return { started: started.length, gets: started.filter(r => r.method === 'GET').length, finished: ended.length,
      failed: ended.filter(r => r.failed || r.status >= 400).length, completedBytes: ended.reduce((n, r) => n + (r.bytes || 0), 0) }
  }
  result.api = Object.fromEntries(Object.entries({ preSubmit: submit, ...markers, window: Infinity })
    .map(([key, time]) => [key, time ? counts(time) : null]))
  result.requests = rows.map(({ mono, start, end, headersAt, ...row }) => ({
    ...row, startMs: submit ? Math.round(start - submit) : null, headersMs: headersAt && submit ? Math.round(headersAt - submit) : null,
    endMs: end && submit ? Math.round(end - submit) : null,
  }))
  await browser.close()
  await appendFile(out, JSON.stringify(result) + '\n')
  console.log(JSON.stringify({ role, build, timingMs: result.timingMs, flags, issues: result.validationIssues, failure: result.failure }))
  if (!result.timingMs.T3) process.exitCode = 1
}
