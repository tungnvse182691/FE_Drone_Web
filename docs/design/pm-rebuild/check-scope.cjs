const { chromium } = require('playwright')
const { preview } = require('vite')
const assert = require('node:assert/strict')

async function login(browser, origin, role) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  await page.goto(origin + '/login')
  await page.locator('input:not([type=password]):visible').first().fill(process.env[role + '_EMAIL'])
  const password = page.locator('input[type=password]').first()
  await password.fill(process.env[role + '_PASSWORD'])
  await password.press('Enter')
  await page.waitForURL(url => url.pathname.startsWith(role === 'SUP' ? '/sup/' : '/pm/'))
  return page
}

async function catalog(page, order = false) {
  return page.evaluate(async sort => {
    const projects = [], seen = new Set()
    let cursor
    do {
      const params = new URLSearchParams({limit: '2'})
      if (sort) params.set('sort', 'name')
      if (cursor) params.set('cursor', cursor)
      const response = await fetch('/api/v1/projects?' + params)
      if (!response.ok) throw Error('Catalog HTTP ' + response.status)
      const data = await response.json()
      if (!Number.isFinite(Date.parse(data.asOf))) throw Error('Missing server asOf')
      projects.push(...data.items.map(item => item.projectId))
      cursor = data.nextCursor
      if (cursor && seen.has(cursor)) throw Error('Duplicate cursor')
      if (cursor) seen.add(cursor)
    } while (cursor)
    return projects
  }, order)
}

async function run() {
  const server = await preview({preview: {host: '127.0.0.1', port: 4294, strictPort: true}})
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const base = 'http://127.0.0.1:4294'
    const sets = []
    for (const role of ['SUP', 'PM', 'PM2']) {
      const page = await login(browser, base, role)
      const projects = await catalog(page)
      assert(projects.length > 0 && new Set(projects).size === projects.length)
      const sorted = await catalog(page, true)
      assert(sorted.length === projects.length && sorted.every(id => projects.includes(id)) && new Set(sorted).size === sorted.length)
      sets.push(projects)
      console.log(role, projects.length, 'unique projects')
      if (role === 'SUP') continue
      const allowed = projects.find(id => sets[0].includes(id))
      const denied = sets[0].find(id => !projects.includes(id))
      assert(allowed && denied, 'Requires both a handed-over and an out-of-scope QA project')
      const status = await page.evaluate(async ids => Promise.all(ids.map(async id =>
        (await fetch('/api/v1/projects/' + encodeURIComponent(id) + '/members')).status)), [allowed, denied])
      console.log(role, 'members', status)
      assert.equal(status[0], 200)
      assert([403, 404].includes(status[1]))
      await page.goto(base + '/pm/projects/' + denied)
      await page.getByText('Dự án không thuộc phạm vi tài khoản hiện tại.').waitFor()
      await page.goto(base + '/pm/dashboard?projectId=' + allowed)
      await page.locator('.pm-dashboard').waitFor()
      const nav = page.locator('.rg-office-navigation')
      await nav.getByRole('link', {name: 'Chính sách sửa nhanh'}).click()
      assert.equal(new URL(page.url()).searchParams.get('projectId'), allowed)
      await nav.getByRole('button', {name: /Điều phối hiện trường/}).click()
      await nav.getByRole('link', {name: 'Lịch công việc'}).click()
      await page.locator('.pm-calendar-target').waitFor()
      assert.equal(new URL(page.url()).searchParams.get('projectId'), allowed)
      assert.equal(await nav.locator('a[aria-current=page]').count(), 1)
    }
  } finally {
    await browser.close()
    server.httpServer.close()
  }
}
run().catch(error => { console.error(error.message.replace(/[0-9a-f-]{36}/gi, '[id]').slice(0, 300)); process.exitCode = 1 })
