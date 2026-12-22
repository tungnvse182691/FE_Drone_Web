import { queryOptions } from '@tanstack/react-query'
import { surveyService } from '../../../api/services/surveyService'
import type { ReviewDetectionScope, ReviewVideoWork, SurveyMissionItem } from '../../../api/services/surveyService'
import { useAuthStore } from '../../../store/authStore'

type ReviewActor = { authEpoch: number; userId?: string; role?: string }

async function readForReviewActor<T>({ authEpoch, userId, role }: ReviewActor, signal: AbortSignal, read: () => Promise<T>) {
  const checkScope = () => {
    signal.throwIfAborted()
    const state = useAuthStore.getState()
    if (!userId || !state.isAuthenticated || state.mustChangePassword ||
        state.authEpoch !== authEpoch || state.user?.id !== userId || state.user.role !== role) {
      throw new Error('Phiên khảo sát đã thay đổi.')
    }
  }
  checkScope()
  const result = await read()
  checkScope()
  return result
}

export function aiReviewMissionQuery(actor: ReviewActor, taskId: string, datasetId: string) {
  return queryOptions({
    queryKey: ['ai-review-mission', actor.authEpoch, actor.userId, actor.role, taskId, datasetId],
    staleTime: 30_000,
    queryFn: ({ signal }) => readForReviewActor(actor, signal, () => surveyService.getRealSurvey(taskId, datasetId, signal)),
  })
}

export function aiReviewWorkQuery(actor: ReviewActor, mission: SurveyMissionItem, scope: ReviewDetectionScope) {
  return queryOptions({
    queryKey: ['ai-review-work', actor.authEpoch, actor.userId, actor.role, mission.project_id,
      scope.datasetId, mission.reviewDataset?.dataVersionId, scope.workId, scope.jobId],
    // The current attempt may change after a retry. Share pending reads and recheck completed work.
    staleTime: 0,
    queryFn: ({ signal }) => readForReviewActor(actor, signal, () => surveyService.getReviewWork(mission, scope, signal)),
  })
}

export function aiReviewPageQuery(actor: ReviewActor, mission: SurveyMissionItem, scope: ReviewDetectionScope, work: ReviewVideoWork, offset: number) {
  return queryOptions({
    queryKey: ['ai-review-page', actor.authEpoch, actor.userId, actor.role, mission.project_id,
      scope.datasetId, mission.reviewDataset?.dataVersionId, scope.workId, scope.jobId,
      work.currentAttemptId, work.sourceVideoFileId, offset],
    staleTime: 30_000,
    queryFn: ({ signal }) => readForReviewActor(actor, signal,
      () => surveyService.getReviewDetectionPage(mission, scope, work, offset, signal)),
  })
}

export function aiReviewCandidateQuery(
  actor: ReviewActor,
  mission: SurveyMissionItem,
  scope: ReviewDetectionScope,
  work: ReviewVideoWork,
  detectionId: string,
) {
  return queryOptions({
    queryKey: ['ai-review-candidate', actor.authEpoch, actor.userId, actor.role, mission.project_id,
      scope.datasetId, mission.reviewDataset?.dataVersionId, scope.workId, scope.jobId,
      work.currentAttemptId, work.sourceVideoFileId, detectionId],
    // Re-entering review must read the current saved decision.
    staleTime: 0,
    queryFn: ({ signal }) => readForReviewActor(actor, signal,
      () => surveyService.getReviewCandidate(mission, scope, work, detectionId, signal)),
  })
}
