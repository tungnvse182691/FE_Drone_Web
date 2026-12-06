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

const PREFETCH_COOLDOWN_MS = 2_000
const DEFAULT_FRESH_MS = 60_000
const MAX_INFLIGHT_PREFETCH = 2

const lastPrefetchAt = new Map<string, number>()
let activePrefetchCount = 0

/**
 * Canonical route -> chunk preloader map aligned 1:1 with src/App.tsx.
 * Note: /sup/reports renders RiskAnalytics; /sup/risk-analytics renders ReportingMenu.
 */
const CHUNK_PRELOADERS: Record<string, () => Promise<unknown>> = {
  '/pm/dashboard': () => import('../pages/(pm)/PMDashboard'),
  '/pm/projects': () => import('../pages/(pm)/ProjectList'),
  '/pm/surveys': () => import('../pages/(pm)/SurveyRequests'),
  '/pm/ai-inbox': () => import('../pages/(pm)/AIReviewInbox'),
  '/pm/proposals': () => import('../pages/(pm)/RepairProposals'),
  '/pm/acceptance': () => import('../pages/(sup)/AcceptanceList'),
  '/sup/dashboard': () => import('../pages/(sup)/SupDashboard'),
  '/sup/projects': () => import('../pages/(pm)/ProjectList'),
  '/sup/surveys': () => import('../pages/(pm)/SurveyRequests'),
  '/sup/ai-inbox': () => import('../pages/(pm)/AIReviewInbox'),
  '/sup/proposals': () => import('../pages/(pm)/RepairProposals'),
  '/sup/acceptance': () => import('../pages/(sup)/AcceptanceList'),
  '/sup/reports': () => import('../pages/(sup)/RiskAnalytics'),
  '/sup/risk-analytics': () => import('../pages/(sup)/risk-analytics/ReportingMenu'),
}

function isDataSaverEnabled(): boolean {
  if (typeof navigator === 'undefined') return false
  const conn = (navigator as Navigator & { connection?: NetworkConnectionLike }).connection
  if (!conn) return false
  if (conn.saveData) return true
  return conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g'
}

function isQueryFreshOrFetching(
  queryClient: QueryClient,
  queryKey: readonly unknown[],
  staleMs = DEFAULT_FRESH_MS,
): boolean {
  const state = queryClient.getQueryState(queryKey)
  if (!state) return false
  if (state.fetchStatus === 'fetching') return true
  if (state.isInvalidated) return false
  if (state.status === 'success' && state.dataUpdatedAt > 0 && Date.now() - state.dataUpdatedAt < staleMs) {
    return true
  }
  return false
}

function runWithBudget(task: () => Promise<unknown>): void {
  if (activePrefetchCount >= MAX_INFLIGHT_PREFETCH) return
  activePrefetchCount++
  void task()
    .catch(() => {})
    .finally(() => {
      activePrefetchCount = Math.max(0, activePrefetchCount - 1)
    })
}

export function prefetchRouteIntent(path: string, queryClient: QueryClient): void {
  const normalizedPath = path.split('?')[0]
  const chunkLoader = CHUNK_PRELOADERS[normalizedPath]
  if (!chunkLoader) return

  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
  const { isAuthenticated, user, authEpoch } = useAuthStore.getState()
  if (!isAuthenticated || !user) return
  if (isDataSaverEnabled()) return

  if (normalizedPath.startsWith('/pm/') && user.role !== RoleCode.PROJECT_MANAGER) return
  if (normalizedPath.startsWith('/sup/') && user.role !== RoleCode.SUPERVISOR) return

  const now = Date.now()
  const prev = lastPrefetchAt.get(normalizedPath) ?? 0
  if (now - prev < PREFETCH_COOLDOWN_MS) return
  lastPrefetchAt.set(normalizedPath, now)

  // 1. Preload lazy JS chunk
  void chunkLoader().catch(() => {})

  // 2. Warm canonical critical query only when stale/invalidated and within global concurrency budget
  if (normalizedPath === '/pm/projects' || normalizedPath === '/sup/projects') {
    const queryKey = projectListKey(authEpoch, user.id, user.role)
    if (!isQueryFreshOrFetching(queryClient, queryKey)) {
      runWithBudget(() =>
        queryClient.prefetchQuery({
          queryKey,
          queryFn: ({ signal }) => projectService.fetchProjectsUncached(undefined, signal),
          staleTime: DEFAULT_FRESH_MS,
        }),
      )
    }
    return
  }

  if (normalizedPath === '/sup/risk-analytics') {
    const queryKey = ['report-menu-projects', authEpoch, user.role] as const
    if (!isQueryFreshOrFetching(queryClient, queryKey)) {
      runWithBudget(() =>
        queryClient.prefetchQuery({
          queryKey,
          queryFn: ({ signal }) => reportingMenuService.projects(signal),
          staleTime: DEFAULT_FRESH_MS,
        }),
      )
    }
    return
  }

  if (
    normalizedPath === '/pm/dashboard' ||
    normalizedPath === '/pm/proposals' ||
    normalizedPath === '/pm/ai-inbox' ||
    normalizedPath === '/pm/surveys' ||
    normalizedPath === '/sup/dashboard' ||
    normalizedPath === '/sup/proposals' ||
    normalizedPath === '/sup/ai-inbox' ||
    normalizedPath === '/sup/surveys'
  ) {
    const catalogOpts = projectCatalogQuery(authEpoch, user.id, user.role)
    if (!isQueryFreshOrFetching(queryClient, catalogOpts.queryKey)) {
      runWithBudget(() =>
        queryClient.prefetchQuery({
          ...catalogOpts,
          staleTime: DEFAULT_FRESH_MS,
        }),
      )
    }
  }
}
