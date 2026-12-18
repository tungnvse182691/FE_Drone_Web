import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/config/navigationCore.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'esm' })
const modUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`
const nav = await import(modUrl)

test('getNavGroupsData isolates PM and SUP navigation trees', () => {
  const pmGroups = nav.getNavGroupsData('PROJECT_MANAGER')
  const supGroups = nav.getNavGroupsData('SUPERVISOR')

  assert.ok(pmGroups.length === 6)
  assert.ok(supGroups.length === 7)

  const pmPaths = pmGroups.flatMap((g) => (g.directPath ? [g.directPath] : g.items.map((i) => i.path)))
  const supPaths = supGroups.flatMap((g) => (g.directPath ? [g.directPath] : g.items.map((i) => i.path)))

  assert.ok(pmPaths.every((p) => p.startsWith('/pm/')))
  assert.ok(supPaths.every((p) => p.startsWith('/sup/')))
  assert.ok(supPaths.includes('/sup/drones'), 'SUP must include /sup/drones')
  assert.ok(!pmPaths.includes('/pm/drones'), 'PM must not have /pm/drones')
  assert.deepEqual(nav.getNavGroupsData(undefined), [])
})

test('isSubItemActive highlights alignment cleanly on /projects/:id/alignment without highlighting projects', () => {
  const pmProjects = { path: '/pm/projects' }
  const pmAlignment = { path: '/pm/alignment', matchPrefixes: ['/pm/alignment'] }

  assert.equal(nav.isSubItemActive('/pm/projects/prj-001', pmProjects), true)
  assert.equal(nav.isSubItemActive('/pm/projects/prj-001/alignment', pmProjects), false)
  assert.equal(nav.isSubItemActive('/pm/projects/prj-001/alignment', pmAlignment), true)
  assert.equal(nav.isSubItemActive('/sup/projects/prj-002/alignment', { path: '/sup/alignment', matchPrefixes: ['/sup/alignment'] }), true)
  assert.equal(nav.isSubItemActive('/sup/projects/prj-002/alignment', { path: '/sup/projects' }), false)
})

test('isSubItemActive resolves legacy aliases for PM and SUP', () => {
  const pmProposals = { path: '/pm/proposals', matchPrefixes: ['/pm/proposals', '/pm/work-packages', '/pm/repair-batches'] }
  const supProposals = { path: '/sup/proposals', matchPrefixes: ['/sup/proposals', '/sup/work-packages', '/sup/repair-batches', '/sup/approvals'] }
  const supSystem = { path: '/sup/system-control', matchPrefixes: ['/sup/system-control', '/sup/admin', '/sup/retention', '/sup/wf-12', '/sup/legal-hold'] }

  assert.equal(nav.isSubItemActive('/pm/work-packages/wp-12', pmProposals), true)
  assert.equal(nav.isSubItemActive('/sup/approvals/ap-9', supProposals), true)
  assert.equal(nav.isSubItemActive('/sup/wf-12', supSystem), true)
})

test('isFullBleedWorkspace identifies GIS map and AI split views cleanly', () => {
  assert.equal(nav.isFullBleedWorkspace('/pm/alignment'), true)
  assert.equal(nav.isFullBleedWorkspace('/pm/projects/12/alignment'), true)
  assert.equal(nav.isFullBleedWorkspace('/pm/ai-inbox'), true)
  assert.equal(nav.isFullBleedWorkspace('/sup/cases'), true)
  assert.equal(nav.isFullBleedWorkspace('/pm/defects/df-1/verify'), true)
  assert.equal(nav.isFullBleedWorkspace('/pm/surveys/sv-1/review'), true)
  assert.equal(nav.isFullBleedWorkspace('/pm/dashboard'), false)
  assert.equal(nav.isFullBleedWorkspace('/sup/drones'), false)
})

test('resolveRouteMeta builds accurate breadcrumbs for direct, list, and detail routes', () => {
  const dash = nav.resolveRouteMeta('/pm/dashboard', 'PROJECT_MANAGER')
  assert.equal(dash.pageTitle, 'Tổng quan')
  assert.equal(dash.breadcrumbs.length, 1)

  const prjDetail = nav.resolveRouteMeta('/pm/projects/123', 'PROJECT_MANAGER')
  assert.deepEqual(prjDetail.breadcrumbs, [
    { label: 'Tổng quan', href: '/pm/dashboard' },
    { label: 'Dự án & tuyến' },
    { label: 'Danh mục dự án', href: '/pm/projects' },
    { label: 'Chi tiết dự án' },
  ])

  const supApprove = nav.resolveRouteMeta('/sup/approvals/88', 'SUPERVISOR')
  assert.equal(supApprove.basePath, '/sup')
  assert.equal(supApprove.breadcrumbs.at(-1)?.label, 'Thẩm duyệt gói sửa chữa')
})

test('getAuthorizedCommandsData enforces strict RBAC isolation between PM and SUP', () => {
  const pmCommands = nav.getAuthorizedCommandsData('PROJECT_MANAGER')
  const supCommands = nav.getAuthorizedCommandsData('SUPERVISOR')
  const anonCommands = nav.getAuthorizedCommandsData(undefined)

  const pmRoutes = pmCommands.filter((c) => c.path)
  const supRoutes = supCommands.filter((c) => c.path)

  assert.ok(pmRoutes.length > 0)
  assert.ok(supRoutes.length > 0)
  assert.ok(pmRoutes.every((c) => c.path.startsWith('/pm/')))
  assert.ok(supRoutes.every((c) => c.path.startsWith('/sup/')))

  assert.equal(pmRoutes.some((c) => c.path === '/sup/drones' || c.label === 'Duyệt kế hoạch'), false)
  assert.equal(pmRoutes.some((c) => c.path === '/pm/surveys/create'), true)

  assert.equal(supRoutes.some((c) => c.path === '/sup/drones'), true)
  assert.equal(supRoutes.some((c) => c.label === 'Duyệt kế hoạch' && c.path === '/sup/proposals'), true)
  assert.equal(supRoutes.some((c) => c.path === '/pm/surveys/create'), false)

  assert.equal(anonCommands.every((c) => !c.path), true, 'Unauthenticated role gets zero route commands')
})

test('BUG-02 regression: reporting routes keep primary/secondary paths while synchronizing titles, breadcrumbs, and rolePrefix', async () => {
  const pmPrimary = nav.resolveRouteMeta('/pm/reports', 'PROJECT_MANAGER')
  const pmSecondary = nav.resolveRouteMeta('/pm/risk-analytics', 'PROJECT_MANAGER')
  const supPrimary = nav.resolveRouteMeta('/sup/risk-analytics', 'SUPERVISOR')
  const supSecondary = nav.resolveRouteMeta('/sup/reports', 'SUPERVISOR')

  assert.equal(pmPrimary.pageTitle, 'Báo cáo chỉ số')
  assert.equal(pmSecondary.pageTitle, 'Báo cáo KPI & Hồ sơ')
  assert.equal(pmSecondary.basePath, '/pm')

  assert.equal(supPrimary.pageTitle, 'Báo cáo chỉ số')
  assert.equal(supSecondary.pageTitle, 'Báo cáo KPI & Hồ sơ')
  assert.equal(supSecondary.basePath, '/sup')

  const riskHeaderSrc = await readFile(new URL('../src/pages/(sup)/risk-analytics/RiskHeader.tsx', import.meta.url), 'utf8')
  assert.equal(riskHeaderSrc.includes("to: '/sup/dashboard'"), false, 'RiskHeader must not hardcode /sup/dashboard')
  assert.ok(riskHeaderSrc.includes('`${rolePrefix}/dashboard`'), 'RiskHeader must build dashboard link from rolePrefix')
  assert.match(riskHeaderSrc, /rolePrefix = role === RoleCode.PROJECT_MANAGER \? '\/pm' : '\/sup'/)
  assert.ok(riskHeaderSrc.includes("rolePrefix + '/audit-trail' + scope"), 'History link must keep the role and project scope')

  const reportingMenuSrc = await readFile(new URL('../src/pages/(sup)/risk-analytics/ReportingMenu.tsx', import.meta.url), 'utf8')
  assert.ok(reportingMenuSrc.includes("auditPath={(isPM ? '/pm' : '/sup') + '/audit-trail'}"))

  const appSrc = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.ok(appSrc.includes('path="rpt-09"'), 'ResearchValidation /rpt-09 route must remain preserved')
})

test('PM menu opens operational views and isolates PM-only routes from Supervisor', () => {
  const links = role => nav.getNavGroupsData(role).flatMap(group => group.items?.map(item => item.path) ?? [])
  const pm = links('PROJECT_MANAGER')
  const sup = links('SUPERVISOR')
  for (const suffix of ['/ai-inbox?tab=ai-candidates', '/surveys?flightMode=b6', '/fast-track?view=results', '/field-tasks?view=policy']) {
    assert.ok(pm.includes('/pm' + suffix))
    assert.ok(!sup.includes('/sup' + suffix))
  }
  assert.ok(pm.includes('/pm/defects') && sup.includes('/sup/defects'))
  assert.ok(pm.includes('/pm/map') && sup.includes('/sup/map'))
})

test('PM and SUP sidebars share unified lifecycle order and consistent group placement', () => {
  const pmGroups = nav.getNavGroupsData('PROJECT_MANAGER')
  const supGroups = nav.getNavGroupsData('SUPERVISOR')

  const pmOrder = pmGroups.map((g) => g.title)
  const supOrder = supGroups.map((g) => g.title)
  assert.deepEqual(pmOrder, [
    'Tổng quan',
    'Dự án & tuyến',
    'Xử lý hư hỏng',
    'Điều phối hiện trường',
    'Sửa chữa',
    'Báo cáo & hồ sơ',
  ])
  assert.deepEqual(supOrder, [
    'Tổng quan',
    'Dự án & tuyến',
    'Xử lý hư hỏng',
    'Điều phối hiện trường',
    'Sửa chữa',
    'Báo cáo & hồ sơ',
    'Quản trị',
  ])

  const pmDamage = pmGroups.find((g) => g.title === 'Xử lý hư hỏng').items.map((i) => i.label)
  const supDamage = supGroups.find((g) => g.title === 'Xử lý hư hỏng').items.map((i) => i.label)
  assert.ok(pmDamage.includes('Kho lỗi') && pmDamage.includes('Kết quả hiện trường'))
  assert.ok(supDamage.includes('Kho lỗi') && supDamage.includes('Kết quả hiện trường'))
})
