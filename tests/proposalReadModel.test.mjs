import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
const concurrency = await readFile(new URL('../src/utils/mapConcurrent.ts', import.meta.url), 'utf8')
const { code: concurrencyCode } = await transform(concurrency, { loader: 'ts', format: 'esm' })
const { mapConcurrent } = await import('data:text/javascript;base64,' + Buffer.from(concurrencyCode).toString('base64'))

const requests = []
globalThis.proposalReadDependencies = {
  mapConcurrent,
  useAuthStore: { getState: () => ({ authEpoch: 1 }) },
  projectMembersQuery: (actor, projectId) => ({
    queryKey: ['project-members', ...actor, projectId, false],
    queryFn: async () => [{ userId: 'pm', displayName: 'Người lập' }],
  }),
  webQueryClient: { fetchQuery: options => options.queryFn() },
  isOfficeRead: () => false,
  repairWorkflowService: {
    packages: async () => [{ id: 'package', defectId: 'defect' }],
    coverage: async () => ({ scopes: [{ obligationId: 'obligation', from: 10, to: 20, offsetFrom: 0, offsetTo: 1 }] }),
    items: async () => [{ id: 'item', obligationId: 'obligation', mode: 'Normal', state: 'AwaitingApproval' }],
  },
  apiClient: {
    async get(path) {
      requests.push(path)
      return { data: path.includes('/items/') ? { plannedQuantity: 20, plannedUnit: 'm2' } : { name: 'Gói thật', createdBy: 'pm' } }
    },
  },
}
const source = await readFile(new URL('../src/api/services/proposalReadModel.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'esm' })
const bindings = 'const { mapConcurrent, useAuthStore, projectMembersQuery, webQueryClient, isOfficeRead, warmOfficeQuery, repairWorkflowService, apiClient } = globalThis.proposalReadDependencies\n'
const model = await import('data:text/javascript;base64,' + Buffer.from(bindings + code).toString('base64'))
const { readProposalPackages } = model

test('the catalog exposes authoritative statuses and totals without waiting for optional reads', async t => {
  const optional = Promise.withResolvers()
  const dependencies = globalThis.proposalReadDependencies
  const planning = t.mock.method(dependencies.apiClient, 'get', () => optional.promise)
  const coverage = t.mock.method(dependencies.repairWorkflowService, 'coverage', () => optional.promise)
  const projects = [{ id: 'project', name: 'Dự án' }]
  const rows = await model.readProposalPackageRows(projects)
  const view = model.presentProposalPackage(rows[0], true, undefined, undefined)
  assert.equal(view.view.status, 'SUBMITTED')
  assert.equal(view.view.total_items, 1)
  assert.equal(planning.mock.callCount(), 0)
  assert.equal(coverage.mock.callCount(), 0)

  const planned = model.readProposalPlanning(rows)
  const scoped = model.readProposalCoverage(projects)
  optional.resolve({ data: { name: 'Gói thật', createdBy: 'pm' }, scopes: [] })
  const enriched = model.presentProposalPackage(rows[0], true, (await planned)[0], (await scoped)[0])
  assert.equal(enriched.view.title, 'Gói thật')
  assert.equal(enriched.view.created_by_name, 'Người lập')
  assert.equal(enriched.view.status, view.view.status)
  assert.equal(enriched.view.total_items, view.view.total_items)
})

test('Dashboard reads items of visible packages and shares those reads with the proposals list', async t => {
  const dependencies = globalThis.proposalReadDependencies
  const cache = new Map()
  const run = options => options.queryFn({ signal: new AbortController().signal })
  t.mock.method(dependencies.webQueryClient, 'fetchQuery', options => {
    const key = JSON.stringify(options.queryKey)
    if (!cache.has(key)) cache.set(key, run(options))
    return cache.get(key)
  })
  const packages = t.mock.method(dependencies.repairWorkflowService, 'packages', async () =>
    ['a', 'b', 'c', 'd'].map(id => ({ id, version: '1' })))
  const items = t.mock.method(dependencies.repairWorkflowService, 'items', async (_project, id) => [{ id: 'item-' + id }])
  const actor = '1:pm:PROJECT_MANAGER'
  const projects = [{ id: 'project', name: 'Dự án' }]

  const catalog = await dependencies.webQueryClient.fetchQuery(model.repairPackageCatalogQuery(actor, 'ALL', projects))
  assert.equal(catalog.length, 4)
  assert.equal(items.mock.callCount(), 0)
  const visible = await run(model.repairPackageItemsQuery(actor, 'ALL', projects, catalog.slice(0, 3)))
  assert.deepEqual(visible.map(row => row.items[0].id), ['item-a', 'item-b', 'item-c'])
  assert.equal(items.mock.callCount(), 3)
  const all = await run(model.repairPackageRowsQuery(actor, 'ALL', projects))
  assert.deepEqual(all.map(row => row.items[0].id), ['item-a', 'item-b', 'item-c', 'item-d'])
  assert.equal(items.mock.callCount(), 4)
  assert.equal(packages.mock.callCount(), 1)

  const open = (scope = actor, project = 'project', version = '1') =>
    dependencies.webQueryClient.fetchQuery(model.repairPackageItemListQuery(scope, project, 'a', version))
  assert.equal(model.presentProposalPackage(all[0], true).view.package_version, '1')
  assert.equal((await open())[0].id, 'item-a')
  assert.equal(items.mock.callCount(), 4)
  await open(actor, 'project', '2')
  await open(actor, 'other', '1')
  await open('2:sup:SUPERVISOR')
  assert.equal(items.mock.callCount(), 7)
})

test('proposal catalog reads the package name and preserves state and scope without fetching item plan detail', async () => {
  const [row] = await readProposalPackages([{ id: 'project', name: 'Dự án' }], undefined, true)
  assert.equal(row.view.title, 'Gói thật')
  assert.equal(row.view.created_by_name, 'Người lập')
  assert.equal(row.view.status, 'SUBMITTED')
  assert.equal(row.view.chainage_display, '10–20 m · lệch 0–1 m')
  assert.deepEqual(requests, ['/projects/project/repair-packages/package/planning'])
})

test('the existing package detail reader retains planned quantities', async () => {
  requests.length = 0
  const [row] = await readProposalPackages([{ id: 'project', name: 'Dự án' }], undefined, false, 'package')
  assert.equal(row.view.technical_scope, 'Dự kiến 20 m2')
  assert.ok(requests.includes('/projects/project/repair-packages/package/items/item/planning'))
})

test('independent project catalogs overlap within the limit and preserve project order', async t => {
  const projects = ['a', 'b', 'c', 'd'].map(id => ({ id, name: id }))
  const pending = new Map(projects.map(({ id }) => [id, Promise.withResolvers()]))
  const started = []
  t.mock.method(globalThis.proposalReadDependencies.repairWorkflowService, 'packages', id => {
    started.push(id)
    return pending.get(id).promise
  })
  const read = readProposalPackages(projects, undefined, true)
  const release = id => pending.get(id).resolve([{ id: `package-${id}`, defectId: `defect-${id}` }])
  try {
    assert.deepEqual([...started], ['a', 'b', 'c'])
    release('b')
    await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual(started, ['a', 'b', 'c', 'd'])
  } finally {
    for (const { id } of projects) release(id)
    const rows = await read
    assert.deepEqual(rows.map(row => row.view.route_id), ['a', 'b', 'c', 'd'])
  }
})

test('projects with packages read independent coverage in parallel and retain result order', async t => {
  const projectIds = ['first', 'empty', 'second']
  const pending = new Map(projectIds.map(id => [id, Promise.withResolvers()]))
  const started = []
  t.mock.method(globalThis.proposalReadDependencies.repairWorkflowService, 'packages', async id =>
    id === 'empty' ? [] : [{ id: `package-${id}`, defectId: `defect-${id}` }])
  t.mock.method(globalThis.proposalReadDependencies.repairWorkflowService, 'coverage', id => {
    started.push(id)
    return pending.get(id).promise
  })

  const read = readProposalPackages(projectIds.map(id => ({ id, name: id })), undefined, true)
  try {
    await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual(started, ['first', 'second'])
  } finally {
    for (const id of projectIds.toReversed()) pending.get(id).resolve({ scopes: [] })
    assert.deepEqual((await read).map(row => row.view.route_id), ['first', 'second'])
  }
})

test('package coverage reads active members through the shared actor and project query', async t => {
  const dependencies = globalThis.proposalReadDependencies
  t.mock.method(dependencies.useAuthStore, 'getState', () => ({ authEpoch: 12, user: { id: 'actor', role: 'SUPERVISOR' } }))
  const fetch = t.mock.method(dependencies.webQueryClient, 'fetchQuery', options => options.queryFn())
  const [coverage] = await model.readProposalCoverage([{ id: 'project', name: 'Dự án' }])
  assert.deepEqual(fetch.mock.calls[0].arguments[0].queryKey, ['project-members', 12, 'actor', 'SUPERVISOR', 'project', false])
  assert.equal(coverage.members[0].displayName, 'Người lập')
})
