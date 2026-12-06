import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { QueryClient, QueryObserver } from '@tanstack/react-query'

const source = await readFile(new URL('../src/api/officeWarmup.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'cjs' })

function fixture(t) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const module = { exports: {} }
  const callbacks = new Map()
  let id = 0
  const window = {
    setTimeout(callback) { callbacks.set(++id, callback); return id },
    clearTimeout(timer) { callbacks.delete(timer) },
  }
  const document = new EventTarget()
  document.querySelector = () => null
  document.querySelectorAll = () => []
  const auth = { isAuthenticated: true, user: { role: 'PM' } }
  new Function('module', 'useAuthStore', 'RoleCode', 'webQueryClient', 'window', 'document', code)(
    module, { getState: () => auth }, { PROJECT_MANAGER: 'PM' }, queryClient, window, document,
  )
  const scheduler = module.exports
  t.after(() => { scheduler.resetOfficeWarmup(); queryClient.clear() })
  const tick = async () => {
    const entry = callbacks.entries().next().value
    if (entry) { callbacks.delete(entry[0]); entry[1]() }
    await new Promise(resolve => setImmediate(resolve))
  }
  return { scheduler, queryClient, document, tick }
}

test('a visible query joins in-flight prefetch and can start a queued read immediately', async t => {
  const { scheduler, queryClient, tick } = fixture(t)
  const started = []
  const releases = new Map()
  const options = ['a', 'b', 'c', 'd'].map(id => ({
    queryKey: [id],
    queryFn: ({ signal }) => scheduler.runOfficeRead(signal, () => {
      started.push(id)
      return new Promise(resolve => releases.set(id, () => resolve(id)))
    }),
  }))
  scheduler.registerOfficeMenu(['/pm/projects'], async () => ({
    warmOfficeMenu: signal => Promise.all(options.map(option => scheduler.warmOfficeQuery(option, signal))),
  }))
  scheduler.startOfficeWarmup()
  await tick()
  assert.deepEqual(started, ['a', 'b', 'c'])
  const unobserve = new QueryObserver(queryClient, options[3]).subscribe(() => {})
  t.after(unobserve)
  await tick()
  assert.deepEqual(started, ['a', 'b', 'c', 'd'])
  for (const release of releases.values()) release()
  await tick()
  assert.equal(queryClient.getQueryData(['d']), 'd')
})

test('video playback preserves a running GET and defers the next background GET', async t => {
  const { scheduler, queryClient, document, tick } = fixture(t)
  const video = { paused: true, seeking: false }
  document.querySelectorAll = () => [video]
  const started = []
  let firstSignal, complete
  scheduler.registerOfficeMenu(['/pm/surveys'], async () => ({
    warmOfficeMenu: async signal => {
      await scheduler.warmOfficeQuery({
        queryKey: ['running'],
        queryFn: ({ signal }) => scheduler.runOfficeRead(signal, () => {
          firstSignal = signal
          return new Promise(resolve => { complete = resolve })
        }),
      }, signal)
      await scheduler.warmOfficeQuery({
        queryKey: ['next'],
        queryFn: ({ signal }) => scheduler.runOfficeRead(signal, async () => {
          started.push('next')
          return 'second'
        }),
      }, signal)
    },
  }))
  scheduler.startOfficeWarmup()
  await tick()
  video.paused = false
  document.dispatchEvent(new Event('play'))
  assert.equal(firstSignal.aborted, false)
  complete('first')
  await tick()
  assert.equal(queryClient.getQueryData(['running']), 'first')
  assert.deepEqual(started, [])
  video.paused = true
  await tick()
  assert.deepEqual(started, ['next'])
})

test('changing route and writing preserve in-flight prefetch and defer new background reads', async t => {
  const { scheduler, queryClient, tick } = fixture(t)
  const started = []
  const releases = new Map()
  const options = ['a', 'b', 'c', 'd'].map(id => ({
    queryKey: [id],
    queryFn: ({ signal }) => scheduler.runOfficeRead(signal, () => {
      started.push(id)
      return new Promise(resolve => releases.set(id, () => resolve(id)))
    }),
  }))
  scheduler.registerOfficeMenu(['/pm/projects'], async () => ({
    warmOfficeMenu: signal => Promise.all(options.map(option => scheduler.warmOfficeQuery(option, signal))),
  }))
  scheduler.startOfficeWarmup()
  await tick()
  scheduler.officeRouteChanged('/pm/proposals')
  let finishWrite
  const write = scheduler.runOfficeWrite(() => new Promise(resolve => { finishWrite = resolve }))
  // A foreground GET can outlast the write and still hold the budget.
  let finishRead
  const foreground = scheduler.runOfficeRead(new AbortController().signal,
    () => new Promise(resolve => { finishRead = resolve }))
  releases.get('a')()
  await tick()
  assert.equal(queryClient.getQueryData(['a']), 'a')
  assert.deepEqual(started, ['a', 'b', 'c'])
  finishWrite()
  await write
  await tick()
  assert.deepEqual(started, ['a', 'b', 'c'])
  finishRead()
  await foreground
  await tick()
  assert.deepEqual(started, ['a', 'b', 'c', 'd'])
  for (const release of releases.values()) release()
})

test('a paused video seek defers prefetch and a fresh query does not dispatch a GET', async t => {
  const { scheduler, queryClient, document, tick } = fixture(t)
  const video = { paused: true, seeking: true }
  document.querySelectorAll = () => [video]
  const fetched = []
  const options = ['fresh', 'missing'].map(id => ({
    queryKey: [id],
    staleTime: 60_000,
    queryFn: ({ signal }) => scheduler.runOfficeRead(signal, async () => { fetched.push(id); return id }),
  }))
  queryClient.setQueryData(['fresh'], 'cached')
  scheduler.registerOfficeMenu(['/pm/projects'], async () => ({
    warmOfficeMenu: signal => Promise.all(options.map(option => scheduler.warmOfficeQuery(option, signal))),
  }))
  scheduler.startOfficeWarmup()
  await tick()
  assert.deepEqual(fetched, [])
  video.seeking = false
  await tick()
  assert.deepEqual(fetched, ['missing'])
  assert.equal(queryClient.getQueryData(['fresh']), 'cached')
})

test('seeking keeps an in-flight GET and defers the next background GET', async t => {
  const { scheduler, queryClient, document, tick } = fixture(t)
  const video = { paused: true, seeking: false }
  document.querySelectorAll = () => [video]
  const started = []
  let complete
  let firstSignal
  scheduler.registerOfficeMenu(['/pm/projects'], async () => ({
    warmOfficeMenu: async signal => {
      await scheduler.warmOfficeQuery({
        queryKey: ['first'],
        queryFn: ({ signal }) => scheduler.runOfficeRead(signal, () => {
          firstSignal = signal
          return new Promise(resolve => { complete = resolve })
        }),
      }, signal)
      await scheduler.warmOfficeQuery({
        queryKey: ['next'],
        queryFn: ({ signal }) => scheduler.runOfficeRead(signal, async () => { started.push('next'); return true }),
      }, signal)
    },
  }))
  scheduler.startOfficeWarmup()
  await tick()
  video.seeking = true
  document.dispatchEvent(new Event('seeking'))
  assert.equal(firstSignal.aborted, false)
  complete('data')
  await tick()
  assert.equal(queryClient.getQueryData(['first']), 'data')
  assert.deepEqual(started, [])
  video.seeking = false
  await tick()
  assert.deepEqual(started, ['next'])
})

test('a completed read from the previous session cannot repopulate the cache', async t => {
  const { scheduler, queryClient, tick } = fixture(t)
  let release
  const options = { queryKey: ['session', 1], queryFn: () => new Promise(resolve => { release = resolve }) }
  scheduler.registerOfficeMenu(['/pm/personnel'], async () => ({
    warmOfficeMenu: signal => scheduler.warmOfficeQuery(options, signal),
  }))
  scheduler.startOfficeWarmup()
  await tick()
  scheduler.resetOfficeWarmup()
  queryClient.clear()
  release('old-session')
  await tick()
  assert.equal(queryClient.getQueryData(options.queryKey), undefined)
  assert.equal(performance.getEntriesByName('roadguard:warm-ready:/pm/personnel').length, 0)
})
