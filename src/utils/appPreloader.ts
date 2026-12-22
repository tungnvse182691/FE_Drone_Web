import type { QueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../store/authStore'
import { RoleCode } from '../types/enums'
import { projectCatalogQuery, projectOverviewsQuery } from '../api/services/projectQueries'
import { isDataSaverEnabled, isQueryFreshOrFetching } from './routePrefetch'

const BATCH_SIZE = 2
const BATCH_DELAY_MS = 250
const DEFAULT_FRESH_MS = 60_000

const PM_IDLE_CHUNKS: ReadonlyArray<() => Promise<unknown>> = [
  () => import('../components/layout/CommandPaletteDialog'),
  () => import('../pages/(pm)/ProjectList'),
  () => import('../pages/(pm)/PMDashboard'),
  () => import('../pages/(pm)/RepairProposals'),
  () => import('../pages/(pm)/AIReviewInbox'),
  () => import('../pages/(pm)/SurveyRequests'),
  () => import('../pages/(sup)/AcceptanceList'),
]

const SUP_IDLE_CHUNKS: ReadonlyArray<() => Promise<unknown>> = [
  () => import('../components/layout/CommandPaletteDialog'),
  () => import('../pages/(pm)/ProjectList'),
  () => import('../pages/(sup)/SupDashboard'),
  () => import('../pages/(pm)/RepairProposals'),
  () => import('../pages/(pm)/AIReviewInbox'),
  () => import('../pages/(sup)/AcceptanceList'),
  () => import('../pages/(sup)/risk-analytics/ReportingMenu'),
]

/**
 * Tải trước có kiểm soát các chunk nhẹ và danh mục dự án dùng chung khi người dùng đã xác thực
 * và trình duyệt đang rảnh. Tuyệt đối không đụng vào route GIS nặng (AlignmentSegments,
 * DroneMissionAIReview, ResearchWorkspace, maplibre-gl) hay media stream.
 */
export function scheduleAuthenticatedPreload(queryClient: QueryClient): () => void {
  const initial = useAuthStore.getState()
  if (
    !initial.isAuthenticated ||
    initial.status !== 'authenticated' ||
    initial.mustChangePassword ||
    !initial.user
  ) {
    return () => {}
  }
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return () => {}
  if (isDataSaverEnabled()) return () => {}

  const startEpoch = initial.authEpoch
  const actorId = initial.user.id
  const actorRole = initial.user.role
  const chunks = actorRole === RoleCode.SUPERVISOR ? SUP_IDLE_CHUNKS : PM_IDLE_CHUNKS

  let cancelled = false
  const timers = new Set<ReturnType<typeof globalThis.setTimeout>>()
  let idleHandle: number | null = null
  let useIdle = false

  const canContinue = (): boolean => {
    if (cancelled) return false
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false
    if (isDataSaverEnabled()) return false
    const current = useAuthStore.getState()
    return (
      current.isAuthenticated &&
      current.status === 'authenticated' &&
      !current.mustChangePassword &&
      current.authEpoch === startEpoch &&
      current.user?.id === actorId &&
      current.user?.role === actorRole
    )
  }

  const warmData = async () => {
    if (!canContinue()) return
    const catalogOpts = projectCatalogQuery(startEpoch, actorId, actorRole)
    if (!isQueryFreshOrFetching(queryClient, catalogOpts.queryKey)) {
      await queryClient.prefetchQuery({ ...catalogOpts, staleTime: DEFAULT_FRESH_MS }).catch(() => {})
    }
    if (!canContinue()) return
    const rows = queryClient.getQueryData<Array<{ id: string }>>(catalogOpts.queryKey)
    if (!rows?.length) return
    const overviewsOpts = projectOverviewsQuery(
      startEpoch,
      actorId,
      actorRole,
      rows.map(row => row.id),
    )
    if (!isQueryFreshOrFetching(queryClient, overviewsOpts.queryKey)) {
      await queryClient.prefetchQuery({ ...overviewsOpts, staleTime: DEFAULT_FRESH_MS }).catch(() => {})
    }
  }

  const runBatch = (offset: number) => {
    if (!canContinue()) return
    const slice = chunks.slice(offset, offset + BATCH_SIZE)
    for (const loader of slice) {
      void loader().catch(() => {})
    }
    const nextOffset = offset + BATCH_SIZE
    if (nextOffset < chunks.length) {
      const timer = globalThis.setTimeout(() => {
        timers.delete(timer)
        runBatch(nextOffset)
      }, BATCH_DELAY_MS)
      timers.add(timer)
    }
  }

  const startPreload = () => {
    idleHandle = null
    if (!canContinue()) return
    runBatch(0)
    void warmData()
  }

  const win = typeof window !== 'undefined'
    ? (window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
        cancelIdleCallback?: (id: number) => void
      })
    : null

  if (win && typeof win.requestIdleCallback === 'function') {
    useIdle = true
    idleHandle = win.requestIdleCallback(startPreload, { timeout: 1200 })
  } else {
    const timer = globalThis.setTimeout(() => {
      timers.delete(timer)
      startPreload()
    }, 700)
    timers.add(timer)
  }

  return () => {
    cancelled = true
    if (useIdle && idleHandle !== null && win && typeof win.cancelIdleCallback === 'function') {
      win.cancelIdleCallback(idleHandle)
      idleHandle = null
    }
    for (const timer of timers) globalThis.clearTimeout(timer)
    timers.clear()
  }
}
