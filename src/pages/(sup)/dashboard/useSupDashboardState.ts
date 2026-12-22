import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { projectCatalogQuery, projectOverviewsQuery } from '../../../api/services/projectQueries'
import { projectCatalogOptions } from '../../../api/services/projectCatalog'
import {
  supDashboardService,
  dashboardErrorText,
  type SupDashboardData,
  type SupDashboardProject,
} from '../../../api/services/supDashboardService'
import {
  roleDashboardActionService,
  type SupWorkQueueData,
} from '../../../api/services/roleDashboardActionService'

/**
 * Dashboard Giám sát — TanStack Query-backed independent domain queries.
 * - Reuses shared `projectCatalogQuery` (warmed by prefetch or ProjectList).
 * - Loads batch `/projects/overviews` independently so KPI cards appear immediately.
 * - Loads `/reports/summary` + `/reports/timeline` progressively in background.
 * - Preserves cached data across same-account revisits (0 API calls when fresh).
 * - Strictly isolated by `(authEpoch, user.id, user.role)`.
 */
export function useSupDashboardState() {
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawProjectId = searchParams.get('projectId')
  const selectedProject = rawProjectId && rawProjectId !== 'ALL' ? rawProjectId : 'ALL'
  const setSelectedProject = useCallback(
    (projectId: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (!projectId || projectId === 'ALL') next.delete('projectId')
          else next.set('projectId', projectId)
          return next
        },
        { replace: false },
      )
    },
    [setSearchParams],
  )

  const enabled = !!user
  const scopeKey = ['sup-dashboard', authEpoch, user?.id, user?.role] as const

  const catalogQuery = useQuery({
    ...projectCatalogQuery(authEpoch, user?.id, user?.role),
    enabled,
  })

  const projects: SupDashboardProject[] = useMemo(
    () =>
      (catalogQuery.data ?? []).map((p) => ({
        projectId: p.id,
        projectCode: p.code,
        name: p.name,
        status: p.status,
        primaryProjectManagerName: p.is_assigned ? p.pm_name : null,
      })),
    [catalogQuery.data],
  )

  const projectIds = useMemo(() => projects.map((p) => p.projectId), [projects])
  const sortedProjectIds = useMemo(() => [...projectIds].sort(), [projectIds])
  const hasProjects = !!catalogQuery.data

  const overviewsQuery = useQuery({
    ...projectOverviewsQuery(authEpoch, user?.id, user?.role, projectIds),
    enabled: enabled && hasProjects,
  })

  // Progressive Priority Staging (Level 1): let the single batch /projects/overviews request settle
  // first (isSuccess || isError) so top KPI cards paint immediately without competing with per-project summary/timeline fan-out.
  const overviewsSettled = overviewsQuery.isSuccess || overviewsQuery.isError

  const summariesQuery = useQuery({
    queryKey: [...scopeKey, 'summaries', sortedProjectIds],
    enabled: enabled && hasProjects && projects.length > 0 && overviewsSettled,
    staleTime: 60_000,
    queryFn: ({ signal }) => supDashboardService.loadSummaries(projects, signal),
  })

  const timelineQuery = useQuery({
    queryKey: [...scopeKey, 'timeline', sortedProjectIds],
    enabled: enabled && hasProjects && projects.length > 0 && overviewsSettled,
    staleTime: 60_000,
    queryFn: ({ signal }) => supDashboardService.loadTimeline(projects, signal),
  })

  const workQueueQuery = useQuery<SupWorkQueueData>({
    queryKey: [...scopeKey, 'work-queue', sortedProjectIds],
    enabled: enabled && hasProjects && projects.length > 0,
    staleTime: 30_000,
    queryFn: ({ signal }) =>
      roleDashboardActionService.loadSupWorkQueue(
        projects.map((p) => ({ id: p.projectId, code: p.projectCode, name: p.name })),
        signal,
      ),
  })

  const dashboardData: SupDashboardData | null = useMemo(() => {
    if (!hasProjects && !catalogQuery.isError) return null
    const errors: SupDashboardData['errors'] = {}
    if (catalogQuery.isError) errors.projects = dashboardErrorText(catalogQuery.error)
    if (overviewsQuery.isError) errors.overviews = dashboardErrorText(overviewsQuery.error)
    if (summariesQuery.data?.error) errors.summaries = summariesQuery.data.error
    if (summariesQuery.isError) errors.summaries = errors.summaries || dashboardErrorText(summariesQuery.error)
    if (timelineQuery.data?.error) errors.timeline = timelineQuery.data.error
    if (timelineQuery.isError) errors.timeline = errors.timeline || dashboardErrorText(timelineQuery.error)

    const rawCatalog = queryClient.getQueryData(
      projectCatalogOptions(authEpoch, user?.id, user?.role).queryKey,
    )
    return {
      asOf: rawCatalog?.asOf ?? null,
      projects,
      overviews: overviewsQuery.data ?? {},
      summaries: summariesQuery.data?.summaries ?? {},
      activities: timelineQuery.data?.activities ?? [],
      errors,
    }
  }, [
    hasProjects,
    catalogQuery.isError,
    catalogQuery.error,
    authEpoch,
    user?.id,
    user?.role,
    queryClient,
    projects,
    overviewsQuery.data,
    overviewsQuery.isError,
    overviewsQuery.error,
    summariesQuery.data,
    summariesQuery.isError,
    summariesQuery.error,
    timelineQuery.data,
    timelineQuery.isError,
    timelineQuery.error,
  ])

  const isLoading = catalogQuery.isLoading
  const isRefreshing =
    !isLoading &&
    (catalogQuery.isFetching ||
      overviewsQuery.isFetching ||
      summariesQuery.isFetching ||
      timelineQuery.isFetching ||
      workQueueQuery.isFetching)
  const loadError =
    catalogQuery.isError && !dashboardData?.projects.length
      ? dashboardErrorText(catalogQuery.error)
      : null

  const showToast = useCallback((msg: string) => {
    useToastStore.getState().success(msg)
  }, [])
  const setToastMessage = useCallback((msg: string | null) => {
    if (msg) useToastStore.getState().success(msg)
    else useToastStore.getState().dismiss()
  }, [])

  const handleRefresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['project-catalog', authEpoch, user?.id, user?.role] })
    void queryClient.invalidateQueries({ queryKey: ['project-overviews', authEpoch, user?.id, user?.role] })
    void queryClient.invalidateQueries({ queryKey: scopeKey })
  }, [queryClient, authEpoch, user?.id, user?.role])

  const resetFilters = useCallback(() => {
    setSelectedProject('ALL')
  }, [setSelectedProject])

  return {
    dashboardData,
    workQueue: workQueueQuery.data ?? null,
    workQueueLoading: catalogQuery.isLoading || (hasProjects && projects.length > 0 && workQueueQuery.isLoading),
    workQueueError: workQueueQuery.isError ? dashboardErrorText(workQueueQuery.error) : null,
    isLoading,
    loadError,
    selectedProject,
    setSelectedProject,
    isRefreshing,
    toastMessage: null as string | null,
    setToastMessage,
    showToast,
    handleRefresh,
    resetFilters,
  }
}
