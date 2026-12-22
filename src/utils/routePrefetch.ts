import type { QueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../store/authStore'
import { RoleCode } from '../types/enums'
import { projectCatalogQuery, projectOverviewsQuery } from '../api/services/projectQueries'
import { staffDirectoryQuery } from '../api/services/personnelQueries'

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
 * Note: heavy GIS/media routes (AlignmentSegments, DroneMissionAIReview, ResearchWorkspace) are intentionally excluded.
 */
const CHUNK_PRELOADERS: Record<string, () => Promise<unknown>> = {
  '/pm/dashboard': () => import('../pages/(pm)/PMDashboard'),
  '/pm/projects': () => import('../pages/(pm)/ProjectList'),
  '/pm/surveys': () => import('../pages/(pm)/SurveyRequests'),
  '/pm/surveys/create': () => import('../pages/(pm)/CreateSurvey'),
  '/pm/ai-inbox': () => import('../pages/(pm)/AIReviewInbox'),
  '/pm/repair-batches/assign': () => import('../pages/(pm)/AssignCrew'),
  '/pm/field-tasks': () => import('../pages/(pm)/FieldTasks'),
  '/pm/offline': () => import('../pages/(pm)/OfflineCoordination'),
  '/pm/fast-track': () => import('../pages/(pm)/FastTrackDispatch'),
  '/pm/proposals': () => import('../pages/(pm)/RepairProposals'),
  '/pm/acceptance': () => import('../pages/(sup)/AcceptanceList'),
  '/pm/project-timeline': () => import('../pages/(pm)/project-timeline/ProjectTimelinePage'),
  '/pm/audit-trail': () => import('../pages/(pm)/project-timeline/ProjectTimelinePage'),
  '/pm/reports': () => import('../pages/(sup)/risk-analytics/ReportingMenu'),
  '/pm/risk-analytics': () => import('../pages/(sup)/RiskAnalytics'),
  '/pm/system-control': () => import('../pages/(sup)/SystemControl'),
  '/pm/legal-hold': () => import('../pages/(sup)/SystemControl'),
  '/pm/personnel': () => import('../pages/(sup)/PersonnelManagement'),
  '/pm/profile': () => import('../pages/(pm)/ProfilePage'),
  '/pm/notifications': () => import('../pages/(pm)/NotificationsHandoffHub'),
  '/sup/dashboard': () => import('../pages/(sup)/SupDashboard'),
  '/sup/drones': () => import('../pages/(sup)/DroneRegistry'),
  '/sup/projects': () => import('../pages/(pm)/ProjectList'),
  '/sup/surveys': () => import('../pages/(pm)/SurveyRequests'),
  '/sup/cases': () => import('../pages/(pm)/AIReviewInbox'),
  '/sup/ai-inbox': () => import('../pages/(pm)/AIReviewInbox'),
  '/sup/fast-track': () => import('../pages/(pm)/FastTrackDispatch'),
  '/sup/field-tasks': () => import('../pages/(pm)/FieldTasks'),
  '/sup/offline': () => import('../pages/(pm)/OfflineCoordination'),
  '/sup/proposals': () => import('../pages/(pm)/RepairProposals'),
  '/sup/acceptance': () => import('../pages/(sup)/AcceptanceList'),
  '/sup/project-timeline': () => import('../pages/(pm)/project-timeline/ProjectTimelinePage'),
  '/sup/audit-trail': () => import('../pages/(pm)/project-timeline/ProjectTimelinePage'),
  '/sup/reports': () => import('../pages/(sup)/RiskAnalytics'),
  '/sup/risk-analytics': () => import('../pages/(sup)/risk-analytics/ReportingMenu'),
  '/sup/system-control': () => import('../pages/(sup)/SystemControl'),
  '/sup/legal-hold': () => import('../pages/(sup)/SystemControl'),
  '/sup/personnel': () => import('../pages/(sup)/PersonnelManagement'),
  '/sup/profile': () => import('../pages/(pm)/ProfilePage'),
  '/sup/notifications': () => import('../pages/(pm)/NotificationsHandoffHub'),
}

const CATALOG_WARM_ROUTES = new Set<string>([
  '/pm/dashboard',
  '/pm/projects',
  '/pm/proposals',
  '/pm/ai-inbox',
  '/pm/surveys',
  '/pm/surveys/create',
  '/pm/acceptance',
  '/pm/project-timeline',
  '/pm/audit-trail',
  '/pm/reports',
  '/pm/risk-analytics',
  '/pm/legal-hold',
  '/pm/personnel',
  '/pm/notifications',
  '/sup/dashboard',
  '/sup/projects',
  '/sup/proposals',
  '/sup/cases',
  '/sup/ai-inbox',
  '/sup/surveys',
  '/sup/acceptance',
  '/sup/project-timeline',
  '/sup/audit-trail',
  '/sup/reports',
  '/sup/risk-analytics',
  '/sup/legal-hold',
  '/sup/personnel',
  '/sup/notifications',
])

const OVERVIEWS_WARM_ROUTES = new Set<string>([
  '/pm/projects',
  '/pm/dashboard',
  '/sup/projects',
  '/sup/dashboard',
  '/sup/reports',
])

export function isDataSaverEnabled(): boolean {
  if (typeof navigator === 'undefined') return false
  const conn = (navigator as Navigator & { connection?: NetworkConnectionLike }).connection
  if (!conn) return false
  if (conn.saveData) return true
  return conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g'
}

export function isQueryFreshOrFetching(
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

  // 1. Preload lightweight lazy JS chunk (+ role layout shell in parallel to eliminate layout->page waterfall on login)
  if (normalizedPath === '/pm/dashboard') {
    void import('../pages/(pm)/PMLayout').catch(() => {})
  } else if (normalizedPath === '/sup/dashboard') {
    void import('../pages/(sup)/SupLayout').catch(() => {})
  }
  void chunkLoader().catch(() => {})

  // 2b. Warm staff directory on personnel routes within global concurrency budget
  if (normalizedPath === '/pm/personnel' || normalizedPath === '/sup/personnel') {
    const staffOpts = staffDirectoryQuery(authEpoch, user.id, user.role)
    if (!isQueryFreshOrFetching(queryClient, staffOpts.queryKey)) {
      runWithBudget(() =>
        queryClient.prefetchQuery({
          ...staffOpts,
          staleTime: DEFAULT_FRESH_MS,
        }),
      )
    }
  }

  // 2. Warm canonical shared queries within global concurrency budget
  if (!CATALOG_WARM_ROUTES.has(normalizedPath)) return

  const catalogOpts = projectCatalogQuery(authEpoch, user.id, user.role)
  const warmOverviewsFromCatalog = () => {
    if (!OVERVIEWS_WARM_ROUTES.has(normalizedPath)) return
    const current = useAuthStore.getState()
    if (!current.isAuthenticated || current.authEpoch !== authEpoch || current.user?.id !== user.id) return
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    const rows = queryClient.getQueryData<Array<{ id: string }>>(catalogOpts.queryKey)
    if (!rows?.length) return
    const overviewsOpts = projectOverviewsQuery(authEpoch, user.id, user.role, rows.map(row => row.id))
    if (!isQueryFreshOrFetching(queryClient, overviewsOpts.queryKey)) {
      runWithBudget(() =>
        queryClient.prefetchQuery({
          ...overviewsOpts,
          staleTime: DEFAULT_FRESH_MS,
        }),
      )
    }
  }

  if (!isQueryFreshOrFetching(queryClient, catalogOpts.queryKey)) {
    runWithBudget(async () => {
      await queryClient.prefetchQuery({
        ...catalogOpts,
        staleTime: DEFAULT_FRESH_MS,
      })
      warmOverviewsFromCatalog()
    })
  } else {
    warmOverviewsFromCatalog()
  }
}
