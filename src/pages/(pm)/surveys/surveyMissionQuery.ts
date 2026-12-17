import { queryOptions } from '@tanstack/react-query'
import { surveyPlanningService } from '../../../api/services/surveyPlanningService'
import { readSurveyMissions, type SurveyReadFilters } from '../../../api/services/pm12SurveyReadService'
import { useAuthStore } from '../../../store/authStore'
import type { HubProject } from '../../../types/domain'
import type { SurveyMissionItem } from '../../../api/services/surveyService'

interface SurveySession {
  authEpoch: number
  userId?: string
  role?: string
  catalogProjects?: readonly HubProject[]
  projectId?: string
  filters?: SurveyReadFilters
}

export const surveyWarrantyKey = (authEpoch: number, projectId: string) => ['survey-warranty', authEpoch, projectId] as const
export const surveyBaselineKey = (authEpoch: number, projectId: string | undefined) => ['ai-review-baseline', authEpoch, projectId] as const

export const surveyMissionKey = (mission: SurveyMissionItem) => `${mission.project_id}:${mission.serverRecordKind}:${mission.id}`

export function mergeSurveyMatches(missions: SurveyMissionItem[], matches: SurveyMissionItem[]) {
  const byKey = new Map(missions.map(mission => [surveyMissionKey(mission), mission]))
  // Filtered rows carry current fields but may omit tasks used to derive lineage and plan operators.
  for (const match of matches) {
    const key = surveyMissionKey(match)
    const previous = byKey.get(key)
    byKey.set(key, previous ? {
      ...match,
      parent_task_id: match.parent_task_id ?? previous.parent_task_id,
      title: previous.parent_task_id && !match.parent_task_id ? previous.title : match.title,
      pilot_name: match.serverRecordKind === 'PLAN' ? previous.pilot_name || match.pilot_name : match.pilot_name,
    } : match)
  }
  return [...byKey.values()]
}

export function surveyMissionQuery({ authEpoch, userId, role, catalogProjects, projectId, filters }: SurveySession) {
  return queryOptions({
    queryKey: ['survey-missions', authEpoch, userId, role, ...(projectId || filters ? [projectId, filters] : [])],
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
      const result = await readSurveyMissions(projectId ? projects.filter(project => project.projectId === projectId) : projects, filters ?? {}, signal)
      checkScope()
      return { projects, ...result }
    },
  })
}
