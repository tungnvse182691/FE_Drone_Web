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

test('SupDashboard, useSupDashboardState, and OperationalClocksWidget eliminate fake KPI/SLA/asOf', async () => {
  const supDashSrc = await readFile(new URL('../src/pages/(sup)/SupDashboard.tsx', import.meta.url), 'utf8')
  const supStateSrc = await readFile(new URL('../src/pages/(sup)/dashboard/useSupDashboardState.ts', import.meta.url), 'utf8')
  const clocksSrc = await readFile(new URL('../src/pages/(pm)/dashboard/OperationalClocksWidget.tsx', import.meta.url), 'utf8')

  // SupDashboard must use readRepairItemCounts and never initialize fake { confirmed: 0, other: 0 } directly
  assert.ok(supDashSrc.includes('readRepairItemCounts'))
  assert.equal(supDashSrc.includes('const repairItems = { confirmed: 0, other: 0 }'), false)

  // useSupDashboardState must read BE asOf from projectCatalogOptions, never fabricate from dataUpdatedAt
  assert.ok(supStateSrc.includes('projectCatalogOptions'))
  assert.equal(supStateSrc.includes('catalogQuery.dataUpdatedAt'), false)

  // OperationalClocksWidget must guard "Đúng hạn toàn bộ" with !loading && !error
  assert.ok(clocksSrc.includes('!loading && !error'))
})
