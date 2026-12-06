import type { FetchInfiniteQueryOptions, FetchQueryOptions, QueryFunctionContext, QueryKey } from '@tanstack/react-query'
import { useAuthStore } from '../store/authStore'
import { RoleCode } from '../types/enums'
import { webQueryClient } from './queryClient'

type OfficeModule = { warmOfficeMenu?: (signal: AbortSignal, projectId?: string) => Promise<unknown> }
type LoadOfficeModule = () => Promise<OfficeModule>

const menus = new Map<string, LoadOfficeModule>()
const projectDetailPath = /^\/(?:pm|sup)\/projects\/([0-9a-f-]{36})$/i
let projectDetailLoader: LoadOfficeModule | undefined
const pending = new Set<string>()
const attempted = new Set<string>()
let preparedInitialModule = false
const backgroundReads = new WeakMap<AbortSignal, () => boolean>()
const foregroundConsumers = new WeakMap<object, number>()
const waitingReads = new Set<() => void>()
const MAX_BACKGROUND_READS = 3
let backgroundReadCount = 0
let foregroundReadCount = 0
let foregroundWriteCount = 0
let enabled = false
let scheduled: number | undefined
let readWakeTimer: number | undefined
let active: { path: string; controller: AbortController } | undefined
let currentPath = ''

export function registerOfficeMenu(paths: string[], load: LoadOfficeModule) {
  for (const path of paths) menus.set(path, load)
}

export function registerOfficeProjectDetail(load: LoadOfficeModule) {
  projectDetailLoader = load
}

export function isOfficeRead(signal: AbortSignal) {
  return backgroundReads.has(signal)
}

function officePrefix() {
  const state = useAuthStore.getState()
  if (!state.isAuthenticated || state.user?.must_change_password) return ''
  if (state.user?.role === RoleCode.PROJECT_MANAGER) return '/pm/'
  if (state.user?.role === RoleCode.SUPERVISOR) return '/sup/'
  return ''
}

function backgroundPaused() {
  return foregroundWriteCount > 0 || webQueryClient.isMutating() > 0 || document.hidden ||
    !!document.querySelector('dialog[open], [aria-modal="true"]') ||
    Array.from(document.querySelectorAll('video')).some(video => video.seeking || !video.paused)
}

function wakeOfficeReads() {
  if (readWakeTimer !== undefined) window.clearTimeout(readWakeTimer)
  readWakeTimer = undefined
  waitingReads.forEach(wake => wake())
}

async function runForegroundRead<T>(read: () => Promise<T>): Promise<T> {
  foregroundReadCount++
  try {
    return await read()
  } finally {
    foregroundReadCount--
    if (!foregroundReadCount && waitingReads.size) wakeOfficeReads()
  }
}

export async function runOfficeRead<T>(signal: AbortSignal | undefined, read: () => Promise<T>): Promise<T> {
  signal?.throwIfAborted()
  const isBackground = signal && backgroundReads.get(signal)
  if (!signal || !isBackground?.()) return runForegroundRead(read)

  const counted = await new Promise<boolean>((resolve, reject) => {
    const wake = () => {
      if (signal.aborted) {
        waitingReads.delete(wake)
        signal.removeEventListener('abort', wake)
        reject(signal.reason)
      } else if (!isBackground() || (!foregroundReadCount && backgroundReadCount < MAX_BACKGROUND_READS && !backgroundPaused())) {
        waitingReads.delete(wake)
        signal.removeEventListener('abort', wake)
        const background = isBackground()
        if (background) backgroundReadCount++
        resolve(background)
      } else if (readWakeTimer === undefined) {
        readWakeTimer = window.setTimeout(wakeOfficeReads, 250)
      }
    }
    waitingReads.add(wake)
    signal.addEventListener('abort', wake, { once: true })
    wake()
  })
  try {
    signal.throwIfAborted()
    return await (counted ? read() : runForegroundRead(read))
  } finally {
    if (counted) {
      backgroundReadCount--
      wakeOfficeReads()
    }
  }
}

webQueryClient.getQueryCache().subscribe(event => {
  if (event.type === 'observerAdded') waitingReads.forEach(wake => wake())
})

async function warmQuery<T, K extends QueryKey, Page, Result>(
  key: K,
  queryFn: ((context: QueryFunctionContext<K, Page>) => T | Promise<T>) | undefined,
  signal: AbortSignal,
  fetch: (read: (context: QueryFunctionContext<K, Page>) => Promise<T>) => Promise<Result>,
) {
  signal.throwIfAborted()
  const owner = active
  const parentBackground = backgroundReads.get(signal)
  const findQuery = () => webQueryClient.getQueryCache().find({ queryKey: key, exact: true })
  const hasForegroundConsumer = () => {
    const query = findQuery()
    return !!query && (query.getObserversCount() > 0 || foregroundConsumers.has(query))
  }
  const existing = findQuery()
  const joinExisting = !!existing && existing.state.fetchStatus !== 'idle'
  const cancel = () => {
    if (!joinExisting && !hasForegroundConsumer()) {
      void webQueryClient.cancelQueries({ queryKey: key, exact: true })
    }
  }
  if (!queryFn) throw new Error('Thiếu nguồn đọc dữ liệu menu.')
  signal.addEventListener('abort', cancel, { once: true })
  try {
    const result = await fetch(async context => {
      const readSignal = context.signal
      backgroundReads.set(readSignal, () =>
        (parentBackground ? parentBackground() : owner?.path !== currentPath) && !hasForegroundConsumer())
      try {
        return await queryFn(context)
      } finally {
        backgroundReads.delete(readSignal)
      }
    })
    signal.throwIfAborted()
    return result
  } finally {
    signal.removeEventListener('abort', cancel)
  }
}

export function warmOfficeQuery<T, K extends QueryKey>(options: FetchQueryOptions<T, Error, T, K>, signal: AbortSignal) {
  const queryFn = typeof options.queryFn === 'function' ? options.queryFn : undefined
  return warmQuery<T, K, never, T>(options.queryKey, queryFn, signal,
    read => webQueryClient.fetchQuery({ ...options, queryFn: read }))
}

export async function fetchForegroundOfficeQuery<T, K extends QueryKey>(options: FetchQueryOptions<T, Error, T, K>) {
  const query = webQueryClient.getQueryCache().find({ queryKey: options.queryKey, exact: true })
  if (!query || query.state.fetchStatus === 'idle') return webQueryClient.fetchQuery(options)

  foregroundConsumers.set(query, (foregroundConsumers.get(query) ?? 0) + 1)
  try {
    waitingReads.forEach(wake => wake())
    return await webQueryClient.fetchQuery(options)
  } finally {
    const remaining = (foregroundConsumers.get(query) ?? 1) - 1
    if (remaining) foregroundConsumers.set(query, remaining)
    else foregroundConsumers.delete(query)
  }
}

export function warmOfficeInfiniteQuery<T, K extends QueryKey, Page>(
  options: FetchInfiniteQueryOptions<T, Error, T, K, Page>, signal: AbortSignal,
) {
  const queryFn = typeof options.queryFn === 'function' ? options.queryFn : undefined
  return warmQuery<T, K, Page, unknown>(options.queryKey, queryFn, signal,
    read => webQueryClient.fetchInfiniteQuery({ ...options, queryFn: read }))
}

function schedule(delay = 150) {
  if (active || scheduled !== undefined || !pending.size) return
  scheduled = window.setTimeout(() => {
    scheduled = undefined
    if (active || !pending.size) return
    const path = pending.values().next().value
    if (!path) return
    if (backgroundPaused()) {
      schedule(500)
      return
    }
    if (foregroundReadCount || webQueryClient.isFetching({ type: 'active' })) {
      // Prepare only the first module while the current route owns the API budget.
      if (!preparedInitialModule && menus.has(path)) {
        preparedInitialModule = true
        void menus.get(path)!().catch(() => {})
      }
      schedule(250)
      return
    }
    pending.delete(path)
    const detail = projectDetailPath.exec(path)
    const load = detail ? projectDetailLoader : menus.get(path)
    const prefix = officePrefix()
    if (!load || !prefix || !path.startsWith(prefix) || path === currentPath) { schedule(); return }
    const originPath = currentPath
    const controller = new AbortController()
    let failed = false
    active = { path, controller }
    void load().then(async module => {
      controller.signal.throwIfAborted()
      if (!module.warmOfficeMenu) return
      if (detail && currentPath !== originPath && currentPath !== path) return
      await module.warmOfficeMenu(controller.signal, detail?.[1])
      controller.signal.throwIfAborted()
      if (!detail) performance.mark(`roadguard:warm-ready:${path}`)
    }).catch(() => {
      // Query failures stay in QueryClient and are handled by the destination.
      failed = !controller.signal.aborted
      if (failed) {
        if (!detail) performance.mark(`roadguard:warm-failed:${path}`)
        controller.abort()
      }
    }).finally(() => {
      if (active?.controller === controller) {
        active = undefined
        if (!detail && controller.signal.aborted && !failed && path !== currentPath) pending.add(path)
        else if (!detail) attempted.add(path)
      }
      schedule(0)
    })
  }, delay)
}

export function startOfficeWarmup() {
  const prefix = officePrefix()
  if (!prefix || enabled) return
  enabled = true
  if (currentPath === '/pm/dashboard' && prefix === '/pm/' && menus.has('/pm/proposals')) {
    pending.add('/pm/proposals')
  }
  for (const path of menus.keys()) {
    if (path.startsWith(prefix) && path !== currentPath && !attempted.has(path) && active?.path !== path) pending.add(path)
  }
  schedule()
}

export function prioritizeOfficeMenu(path: string) {
  const prefix = officePrefix()
  const detail = projectDetailPath.test(path)
  const load = detail ? projectDetailLoader : menus.get(path)
  if (!prefix || !path.startsWith(prefix) || !load || path === currentPath) return
  void load().catch(() => {})
  if (active?.path === path || pending.values().next().value === path) return
  const rest = [...pending].filter(queued => queued !== path && (!detail || !projectDetailPath.test(queued)))
  pending.clear()
  for (const queued of [path, ...rest]) pending.add(queued)
  if (scheduled !== undefined) window.clearTimeout(scheduled)
  scheduled = undefined
  schedule(detail ? 180 : 0)
}

export function officeRouteChanged(path: string) {
  const previous = currentPath
  currentPath = path
  if (previous !== path) {
    for (const queued of pending) if (projectDetailPath.test(queued)) pending.delete(queued)
  }
  if (enabled && previous !== path && previous.startsWith(officePrefix()) &&
    menus.has(previous) && !attempted.has(previous) && active?.path !== previous) pending.add(previous)
  pending.delete(path)
  waitingReads.forEach(wake => wake())
  schedule(350)
}

export function resetOfficeWarmup() {
  enabled = false
  preparedInitialModule = false
  pending.clear()
  for (const path of menus.keys()) {
    performance.clearMarks(`roadguard:warm-ready:${path}`)
    performance.clearMarks(`roadguard:warm-failed:${path}`)
  }
  attempted.clear()
  active?.controller.abort()
  active = undefined
  wakeOfficeReads()
  if (scheduled !== undefined) window.clearTimeout(scheduled)
  scheduled = undefined
}

export async function runOfficeWrite<T>(write: () => Promise<T>) {
  foregroundWriteCount++
  try {
    return await write()
  } finally {
    foregroundWriteCount--
    if (!foregroundWriteCount && waitingReads.size) wakeOfficeReads()
  }
}
