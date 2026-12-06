import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { QueryCache, QueryClient, QueryObserver } from '@tanstack/query-core'

const source = await readFile(new URL('../src/api/queryClient.ts', import.meta.url), 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw error
  return ''
})
const { code } = await transform(source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
const { createWebQueryClient } = new Function('QueryCache', 'QueryClient', `${code.replace(/export\s*\{[^}]*\};?\s*$/, '')}; return { createWebQueryClient: typeof createWebQueryClient === 'function' ? createWebQueryClient : undefined }`)(QueryCache, QueryClient)
const invalidationSource = await readFile(new URL('../src/api/services/repairQueryInvalidation.ts', import.meta.url), 'utf8')
const { code: invalidationCode } = await transform(invalidationSource, { loader: 'ts', format: 'esm' })
const { invalidateRepairWorkflow } = await import(`data:text/javascript,${encodeURIComponent(invalidationCode)}`)
const projectSource = await readFile(new URL('../src/api/services/projectQueries.ts', import.meta.url), 'utf8')
const { code: projectCode } = await transform(projectSource.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
const { refreshProjectFacts } = await import(`data:text/javascript,${encodeURIComponent(projectCode)}`)

test('business data stays cached for ten minutes and has resource-specific freshness', () => {
  assert.equal(typeof createWebQueryClient, 'function')
  const client = createWebQueryClient()
  assert.equal(client.getDefaultOptions().queries.gcTime, 600_000)
  assert.equal(client.defaultQueryOptions({ queryKey: ['case-inbox'] }).staleTime, 30_000)
  for (const [resource, freshness] of [['project-list', 60_000], ['drone-registry', 120_000], ['ai-defect-type-catalog', 600_000]]) {
    assert.equal(client.defaultQueryOptions({ queryKey: [resource, 'scope'] }).staleTime, freshness)
  }
})

test('fresh revisit reuses cache and stale revisit replaces list membership with structural sharing', async () => {
  assert.equal(typeof createWebQueryClient, 'function')
  const client = createWebQueryClient()
  let calls = 0, finish
  const first = [{ id: 'same' }, { id: 'removed' }, { id: 'changed', status: 'OPEN' }]
  const next = [{ id: 'same' }, { id: 'new' }, { id: 'changed', status: 'CLOSED' }]
  const options = { queryKey: ['case-inbox', 'a'], queryFn: () => ++calls === 1 ? first : new Promise(resolve => { finish = resolve }) }
  try {
    await client.fetchQuery(options)
    await client.fetchQuery({ ...options, queryKey: ['case-inbox', 'b'], queryFn: () => [] })
    assert.equal(await client.fetchQuery(options), first)
    assert.equal(calls, 1)
    client.setQueryData(options.queryKey, first, { updatedAt: Date.now() - 31_000 })
    const observer = new QueryObserver(client, options)
    const unsubscribe = observer.subscribe(() => {})
    const request = client.fetchQuery(options)
    assert.equal(observer.getCurrentResult().data, first)
    assert.equal(observer.getCurrentResult().isFetching, true)
    finish(next)
    await request
    const updated = client.getQueryData(options.queryKey)
    assert.deepEqual(updated, next)
    assert.equal(updated[0], first[0])
    assert.deepEqual(client.getQueryData(['case-inbox', 'b']), [])
    unsubscribe()
    assert.equal(client.getQueryData(options.queryKey), updated)
  } finally { client.clear() }
})

test('an unused business query is evicted after ten minutes', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const client = createWebQueryClient()
  const queryKey = ['project-list', 1, 'sup', 'SUPERVISOR']
  const observer = new QueryObserver(client, { queryKey, queryFn: async () => ['project'] })
  const unsubscribe = observer.subscribe(() => {})
  try {
    await observer.refetch()
    t.mock.timers.tick(600_000)
    assert.deepEqual(client.getQueryData(queryKey), ['project'])
    unsubscribe()
    t.mock.timers.tick(599_999)
    assert.deepEqual(client.getQueryData(queryKey), ['project'])
    t.mock.timers.tick(1)
    assert.equal(client.getQueryState(queryKey), undefined)
  } finally {
    unsubscribe()
    client.clear()
  }
})

test('refetch retains cached data on connection errors and drops a denied resource only', async () => {
  assert.equal(typeof createWebQueryClient, 'function')
  const client = createWebQueryClient()
  const queryKey = ['case-reports', 'scope', 'case-1']
  const other = ['case-reports', 'scope', 'case-2']
  try {
    client.setQueryData(queryKey, ['private'])
    client.setQueryData(other, ['another case'])
    const historical = [...queryKey, 'older-version']
    const photo = ['case-report-photo', 'scope', 'case-1', 'report']
    client.setQueryData(historical, ['older private data'])
    client.setQueryData(photo, new Blob(['photo']))
    for (const status of [503, 403]) {
      await assert.rejects(client.fetchQuery({ queryKey, staleTime: 0, retry: false, queryFn: async () => {
        throw Object.assign(new Error('GET failed'), { response: { status } })
      } }))
      assert.deepEqual(client.getQueryData(queryKey), status === 503 ? ['private'] : undefined)
    }
    assert.deepEqual(client.getQueryData(other), ['another case'])
    assert.equal(client.getQueryData(historical), undefined)
    assert.equal(client.getQueryData(photo), undefined)
  } finally { client.clear() }
})

test('image cache evicts the oldest unused blobs and keeps an observed image', async () => {
  const client = createWebQueryClient()
  const options = id => ({
    queryKey: ['case-report-photo', 'scope', 'case', id],
    queryFn: async () => new Blob([String(id)]),
    meta: { image: true },
  })
  const observer = new QueryObserver(client, options(0))
  const unsubscribe = observer.subscribe(() => {})
  try {
    for (let id = 0; id < 26; id++) await client.fetchQuery(options(id))
    assert.equal(client.getQueryCache().findAll({ queryKey: ['case-report-photo'] }).length, 24)
    assert.equal(await observer.getCurrentResult().data.text(), '0')
    assert.equal(client.getQueryData(options(1).queryKey), undefined)
    assert.equal(await client.getQueryData(options(25).queryKey).text(), '25')
  } finally {
    unsubscribe()
    client.clear()
  }
})

test('image cache enforces the byte limit before reaching the image count limit', async () => {
  const client = createWebQueryClient()
  const bytes = new Uint8Array(17 * 1024 * 1024)
  try {
    for (const id of ['a', 'b', 'c']) {
      await client.fetchQuery({ queryKey: ['acceptance-photo', id], queryFn: async () => new Blob([bytes]), meta: { image: true } })
    }
    assert.equal(client.getQueryData(['acceptance-photo', 'a']), undefined)
    assert.equal(client.getQueryCache().findAll({ queryKey: ['acceptance-photo'] }).length, 2)
  } finally { client.clear() }
})

test('clearing the client cancels an in-flight read and discards the previous account data', async () => {
  const client = createWebQueryClient()
  const cachedKey = ['project-list', 1, 'account-a', 'SUPERVISOR']
  client.setQueryData(cachedKey, ['private'])
  let requestSignal
  const pending = client.fetchQuery({
    queryKey: ['case-inbox', '1:account-a:SUPERVISOR'],
    gcTime: 0,
    queryFn: ({ signal }) => {
      requestSignal = signal
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
    },
  })
  client.clear()
  await assert.rejects(pending)
  assert.equal(requestSignal.aborted, true)
  assert.equal(client.getQueryData(cachedKey), undefined)
  assert.equal(client.getQueryCache().findAll().length, 0)
})

test('confirmed repair writes invalidate related cached screens for the same account and project', () => {
  const client = createWebQueryClient()
  const scope = '1:pm:PROJECT_MANAGER'
  const affected = [
    ['repair-packages', scope, 'p1', ['p1']],
    ['repair-packages', scope, 'ALL', ['p1', 'p2']],
    ['field-task-page', scope, 'p1', 'ALL'],
    ['fasttrack-defects', 1, 'pm', 'PROJECT_MANAGER', 'p1'],
    ['pm-dashboard', 1, 'pm', 'PROJECT_MANAGER', 'repair-batches'],
  ]
  const unaffected = [
    ['repair-packages', scope, 'p2', ['p2']],
    ['repair-packages', scope, 'ALL', ['p2']],
    ['field-task-page', '2:other:PROJECT_MANAGER', 'p1', 'ALL'],
    ['fasttrack-defects', 1, 'pm', 'PROJECT_MANAGER', 'p2'],
    ['project-list', 1, 'pm', 'PROJECT_MANAGER'],
  ]
  try {
    for (const key of [...affected, ...unaffected]) client.setQueryData(key, ['last read'])
    invalidateRepairWorkflow(client, 1, 'pm', 'PROJECT_MANAGER', 'p1')
    for (const key of affected) {
      assert.equal(client.getQueryState(key).isInvalidated, true)
      assert.deepEqual(client.getQueryData(key), ['last read'])
    }
    for (const key of unaffected) assert.equal(client.getQueryState(key).isInvalidated, false)
  } finally { client.clear() }
})

test('a confirmed write starts a new read even while the first list GET is in flight', async () => {
  const client = createWebQueryClient()
  const queryKey = ['repair-packages', '1:pm:PROJECT_MANAGER', 'p1', ['p1']]
  const obsolete = Promise.withResolvers()
  const updated = Promise.withResolvers()
  let calls = 0
  const observer = new QueryObserver(client, {
    queryKey,
    queryFn: () => ++calls === 1 ? obsolete.promise : updated.promise,
  })
  const unsubscribe = observer.subscribe(() => {})
  try {
    assert.equal(calls, 1)
    invalidateRepairWorkflow(client, 1, 'pm', 'PROJECT_MANAGER', 'p1')
    assert.equal(calls, 2)
    updated.resolve(['confirmed'])
    await observer.refetch({ cancelRefetch: false })
    obsolete.resolve(['old'])
    await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual(client.getQueryData(queryKey), ['confirmed'])
  } finally {
    obsolete.resolve([])
    updated.resolve([])
    unsubscribe()
    client.clear()
  }
})

test('a confirmed repair write shares a new catalog read between active catalog and package rows', async () => {
  const client = createWebQueryClient()
  const prefix = ['repair-packages', '1:pm:PROJECT_MANAGER', 'p1', ['p1']]
  const catalog = { queryKey: [...prefix, 'catalog'], queryFn: async () => { catalogReads++; return ['package'] } }
  const items = { queryKey: [...prefix, 'items', 'package', 'version'], queryFn: async () => { itemReads++; return ['approved'] } }
  let catalogReads = 0, itemReads = 0
  const rows = new QueryObserver(client, {
    queryKey: prefix,
    queryFn: async () => {
      await client.fetchQuery(catalog)
      return client.fetchQuery(items)
    },
  })
  const itemView = new QueryObserver(client, items)
  const catalogView = new QueryObserver(client, catalog)
  client.setQueryData(prefix, ['awaiting approval'])
  client.setQueryData(catalog.queryKey, ['package'])
  client.setQueryData(items.queryKey, ['awaiting approval'])
  const unsubscribe = rows.subscribe(() => {})
  const unsubscribeItems = itemView.subscribe(() => {})
  const unsubscribeCatalog = catalogView.subscribe(() => {})
  try {
    invalidateRepairWorkflow(client, 1, 'pm', 'PROJECT_MANAGER', 'p1')
    const refreshed = await rows.refetch({ cancelRefetch: false, throwOnError: true })
    assert.deepEqual(refreshed.data, ['approved'])
    assert.equal(catalogReads, 1)
    assert.equal(itemReads, 1)
  } finally {
    unsubscribe()
    unsubscribeItems()
    unsubscribeCatalog()
    client.clear()
  }
})

test('fresh project facts expire on navigation after a confirmed geometry or warranty write', async () => {
  const client = createWebQueryClient()
  const actor = [1, 'supervisor', 'SUPERVISOR']
  const list = ['project-list', ...actor], detail = ['project-detail', ...actor, 'project']
  const other = ['project-detail', ...actor, 'other']
  try {
    for (const key of [list, detail, other]) client.setQueryData(key, ['before'])
    refreshProjectFacts(client, ...actor, 'project')
    for (const key of [list, detail]) {
      assert.equal(client.getQueryState(key).isInvalidated, true)
      assert.deepEqual(await client.fetchQuery({ queryKey: key, queryFn: async () => ['after'] }), ['after'])
    }
    assert.equal(client.getQueryState(other).isInvalidated, false)
  } finally { client.clear() }
})
