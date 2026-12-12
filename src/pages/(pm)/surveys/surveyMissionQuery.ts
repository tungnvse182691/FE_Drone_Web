import { queryOptions } from '@tanstack/react-query'
import { surveyPlanningService } from '../../../api/services/surveyPlanningService'
import { useAuthStore } from '../../../store/authStore'
import type { HubProject } from '../../../types/domain'

interface SurveySession {
  authEpoch: number
  userId?: string
  role?: string
  projectId?: string
  catalogProjects?: readonly HubProject[]
}

export const surveyWarrantyKey = (authEpoch: number, projectId: string) => ['survey-warranty', authEpoch, projectId] as const
export const surveyBaselineKey = (authEpoch: number, projectId: string | undefined) => ['ai-review-baseline', authEpoch, projectId] as const

export function surveyMissionQuery({ authEpoch, userId, role, catalogProjects, projectId }: SurveySession) {
  return queryOptions({
    queryKey: ['survey-missions', authEpoch, userId, role, ...(projectId ? [projectId] : [])],
    staleTime: 30_000,
    retry: false,
    queryFn: async ({ signal }) => {
      // StrictMode re-subscribes synchronously. An abandoned mount must not start any GET.
      await Promise.resolve()
      signal.throwIfAborted()
      const checkScope = () => {
        signal.throwIfAborted()
        const state = useAuthStore.getState()
        if (!state.isAuthenticated || state.authEpoch !== authEpoch || state.user?.id !== userId || state.user?.role !== role) {
          throw new Error('Phiên khảo sát đã thay đổi.')
        }
      }
      checkScope()
      const projects = catalogProjects
        ? catalogProjects.map((p) => ({
            projectId: p.id,
            projectCode: p.code,
            name: p.name,
            status: p.status,
          }))
        : await surveyPlanningService.projects(signal)
      checkScope()
      const scopedProjects = projectId ? projects.filter(project => project.projectId === projectId) : projects
      const missions = await surveyPlanningService.missions(scopedProjects, signal)
      checkScope()
      return { projects: scopedProjects, missions }
    },
  })
}
