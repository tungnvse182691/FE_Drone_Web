import { queryOptions } from '@tanstack/react-query'
import { useAuthStore } from '../../store/authStore'
import { webQueryClient } from '../queryClient'
import { projectReportingService, type ReportingFilters } from './projectReportingService'

export function projectSummaryOptions(projectId: string, filters: ReportingFilters) {
  const { authEpoch, user } = useAuthStore.getState()
  const checkScope = (signal?: AbortSignal) => {
    signal?.throwIfAborted()
    const state = useAuthStore.getState()
    if (!user || !state.isAuthenticated || state.mustChangePassword ||
        state.authEpoch !== authEpoch || state.user?.id !== user.id || state.user.role !== user.role) {
      throw new Error('Phiên đọc báo cáo đã thay đổi.')
    }
  }
  return {
    ...queryOptions({
      queryKey: ['report-menu', authEpoch, projectId, 'summary', user?.id, user?.role, filters] as const,
      staleTime: 30_000,
      retry: false,
      queryFn: async ({ signal }) => {
        checkScope(signal)
        const summary = await projectReportingService.summary(projectId, filters, signal)
        checkScope(signal)
        return summary
      },
    }),
    checkScope,
  }
}

export async function readProjectSummary(projectId: string, filters: ReportingFilters, signal?: AbortSignal, refresh = false) {
  const { checkScope, ...options } = projectSummaryOptions(projectId, filters)
  checkScope(signal)
  const data = await webQueryClient.fetchQuery(refresh ? { ...options, staleTime: 0 } : options)
  checkScope(signal)
  return data
}
