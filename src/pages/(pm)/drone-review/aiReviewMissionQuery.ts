import { queryOptions } from '@tanstack/react-query'
import { surveyService } from '../../../api/services/surveyService'
import { useAuthStore } from '../../../store/authStore'

export function aiReviewMissionQuery(
  { authEpoch, userId, role }: { authEpoch: number; userId?: string; role?: string },
  taskId: string,
  datasetId: string,
) {
  return queryOptions({
    queryKey: ['ai-review-mission', authEpoch, userId, role, taskId, datasetId],
    queryFn: async ({ signal }) => {
      const checkScope = () => {
        signal.throwIfAborted()
        const state = useAuthStore.getState()
        if (!userId || !state.isAuthenticated || state.mustChangePassword ||
            state.authEpoch !== authEpoch || state.user?.id !== userId || state.user.role !== role) {
          throw new Error('Phiên khảo sát đã thay đổi.')
        }
      }
      checkScope()
      const mission = await surveyService.getRealSurvey(taskId, datasetId, signal)
      checkScope()
      return mission
    },
  })
}
