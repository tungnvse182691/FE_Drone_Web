// Run with Playwright available and a Vite bundle at the path passed on the command line.
const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium } = require('playwright')

const origin = 'https://office-support.test'
const north = '00000000-0000-4000-8000-000000000001'
const south = '00000000-0000-4000-8000-000000000002'
const denied = '00000000-0000-4000-8000-000000000003'
const projectRows = [
  { projectId: north, projectCode: 'QL14', name: 'Quốc lộ 14', status: 'ACTIVE' },
  { projectId: south, projectCode: 'DVB', name: 'Đường ven biển qua các xã phía nam', status: 'ACTIVE' },
]
const now = '2026-12-17T05:00:00Z'
const list = (items, nextCursor = null) => ({ asOf: now, items, nextCursor })
const notification = (id, fields = {}) => ({
  id, message: 'Nhiệm vụ cần đối chiếu', read: false, occurredAt: now,
  version: 'AAAAAAAAAAE=', priority: 'HIGH',
  metadata: { eventCode: 'TASK_ASSIGNED', projectId: north, taskCode: 'CV-42' }, ...fields,
})
const bundle = path.resolve(process.argv[2] || 'dist')

async function verify(browser, role, theme) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  const prefix = role === 'PM' ? '/pm' : '/sup'
  const user = { id: 'office-test-actor', displayName: 'Nguyễn Hải An', role: role === 'PM' ? 'PROJECT_MANAGER' : 'SUPERVISOR' }
  const apiCalls = []
  const writes = []
  const errors = []
  page.setDefaultTimeout(6000)
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(value => localStorage.setItem('roadguard.theme', value), theme)
  await page.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const endpoint = url.pathname
    if (url.origin !== origin) return route.abort()
    if (!endpoint.startsWith('/api/')) {
      return route.fulfill({ path: path.join(bundle, endpoint.startsWith('/assets/') ? endpoint.slice(1) : 'index.html') })
    }
    apiCalls.push(endpoint + url.search)
    if (request.method() !== 'GET') { writes.push(endpoint); return route.fulfill({ status: 405 }) }
    if (endpoint.endsWith('/auth/web/session')) {
      return route.fulfill({ json: { user, issuedAt: now, absoluteExpiresAt: null, idleExpiresAt: null, renewable: false, ticketLifetimeSeconds: 900, mustChangePassword: false } })
    }
    if (endpoint.endsWith('/notifications/operations')) {
      return route.fulfill({ json: url.searchParams.has('cursor')
        ? list([notification('notification-next', { message: 'Thông tin trang sau' })])
        : list([notification('notification-first')], 'next-notifications') })
    }
    if (endpoint.endsWith('/notifications/notification-first')) {
      return route.fulfill({ json: notification('notification-first'), headers: { etag: '"AAAAAAAAAAE="' } })
    }
    if (endpoint.endsWith('/notifications/notification-first/scope')) {
      return route.fulfill({ status: 403, json: { title: 'Forbidden' } })
    }
    if (endpoint.endsWith('/profile')) {
      return route.fulfill({ json: { userId: user.id, roleCode: role, username: 'office-test', status: 'ACTIVE', displayName: user.displayName, rowVersion: 'AAAAAAAAAAE=' } })
    }
    if (endpoint.endsWith('/organization')) return route.fulfill({ json: { organization: 'Hoàng Hải' } })
    if (endpoint.endsWith('/member-contacts')) return route.fulfill({ json: list([{ userId: user.id, organization: 'Hoàng Hải' }]) })
    if (endpoint.endsWith('/projects')) return route.fulfill({ json: list(projectRows) })
    if (endpoint.endsWith('/work-package')) return route.fulfill({ json: { warranties: [] } })
    if (endpoint.endsWith('/projects/overviews')) {
      return route.fulfill({ json: projectRows.map(row => ({ projectId: row.projectId, warranties: [] })) })
    }
    if (endpoint.endsWith('/offline/packages')) {
      const projectId = endpoint.split('/').at(-3)
      return route.fulfill({ json: list([{ projectId, id: 'pkg-' + projectId.slice(-1), sourceBatchId: 'batch-id' }]) })
    }
    if (endpoint.endsWith('/retention/evaluations')) {
      const projectId = endpoint.split('/').at(-3)
      return route.fulfill({ json: list([{ projectId, id: 'evaluation-' + projectId.slice(-1), status: 'RETAINED', policyVersion: 'v1' }]) })
    }
    if (endpoint.endsWith('/catalog/defect-types/admin') || endpoint.endsWith('/catalog/defect-types')) {
      return route.fulfill({ json: [{ code: 'CRACK', name: 'Nứt dọc', isActive: true, version: 'v1' }] })
    }
    return route.fulfill({ json: list([]) })
  })
  const go = (route) => page.goto(origin + prefix + route)
  const checkWidths = async () => {
    for (const width of [390, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 })
      await page.evaluate(() => document.fonts.ready)
      await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        await Promise.allSettled(document.getAnimations().filter(a => a.effect?.getComputedTiming().endTime < 1000).map(a => a.finished))
      })
      const dimensions = await page.locator('.office-support').evaluate(surface => ({
        content: surface.scrollWidth, available: surface.clientWidth, document: document.documentElement.scrollWidth,
      }))
      assert(dimensions.content <= dimensions.available + 1 && dimensions.document <= width,
        role + ' ' + theme + ' width ' + width + ' ' + page.url() + ' ' + JSON.stringify(dimensions))
      if (process.env.ROADGUARD_OFFICE_SUPPORT_SCREENSHOTS) {
        const route = new URL(page.url()).pathname.split('/').at(-1)
        await page.screenshot({ path: path.join(process.env.ROADGUARD_OFFICE_SUPPORT_SCREENSHOTS, [role, theme, route, width].join('-') + '.png'), fullPage: true })
      }
    }
  }
  try {
    await go('/notifications?projectId=' + north)
    await page.getByText('Nhiệm vụ cần đối chiếu', { exact: true }).waitFor()
    assert.equal(await page.locator('html').getAttribute('data-theme'), theme)
    await checkWidths()
    await page.getByRole('button', { name: 'Tải thêm thông báo' }).click()
    await page.getByText('Thông tin trang sau').waitFor()
    await Promise.all([
      page.waitForRequest(request => request.url().endsWith('/notification-first/scope')),
      page.getByRole('button', { name: 'Xem chi tiết', exact: true }).first().click(),
    ])
    await page.getByRole('button', { name: 'Quay lại hộp thư thông báo' }).click()
    assert(await page.getByText('Thông tin trang sau').isVisible())
    assert(apiCalls.some(call => call.includes('/notifications/operations?') && call.includes('projectId=' + north)))
    assert(apiCalls.some(call => call.includes('/notifications/operations?') && call.includes('cursor=next-notifications')))

    await go('/offline?tab=packages&projectId=' + north)
    await page.getByText('pkg-1', { exact: true }).waitFor()
    await checkWidths()
    assert.equal(await page.getByText('Chuẩn bị gói ngoại tuyến', { exact: true }).count(), role === 'PM' ? 0 : 1)
    await page.getByRole('combobox', { name: 'Dự án', exact: true }).selectOption(south)
    await page.getByText('pkg-2', { exact: true }).waitFor()
    assert.equal(await page.getByText('pkg-1', { exact: true }).count(), 0)
    await page.getByRole('button', { name: 'Đánh giá lưu trữ', exact: true }).click()
    await page.getByText('evaluation-2', { exact: true }).waitFor()
    const start = apiCalls.length
    await go('/offline?tab=packages&projectId=' + denied)
    await page.getByText('Không có quyền xem dự án', { exact: false }).first().waitFor()
    assert(!apiCalls.slice(start).some(call => call.includes('/offline/packages')))

    await go('/profile')
    const projects = page.getByRole('region', { name: 'Quyền truy cập dự án' })
    await projects.getByRole('link', { name: /Đường ven biển/ }).waitFor()
    await checkWidths()
    await projects.getByRole('searchbox').fill('duong ven')
    assert.equal(await projects.getByRole('link').count(), 1)
    assert.equal(await projects.getByRole('link').getAttribute('href'), prefix + '/projects/' + south)
    await page.getByRole('tab', { name: 'Đổi mật khẩu tài khoản' }).click()
    await page.getByLabel(/^Mật khẩu hiện tại/).waitFor()

    await go('/retention?projectId=' + south)
    await page.getByRole('button', { name: 'Xem hồ sơ' }).waitFor()
    const retained = page.getByRole('region', { name: 'Hồ sơ lưu trữ' })
    assert.equal(await retained.locator('li').count(), 1)
    await checkWidths()
    assert.equal(await retained.getByRole('button', { name: 'Thiết lập phong tỏa' }).count(), role === 'PM' ? 0 : 1)
    await page.getByRole('button', { name: 'Danh mục khiếm khuyết TCVN' }).click()
    await page.getByText('Nứt dọc', { exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Thêm loại hư hỏng' }).count(), role === 'PM' ? 0 : 1)
    assert.deepEqual(writes, [])
    assert.deepEqual(errors, [])
    console.log(role, theme, 'passed')
  } catch (error) {
    console.error(role, theme, page.url(), await page.locator('main').innerText().catch(() => ''), apiCalls)
    throw error
  } finally {
    await page.close()
  }
}

async function run() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    for (const role of ['PM', 'SUPERVISOR']) {
      for (const theme of ['light', 'dark']) await verify(browser, role, theme)
    }
  } finally {
    await browser.close()
  }
}

run().catch(error => { console.error(error); process.exitCode = 1 })
