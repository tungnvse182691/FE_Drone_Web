import type { SurveyPresentation } from '../../../api/services/surveyPlanningService'
import { displayMeters } from '../../../utils/projectDistanceDisplay'

export function surveySegmentLabel(
  presentation: SurveyPresentation | null,
  { routeVersionId, segmentSetId, segmentId }: { routeVersionId: string; segmentSetId: string; segmentId: string },
) {
  const scope = presentation?.scopes.find(scope => scope.routeVersionId === routeVersionId &&
    scope.segmentSetId === segmentSetId && scope.segments.some(segment => segment.id === segmentId))
  const segment = scope?.segments.find(segment => segment.id === segmentId)
  if (!segment) return `Phân đoạn ${segmentId}`
  return `Phân đoạn ${segment.sequence} · ${displayMeters(segment.startStationMeters)} – ${displayMeters(segment.endStationMeters)}`
}
