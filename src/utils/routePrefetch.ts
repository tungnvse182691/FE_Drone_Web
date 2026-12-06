import type { QueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../store/authStore'
import { RoleCode } from '../types/enums'
import { projectCatalogQuery, projectListKey } from '../api/services/projectQueries'
import { projectService } from '../api/services/projectService'
import { reportingMenuService } from '../api/services/reportingMenuService'

type NetworkConnectionLike = {
  saveData?: boolean
  effectiveType?: string
}

const PREFETCH_COOLDOWN_MS = 1_500
const DEFAULT_FRESH_MS = 60_000
const lastPrefetchAt = new Map<string, number>()

const CHUNK_PRELOADERS: Record<string, () => Promise<unknown>> = {
  '/pm/dashboard': () => import('../pages/(pm)/PMDashboard'),
  '/pm/projects': () => import('../pages/(pm)/ProjectList'),
  '/pm/proposals': () => import('../pages/(pm)/RepairProposals'),
  '/pm/ai-inbox': () => import('../pages/(pm)/AIReviewInbox'),
  '/sup/dashboard': () => import('../pages/(sup)/SupDashboard'),
  '/sup/reports': () => import('../pages/(sup)/risk-analytics/ReportingMenu'),
}

function isDataSaverEnabled(): boolean {
  if (typeof navigator === 'undefined') return false
  const conn = (navigator as Navigator & { connection?: NetworkConnectionLike }).connection
  if (!conn) return false
  if (conn.saveData) return true
  return conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g'
}

function isQueryFreshOrFetching(queryClient: QueryClient, queryKey: readonly unknown[], staleMs = DEFAULT_FRESH_MS): boolean {
  const state = queryClient.getQueryState(queryKey)
  if (!state) return false
  if (state.fetchStatus === 'fetching') return true
  if (state.status === 'success' && state.dataUpdatedAt > 0 && Date.now() - state.dataUpdatedAt < staleMs) {
    return true
  }
  return false
}

export function prefetchRouteIntent(path: string, queryClient: QueryClient): void {
  const normalizedPath = path.split('?')[0]
  const chunkLoader = CHUNK_PRELOADERS[normalizedPath]
  if (!chunkLoader) return

  const { isAuthenticated, user, authEpoch } = useAuthStore.getState()
  if (!isAuthenticated || !user) return
  if (isDataSaverEnabled()) return

  if (normalizedPath.startsWith('/pm/') && user.role !== RoleCode.PROJECT_MANAGER) return
  if (normalizedPath.startsWith('/sup/') && user.role !== RoleCode.SUPERVISOR) return

  const now = Date.now()
  const prev = lastPrefetchAt.get(normalizedPath) ?? 0
  if (now - prev < PREFETCH_COOLDOWN_MS) return
  lastPrefetchAt.set(normalizedPath, now)

  // 1. Preload lazy route JS chunk
  void chunkLoader().catch(() => {})

  // 2. Warm primary query cache only when stale and idle
  if (normalizedPath === '/pm/projects') {
    const queryKey = projectListKey(authEpoch, user.id, user.role)
    if (!isQueryFreshOrFetching(queryClient, queryKey)) {
      void queryClient
        .prefetchQuery({
          queryKey,
          queryFn: ({ signal }) => projectService.fetchProjectsUncached(undefined, signal),
          staleTime: DEFAULT_FRESH_MS,
        })
        .catch(() => {})
    }
    return
  }

  if (normalizedPath === '/sup/reports') {
    const queryKey = ['report-menu-projects', authEpoch, user.role] as const
    if (!isQueryFreshOrFetching(queryClient, queryKey)) {
      void queryClient
        .prefetchQuery({
          queryKey,
          queryFn: ({ signal }) => reportingMenuService.projects(signal),
          staleTime: DEFAULT_FRESH_MS,
        })
        .catch(() => {})
    }
    return
  }

  if (
    normalizedPath === '/pm/dashboard' ||
    normalizedPath === '/pm/proposals' ||
    normalizedPath === '/pm/ai-inbox' ||
    normalizedPath === '/sup/dashboard'
  ) {
    const catalogOpts = projectCatalogQuery(authEpoch, user.id, user.role)
    if (!isQueryFreshOrFetching(queryClient, catalogOpts.queryKey)) {
      void queryClient
        .prefetchQuery({
          ...catalogOpts,
          staleTime: DEFAULT_FRESH_MS,
        })
        .catch(() => {})
    }
  }
}
