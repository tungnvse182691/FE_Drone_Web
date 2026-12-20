import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import ts from 'typescript'

const source = await readFile(new URL('../src/config/navigationCore.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'esm' })
const modUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`
const nav = await import(modUrl)

function materializePattern(pattern) {
  return pattern
    .replace(/:batchId\b/g, 'batch-sample-01')
    .replace(/:id\b/g, 'item-sample-01')
}

test('getNavGroupsData isolates PM and SUP navigation trees', () => {
  const pmGroups = nav.getNavGroupsData('PROJECT_MANAGER')
  const supGroups = nav.getNavGroupsData('SUPERVISOR')

  assert.equal(pmGroups.length, 5)
  assert.equal(supGroups.length, 5)

  const pmPaths = pmGroups.flatMap((g) => (g.directPath ? [g.directPath] : g.items.map((i) => i.path)))
  const supPaths = supGroups.flatMap((g) => (g.directPath ? [g.directPath] : g.items.map((i) => i.path)))

  assert.ok(pmPaths.every((p) => p.startsWith('/pm/')))
  assert.ok(supPaths.every((p) => p.startsWith('/sup/')))
  assert.ok(supPaths.includes('/sup/drones'), 'SUP must include /sup/drones')
  assert.ok(!pmPaths.includes('/pm/drones'), 'PM must not have /pm/drones')
  assert.deepEqual(nav.getNavGroupsData(undefined), [])
})

test('PM and SUP list projects under Tổng quan and keep alignment as a standalone menu', () => {
  for (const [role, base] of [['PROJECT_MANAGER', '/pm'], ['SUPERVISOR', '/sup']]) {
    const groups = nav.getNavGroupsData(role)
    const overview = groups.find(group => group.id === 'dashboard')
    const alignment = groups.find(group => group.directPath === base + '/alignment')

    assert.deepEqual(overview.items.map(item => item.path), [base + '/dashboard', base + '/projects'])
    assert.equal(groups.indexOf(alignment), groups.indexOf(overview) + 1)
    assert.ok(groups.every(group => !group.items || group.items.length > 1))
    assert.ok(nav.isSubItemActive(base + '/projects/project-1/alignment', { id: alignment.id, path: alignment.directPath }))
    assert.ok(!nav.isSubItemActive(base + '/projects/project-1/alignment', overview.items[1]))
  }
})

test('Kho lỗi opens the dossier directly and owns its sidebar entry and breadcrumb', async () => {
  const path = '/pm/defect-stock/defect-1'
  const role = 'PROJECT_MANAGER'
  const items = nav.getNavGroupsData(role).flatMap(group => group.items ?? [])
  const stock = items.find(item => item.id === 'pm-defect-stock')
  const inbox = items.find(item => item.id === 'pm-ai-inbox')
  assert.equal(nav.matchRouteNode(path, role)?.node.parentId, 'pm-defect-stock')
  assert.ok(nav.isSubItemActive(path, stock))
  assert.ok(!nav.isSubItemActive(path, inbox))
  assert.equal(nav.matchRouteNode(path, 'SUPERVISOR'), null)

  const stockSrc = await readFile(new URL('../src/pages/(pm)/DefectStock.tsx', import.meta.url), 'utf8')
  assert.ok(stockSrc.includes("to={'/pm/defect-stock/' + encodeURIComponent(item.id)"))
  assert.doesNotMatch(stockSrc, /<AppDialog|<AppDrawer|\/pm\/ai-inbox\/defects\//)
})

test('AI experimentation deep links remain available without navigation commands', () => {
  for (const [role, base] of [['PROJECT_MANAGER', '/pm'], ['SUPERVISOR', '/sup']]) {
    for (const path of [`${base}/research-validation`, `${base}/rpt-09`]) {
      assert.equal(nav.matchRouteNode(path, role)?.node.permission, 'PM_OR_SUPERVISOR')
      assert.equal(nav.resolveRouteMeta(path, role).sidebarItemId, null)
      assert.ok(!nav.getNavGroupsData(role).some(group => group.items?.some(item => item.path === path)))
      assert.ok(!nav.getAuthorizedCommandsData(role).some(command => command.path === path))
    }
  }
})

test('100% of rendered /pm and /sup routes in App.tsx map to an explicit ROUTE_REGISTRY node', async () => {
  const appSrc = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
  const app = ts.createSourceFile('App.tsx', appSrc, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const routes = []
  function visit(node, role) {
    const opening = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null
    if (opening?.tagName.getText(app) === 'Route') {
      const attributes = opening.attributes.properties.filter(ts.isJsxAttribute)
      const path = attributes.find(item => item.name.getText(app) === 'path')?.initializer
      const element = attributes.find(item => item.name.getText(app) === 'element')?.initializer
      if (path && ts.isStringLiteral(path)) {
        if (path.text === '/pm' || path.text === '/sup') role = path.text
        else if (!element?.getText(app).includes('<Navigate')) routes.push({ role, path: path.text })
      }
      if (ts.isJsxElement(node)) node.children.forEach(child => visit(child, role))
      return
    }
    ts.forEachChild(node, child => visit(child, role))
  }
  visit(app)
  assert.deepEqual(routes.filter(route => route.path.endsWith('/landing') || route.path === 'landing'), [
    { role: undefined, path: '/landing' },
  ])
  const scopedRoutes = role => routes.filter(route => route.role === role).map(route => role + '/' + route.path)
  const pmRoutes = scopedRoutes('/pm')
  const supRoutes = scopedRoutes('/sup')

  assert.ok(pmRoutes.length >= 40, `Expected >=40 PM routes, got ${pmRoutes.length}`)
  assert.ok(supRoutes.length >= 40, `Expected >=40 SUP routes, got ${supRoutes.length}`)

  for (const pattern of pmRoutes) {
    const sample = materializePattern(pattern)
    const meta = nav.resolveRouteMeta(sample, 'PROJECT_MANAGER')
    assert.notEqual(meta.routeId, 'pm-unknown', `PM route ${pattern} (${sample}) must exist in PM_ROUTE_REGISTRY`)
    assert.equal(meta.basePath, '/pm')
  }

  for (const pattern of supRoutes) {
    const sample = materializePattern(pattern)
    const meta = nav.resolveRouteMeta(sample, 'SUPERVISOR')
    assert.notEqual(meta.routeId, 'sup-unknown', `SUP route ${pattern} (${sample}) must exist in SUP_ROUTE_REGISTRY`)
    assert.equal(meta.basePath, '/sup')
  }
})

test('Every ancestor breadcrumb across ALL PM and SUP routes is a valid clickable role-safe route (no fake group labels)', () => {
  for (const node of nav.ROUTE_REGISTRY) {
    const patterns = [node.pattern, ...(node.aliases ?? [])]
    const expectedPrefix = node.role === 'SUPERVISOR' ? '/sup/' : '/pm/'
    for (const pattern of patterns) {
      const sample = materializePattern(pattern)
      const meta = nav.resolveRouteMeta(sample, node.role)
      assert.ok(meta.breadcrumbs.length >= 1, `${sample} must have at least 1 breadcrumb`)
      assert.equal(meta.breadcrumbs[0].isHome, true, `${sample} first crumb must be Home`)
      const last = meta.breadcrumbs[meta.breadcrumbs.length - 1]
      assert.equal(last.isCurrent, true, `${sample} last crumb must be current`)
      assert.equal(last.href, undefined, `${sample} current crumb must not link to itself`)

      for (let i = 0; i < meta.breadcrumbs.length - 1; i++) {
        const ancestor = meta.breadcrumbs[i]
        assert.ok(
          typeof ancestor.href === 'string' && ancestor.href.startsWith(expectedPrefix),
          `${sample} ancestor "${ancestor.label}" must have valid role-scoped href (got ${String(ancestor.href)})`,
        )
        assert.notEqual(ancestor.href, '#')
        assert.equal(ancestor.href.includes('javascript:'), false)
        assert.notEqual(ancestor.href, sample, `${sample} ancestor must not link to itself`)

        const ancestorMatch = nav.matchRouteNode(ancestor.href, node.role)
        assert.ok(
          ancestorMatch,
          `${sample} ancestor href "${ancestor.href}" must resolve to a valid route for ${node.role}`,
        )
      }
    }
  }
})

test('isSubItemActive highlights alignment cleanly on /projects/:id/alignment without highlighting projects', () => {
  const pmProjects = { id: 'pm-projects', path: '/pm/projects' }
  const pmAlignment = { id: 'pm-alignment', path: '/pm/alignment', matchPrefixes: ['/pm/alignment'] }
  const supProjects = { id: 'sup-projects', path: '/sup/projects' }
  const supAlignment = { id: 'sup-alignment', path: '/sup/alignment', matchPrefixes: ['/sup/alignment'] }

  assert.equal(nav.isSubItemActive('/pm/projects/prj-001', pmProjects), true)
  assert.equal(nav.isSubItemActive('/pm/projects/prj-001/alignment', pmProjects), false)
  assert.equal(nav.isSubItemActive('/pm/projects/prj-001/alignment', pmAlignment), true)
  assert.equal(nav.isSubItemActive('/sup/projects/prj-002/alignment', supAlignment), true)
  assert.equal(nav.isSubItemActive('/sup/projects/prj-002/alignment', supProjects), false)
})

test('isSubItemActive resolves legacy aliases for PM and SUP', () => {
  const pmProposals = { id: 'pm-proposals', path: '/pm/proposals', matchPrefixes: ['/pm/proposals', '/pm/work-packages', '/pm/repair-batches'] }
  const supProposals = { id: 'sup-proposals', path: '/sup/proposals', matchPrefixes: ['/sup/proposals', '/sup/work-packages', '/sup/repair-batches', '/sup/approvals'] }
  const supSystem = { id: 'sup-system-control', path: '/sup/system-control', matchPrefixes: ['/sup/system-control', '/sup/admin', '/sup/retention', '/sup/wf-12', '/sup/legal-hold'] }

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

test('resolveRouteMeta builds clickable business breadcrumbs with dynamic entity labels', () => {
  const dash = nav.resolveRouteMeta('/pm/dashboard', 'PROJECT_MANAGER')
  assert.equal(dash.pageTitle, 'Tổng quan')
  assert.equal(dash.breadcrumbs.length, 1)
  assert.equal(dash.breadcrumbs[0].isHome, true)
  assert.equal(dash.breadcrumbs[0].isCurrent, true)

  const prjDetail = nav.resolveRouteMeta('/pm/projects/123', 'PROJECT_MANAGER', {
    currentLabel: 'QL1A-BH-01 · Tuyến QL1A',
  })
  assert.deepEqual(
    prjDetail.breadcrumbs.map((b) => ({ label: b.label, href: b.href })),
    [
      { label: 'Tổng quan', href: '/pm/dashboard' },
      { label: 'Danh mục dự án', href: '/pm/projects' },
      { label: 'QL1A-BH-01 · Tuyến QL1A', href: undefined },
    ],
  )

  const prjAlign = nav.resolveRouteMeta('/pm/projects/123/alignment', 'PROJECT_MANAGER', {
    dynamicLabels: { project: 'QL1A-BH-01' },
  })
  assert.equal(prjAlign.sidebarItemId, 'pm-alignment')
  assert.deepEqual(
    prjAlign.breadcrumbs.map((b) => ({ label: b.label, href: b.href })),
    [
      { label: 'Tổng quan', href: '/pm/dashboard' },
      { label: 'Danh mục dự án', href: '/pm/projects' },
      { label: 'QL1A-BH-01', href: '/pm/projects/123' },
      { label: 'Tim tuyến & Phân đoạn', href: undefined },
    ],
  )

  const supApprove = nav.resolveRouteMeta('/sup/approvals/88', 'SUPERVISOR', {
    currentLabel: 'RP-2026-014',
  })
  assert.equal(supApprove.basePath, '/sup')
  assert.deepEqual(
    supApprove.breadcrumbs.map((b) => ({ label: b.label, href: b.href })),
    [
      { label: 'Tổng quan', href: '/sup/dashboard' },
      { label: 'Phê duyệt gói', href: '/sup/proposals' },
      { label: 'RP-2026-014', href: undefined },
    ],
  )

  // Cross-role path must never leak foreign role breadcrumbs
  const crossRole = nav.resolveRouteMeta('/sup/projects/123', 'PROJECT_MANAGER')
  assert.equal(crossRole.basePath, '/pm')
  assert.equal(crossRole.dashboardPath, '/pm/dashboard')
  assert.ok(crossRole.breadcrumbs.every((b) => !b.href || b.href.startsWith('/pm/')))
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

  assert.equal(pmRoutes.some((c) => c.path === '/sup/drones' || c.label.includes('Phê duyệt gói')), false)
  assert.equal(pmRoutes.some((c) => c.path === '/pm/surveys/create'), true)

  assert.equal(supRoutes.some((c) => c.path === '/sup/drones'), true)
  assert.equal(supRoutes.some((c) => c.label === 'Phê duyệt gói'), true)
  assert.equal(supRoutes.some((c) => c.path === '/pm/surveys/create'), false)

  assert.equal(anonCommands.every((c) => !c.path), true, 'Unauthenticated role gets zero route commands')
})

test('BUG-02 & Global Breadcrumb regression: reporting routes keep asymmetry and no duplicate in-page breadcrumbs exist', async () => {
  const pmPrimary = nav.resolveRouteMeta('/pm/reports', 'PROJECT_MANAGER')
  const pmSecondary = nav.resolveRouteMeta('/pm/risk-analytics', 'PROJECT_MANAGER')
  const supPrimary = nav.resolveRouteMeta('/sup/risk-analytics', 'SUPERVISOR')
  const supSecondary = nav.resolveRouteMeta('/sup/reports', 'SUPERVISOR')

  assert.equal(pmPrimary.pageTitle, 'Báo cáo KPI')
  assert.equal(pmSecondary.pageTitle, 'Báo cáo KPI & Hồ sơ')
  assert.equal(pmSecondary.basePath, '/pm')
  assert.equal(pmSecondary.breadcrumbs[1].href, '/pm/reports')

  assert.equal(supPrimary.pageTitle, 'Báo cáo KPI & Rủi ro')
  assert.equal(supSecondary.pageTitle, 'Báo cáo KPI & Hồ sơ')
  assert.equal(supSecondary.basePath, '/sup')
  assert.equal(supSecondary.breadcrumbs[1].href, '/sup/risk-analytics')

  const riskHeaderSrc = await readFile(new URL('../src/pages/(sup)/risk-analytics/RiskHeader.tsx', import.meta.url), 'utf8')
  assert.equal(riskHeaderSrc.includes("to: '/sup/dashboard'"), false, 'RiskHeader must not hardcode /sup/dashboard')
  assert.equal(riskHeaderSrc.includes('breadcrumbs='), false, 'RiskHeader must not render in-page breadcrumbs')

  const researchHeaderSrc = await readFile(new URL('../src/pages/(sup)/research/ResearchHeader.tsx', import.meta.url), 'utf8')
  assert.equal(researchHeaderSrc.includes("to: '/sup/dashboard'"), false, 'ResearchHeader must not hardcode /sup/dashboard')

  const pageHeaderSrc = await readFile(new URL('../src/components/ui/PageHeader.tsx', import.meta.url), 'utf8')
  assert.equal(pageHeaderSrc.includes('<Breadcrumb'), false, 'PageHeader must not render duplicate in-page Breadcrumb')

  const acceptanceSrc = await readFile(new URL('../src/pages/(sup)/AcceptanceList.tsx', import.meta.url), 'utf8')
  assert.equal(acceptanceSrc.includes('aria-label="Breadcrumb"'), false, 'AcceptanceList must not render duplicate breadcrumb')

  const droneReviewSrc = await readFile(new URL('../src/pages/(pm)/DroneMissionAIReview.tsx', import.meta.url), 'utf8')
  assert.equal(droneReviewSrc.includes('aria-label="Breadcrumb"'), false, 'DroneMissionAIReview must not render duplicate breadcrumb')

  const reportingMenuSrc = await readFile(new URL('../src/pages/(sup)/risk-analytics/ReportingMenu.tsx', import.meta.url), 'utf8')
  assert.ok(reportingMenuSrc.includes("isPM ? 'Báo cáo KPI' : 'Báo cáo KPI & Rủi ro'"))

  const appSrc = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.ok(appSrc.includes('path="rpt-09"'), 'ResearchValidation /rpt-09 route must remain preserved')
})
