import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { QueryClient } from '@tanstack/react-query'
import { transform } from 'esbuild'

const stripImports = (src) => src.replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\r?\n?/gm, '')

let moduleSeq = 0
async function loadCatalog(apiGet, getAuthState, client) {
  const src = await readFile(new URL('../src/api/services/projectCatalog.ts', import.meta.url), 'utf8')
  const { code } = await transform(stripImports(src), { loader: 'ts', format: 'esm' })
  const key = '__g03CatalogDeps_' + (++moduleSeq)
  globalThis[key] = {
    queryOptions: (o) => o,
    apiClient: { get: apiGet },
    webQueryClient: client,
    useAuthStore: { getState: getAuthState },
  }
  const header = `const { queryOptions, apiClient, webQueryClient, useAuthStore } = globalThis['${key}']\n`
  return import('data:text/javascript;base64,' + Buffer.from(header + code).toString('base64'))
}

test('readProjectCatalog validates duplicate IDs, empty nextCursor, repeated cursors, and preserves BE asOf', async () => {
  const auth = { isAuthenticated: true, authEpoch: 3, user: { id: 'sup-1', role: 'SUPERVISOR' } }

  // 1. Valid 2-page read preserves BE asOf
  const client1 = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  let calls = 0
  const mod1 = await loadCatalog(
    async (_url, { params }) => {
      calls++
      if (!params.cursor) {
        return { data: { items: [{ projectId: 'p1', projectCode: 'P1', name: 'A', status: 'ACTIVE' }], nextCursor: 'c2', asOf: '2026-12-06T08:00:00Z' } }
      }
      return { data: { items: [{ projectId: 'p2', projectCode: 'P2', name: 'B', status: 'ACTIVE' }], nextCursor: null, asOf: '2026-12-06T08:01:00Z' } }
    },
    () => auth,
    client1,
  )
  const res = await mod1.readProjectCatalog()
  assert.equal(calls, 2)
  assert.equal(res.items.length, 2)
  assert.equal(res.asOf, '2026-12-06T08:01:00Z')

  // 2. Duplicate ID across pages throws
  const client2 = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const mod2 = await loadCatalog(
    async (_url, { params }) => {
      if (!params.cursor) return { data: { items: [{ projectId: 'P1', projectCode: 'P1', name: 'A', status: 'ACTIVE' }], nextCursor: 'c2' } }
      return { data: { items: [{ projectId: 'p1', projectCode: 'P1', name: 'Dup', status: 'ACTIVE' }], nextCursor: null } }
    },
    () => auth,
    client2,
  )
  await assert.rejects(() => mod2.readProjectCatalog(), /trùng ID/)

  // 3. Empty string nextCursor throws contract error
  const client3 = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const mod3 = await loadCatalog(
    async () => ({ data: { items: [{ projectId: 'p1', projectCode: 'P1', name: 'A', status: 'ACTIVE' }], nextCursor: '' } }),
    () => auth,
    client3,
  )
  await assert.rejects(() => mod3.readProjectCatalog(), /sai contract/)

  // 4. Repeated cursor throws
  const client4 = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const mod4 = await loadCatalog(
    async (_url, { params }) => {
      const id = params.cursor ? 'p2' : 'p1'
      return { data: { items: [{ projectId: id, projectCode: id, name: id, status: 'ACTIVE' }], nextCursor: 'loop' } }
    },
    () => auth,
    client4,
  )
  await assert.rejects(() => mod4.readProjectCatalog(), /bị lặp/)
})

test('the Supervisor dashboard uses the B02 summary and the clock widget gates its empty state', async () => {
  const supDashSrc = await readFile(new URL('../src/pages/(sup)/SupDashboard.tsx', import.meta.url), 'utf8')
  const dashboardSrc = await readFile(new URL('../src/pages/(pm)/dashboard/OperationsDashboard.tsx', import.meta.url), 'utf8')
  const dashboardStateSrc = await readFile(new URL('../src/pages/(pm)/dashboard/useOperationsDashboardState.ts', import.meta.url), 'utf8')
  const clocksSrc = await readFile(new URL('../src/pages/(pm)/dashboard/OperationalClocksWidget.tsx', import.meta.url), 'utf8')

  assert.ok(supDashSrc.includes('<OperationsDashboard role="sup"'))
  assert.ok(dashboardStateSrc.includes("'GetPortfolioOperationsSummary'"))
  assert.ok(dashboardSrc.includes('count(data?.totals?.[field])'))
  assert.ok(dashboardSrc.includes('new Date(data.asOf)'))
  assert.ok(clocksSrc.includes('!loading && !error'))
})

test('B08 restarts pagination across Vietnam midnight and calculates refresh from server time', async () => {
  const auth = { isAuthenticated: true, authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }
  const seen = []
  const mod = await loadCatalog(async (_, { params }) => {
    seen.push(params.cursor)
    const old = seen.length === 1
    return { data: {
      items: [{ projectId: old ? 'expired' : 'current' }],
      asOf: old ? '2026-12-16T16:59:59Z' : '2026-12-16T17:00:01Z',
      nextCursor: old ? 'old+/=' : null,
    } }
  }, () => auth, new QueryClient())
  assert.equal(mod.catalogRefreshDelay('2026-12-16T16:59:59Z'), 2000)
  assert.equal(mod.catalogDay('2026-12-16T16:59:59Z'), '2026-12-16')
  assert.equal(mod.catalogDay('2026-12-16T17:00:00Z'), '2026-12-17')
  assert.equal(mod.catalogDay('2026-12-17T17:00:00Z'), '2026-12-18')
  assert.equal(mod.catalogRefreshDelay(null), undefined)
  const result = await mod.readProjectCatalog()
  assert.deepEqual(seen, [undefined, 'old+/=', undefined])
  assert.deepEqual(result.items.map(item => item.projectId), ['current'])
})
