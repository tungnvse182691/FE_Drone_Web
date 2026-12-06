import { useState, useCallback, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import {
  supDashboardService,
  dashboardErrorText,
  type SupDashboardData,
  type SupDashboardProject,
} from '../../../api/services/supDashboardService'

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
  const [selectedProject, setSelectedProject] = useState('ALL')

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
      })),
    [catalogQuery.data],
  )

  const projectIds = useMemo(() => projects.map((p) => p.projectId), [projects])
  const hasProjects = !!catalogQuery.data

  const overviewsQuery = useQuery({
    queryKey: [...scopeKey, 'overviews', projectIds],
    enabled: enabled && hasProjects,
    staleTime: 60_000,
    queryFn: ({ signal }) => supDashboardService.loadOverviews(projectIds, signal),
  })

  const detailsQuery = useQuery({
    queryKey: [...scopeKey, 'details', projectIds],
    enabled: enabled && hasProjects,
    staleTime: 60_000,
    queryFn: ({ signal }) => supDashboardService.loadSummariesAndTimeline(projects, signal),
  })

  const dashboardData: SupDashboardData | null = useMemo(() => {
    if (!hasProjects && !catalogQuery.isError) return null
    const errors: SupDashboardData['errors'] = {}
    if (catalogQuery.isError) errors.projects = dashboardErrorText(catalogQuery.error)
    if (overviewsQuery.isError) errors.overviews = dashboardErrorText(overviewsQuery.error)
    if (detailsQuery.data?.errors.summaries) errors.summaries = detailsQuery.data.errors.summaries
    if (detailsQuery.data?.errors.timeline) errors.timeline = detailsQuery.data.errors.timeline
    if (detailsQuery.isError) {
      const msg = dashboardErrorText(detailsQuery.error)
      errors.summaries = errors.summaries || msg
      errors.timeline = errors.timeline || msg
    }

    return {
      asOf: catalogQuery.dataUpdatedAt ? new Date(catalogQuery.dataUpdatedAt).toISOString() : null,
      projects,
      overviews: overviewsQuery.data ?? {},
      summaries: detailsQuery.data?.summaries ?? {},
      activities: detailsQuery.data?.activities ?? [],
      errors,
    }
  }, [
    hasProjects,
    catalogQuery.isError,
    catalogQuery.error,
    catalogQuery.dataUpdatedAt,
    projects,
    overviewsQuery.data,
    overviewsQuery.isError,
    overviewsQuery.error,
    detailsQuery.data,
    detailsQuery.isError,
    detailsQuery.error,
  ])

  const isLoading = catalogQuery.isLoading
  const isRefreshing =
    !isLoading &&
    (catalogQuery.isFetching || overviewsQuery.isFetching || detailsQuery.isFetching)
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
    void queryClient.invalidateQueries({ queryKey: scopeKey })
  }, [queryClient, authEpoch, user?.id, user?.role])

  const resetFilters = useCallback(() => {
    setSelectedProject('ALL')
  }, [])

  return {
    dashboardData,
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
