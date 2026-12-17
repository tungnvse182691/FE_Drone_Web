import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'
import { runInThisContext } from 'node:vm'
import { build } from 'esbuild'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const { outputFiles: [bundle] } = await build({
  stdin: {
    contents: `
      export { PMDashboard } from './src/pages/(pm)/PMDashboard'
      export { SupDashboard } from './src/pages/(sup)/SupDashboard'
      export { useAuthStore } from './src/store/authStore'
      export { pm12QueryOptions, pm12InfiniteQueryOptions, selectPm12Session } from './src/api/pm12'
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  jsx: 'automatic',
  platform: 'node',
  external: ['react', 'react-dom', 'react-router-dom', '@tanstack/react-query', 'axios', 'lucide-react', '@radix-ui/*'],
  format: 'cjs',
  define: { 'import.meta.env': '{}' },
  loader: { '.webp': 'dataurl' },
  plugins: [{
    name: 'ignore-css-in-markup-render',
    setup(build) {
      build.onLoad({ filter: /[.]css$/ }, () => ({ contents: 'export default {}', loader: 'js' }))
    },
  }],
  write: false,
})

const compiled = { exports: {} }
const require = createRequire(import.meta.url)
runInThisContext('(function (require, module, exports) {' + bundle.text + '\n})')(require, compiled, compiled.exports)
const { QueryClient, QueryClientProvider } = require('@tanstack/react-query')
const { MemoryRouter } = require('react-router-dom')
const { PMDashboard, SupDashboard, useAuthStore, pm12QueryOptions, pm12InfiniteQueryOptions, selectPm12Session } = compiled.exports

const projectId = '11111111-1111-4111-8111-111111111111'
const targetId = '22222222-2222-4222-8222-222222222222'
const project = {
  projectId, projectCode: 'DA01', name: 'Dự án Kênh Đông', openDefects: 7,
  warranties: [{ warrantyId: 'w1', scope: 'PROJECT', status: 'ACTIVE', warrantyEndDate: '2027-12-17' }],
}
const supervisor = { pendingApproval: 9, newPlans: 8, resubmittedPlans: 1, pendingAcceptance: 2 }
const pm = { verificationCases: 3, verifiedDefects: 7, pendingResults: 6, returnedPackages: 1 }
const items = [
  { id: 'job-1', projectId, sourceKind: 'REPAIR_PACKAGE', state: 'SUBMITTED', kind: 'NORMAL', targetId, title: 'Duyệt kế hoạch' },
  { id: 'job-2', projectId, sourceKind: 'CREW_TASK', state: 'IN_PROGRESS', targetId, title: 'Theo dõi hiện trường' },
]

function render(Dashboard, prefix, role, scoped = false, priorityRoute = false) {
  useAuthStore.getState().setSession({
    user: { id: 'operator', role, email: 'operator@example.test', displayName: 'Nguyễn Văn An' },
    mustChangePassword: false,
  })
  const session = selectPm12Session(useAuthStore.getState())
  const client = new QueryClient()
  const summary = pm12QueryOptions(session, 'GetPortfolioOperationsSummary', { projectIds: scoped ? [projectId] : undefined })
  client.setQueryData(summary.queryKey, { asOf: '2026-12-17T08:00:00Z', projects: [project], totals: { supervisor, pm } })
  if (scoped) {
    const priority = pm12InfiniteQueryOptions(session, 'ListProjectOperationsPriorities', { projectId, limit: 10 })
    client.setQueryData(priority.queryKey, { pages: [{ items }], pageParams: [undefined] })
  }
  const params = new URLSearchParams(scoped ? { projectId } : {})
  if (priorityRoute) params.set('tab', 'priorities')
  // Zustand uses the initial snapshot during server rendering.
  const initial = useAuthStore.getInitialState()
  const previous = { ...initial }
  Object.assign(initial, useAuthStore.getState())
  try {
    return renderToStaticMarkup(h(QueryClientProvider, { client },
      h(MemoryRouter, { initialEntries: [`/${prefix}/dashboard?${params}`] }, h(Dashboard))))
  } finally {
    Object.assign(initial, previous)
    client.clear()
  }
}

// These cases render actual components with preloaded read data. They do not call or substitute for the live API.
test('SUP portfolio lists authorized projects without scoped metrics or table labels', () => {
  const html = render(SupDashboard, 'sup', 'SUPERVISOR')
  const [, catalog] = html.match(/<section[^>]*aria-labelledby="sup-projects-title"[^>]*>(.*?)<\/section>/s)
  assert.match(catalog, /Dự án trong phạm vi.*Danh mục.*<ol[^>]*>.*Dự án Kênh Đông.*DA01.*Đang bảo hành/s)
  assert.match(catalog, new RegExp(`href="/sup/dashboard\\?projectId=${projectId}"`))
  assert.doesNotMatch(catalog, /STT|Việc cần xử lý|<footer/)
  assert.doesNotMatch(html, /Tình hình sửa chữa|Kế hoạch mới|Tiến độ công việc/)
})

test('SUP selected project shows the four live summary metrics and preserves server work order', () => {
  const html = render(SupDashboard, 'sup', 'SUPERVISOR', true)
  const [, metrics] = html.match(/<section[^>]*aria-label="Chỉ số giám sát"[^>]*>(.*?)<\/section>/s)
  assert.deepEqual([...metrics.matchAll(/<strong>(\d+)<\/strong><span>([^<]+)<\/span>/g)].map(match => match.slice(1)), [
    ['9', 'Chờ duyệt'], ['8', 'Kế hoạch mới'], ['1', 'Trình lại'], ['2', 'Chờ nghiệm thu'],
  ])
  assert.match(html, /Việc cần xử lý.*Duyệt kế hoạch.*Theo dõi hiện trường.*Tiến độ công việc/s)
  assert.ok(html.includes(`href="/sup/proposals/${targetId}?projectId=${projectId}&amp;source=r4"`))
  assert.doesNotMatch(html, /Dự án trong phạm vi<\/h2>/)
})

test('SUP standalone priority route preserves the selected project on its Back action', () => {
  const html = render(SupDashboard, 'sup', 'SUPERVISOR', true, true)
  assert.ok(html.includes(`href="/sup/dashboard?projectId=${projectId}"`))
  assert.match(html, /<h1>Việc ưu tiên<\/h1>.*Duyệt kế hoạch/s)
  assert.doesNotMatch(html, /Tình hình sửa chữa|Tiến độ công việc/)
})

test('PM portfolio shows handed-over projects and selected project shows PM-specific counts', () => {
  const all = render(PMDashboard, 'pm', 'PROJECT_MANAGER')
  const scoped = render(PMDashboard, 'pm', 'PROJECT_MANAGER', true)
  assert.match(all, /Dự án đã bàn giao.*Dự án \/ Bảo hành.*Lỗi đang mở.*Bảo hành đến 17\/12\/2027/s)
  assert.doesNotMatch(all, /Hồ sơ xác minh|Chờ hậu kiểm/)
  assert.match(scoped, /Hồ sơ xác minh.*Lỗi đã xác nhận.*Chờ hậu kiểm.*Gói cần chỉnh sửa.*Việc cần xử lý/s)
  assert.doesNotMatch(scoped, /Dự án đã bàn giao/)
})

test('SUP shared dashboard map uses the reference heading and alignment action', async () => {
  const map = await readFile(new URL('../src/pages/(pm)/dashboard/OperationsPortfolioMap.tsx', import.meta.url), 'utf8')
  assert.match(map, /const heading = 'Bản đồ dự án'/)
  assert.match(map, /projectNavigationPath\('\/sup\/alignment'/)
  assert.match(map, /'Tim tuyến'/)
})
