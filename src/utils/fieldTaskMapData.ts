import type { FieldTaskDetail, FieldSubmission } from '../api/services/fieldTaskReadService'
import type { PhotoRef } from '../pages/(sup)/evidence-closeout/types'
import { parseTaskLocation } from './taskLocationInstructions'

export interface FieldMapRepairScope { packageId: string; itemId: string; attemptId: string | null; submissionId: string | null }
export function validMapPoint(point: unknown): point is [number, number] {
  return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90
}
/** Only the viewed, effective task submission can contribute photo locations. */
export function fieldMapPhotos(task: FieldTaskDetail, submission: FieldSubmission | null, repair?: FieldMapRepairScope): PhotoRef[] {
  if (task.mode && task.mode !== 'MEASURE_ONLY' && !repair) return []
  if (!submission || submission.taskId !== task.id || (repair ? submission.id !== repair.submissionId : submission.id !== task.latestSubmissionId)) return []
  if (repair && (!repair.attemptId || submission.currentRepair?.itemId !== repair.itemId || submission.currentRepair.attemptId !== repair.attemptId ||
    submission.currentRepair.isEffectiveSubmission !== true || submission.currentRepair.effectiveSubmissionId !== submission.id)) return []
  const seen = new Set<string>()
  return (submission.evidence ?? []).flatMap(e => {
    const ref = submission.evidenceReferences?.find(r => r.captureOriginId === e.captureOriginId)
    const fileId = e.fileId ?? ref?.fileId
    if (!fileId || ref && e.fileId && e.fileId !== ref.fileId || seen.has(fileId) || !['BEFORE','AFTER','MEASUREMENT'].includes(e.purpose ?? '') || !validMapPoint([e.coordinates?.longitude,e.coordinates?.latitude])) return []
    seen.add(fileId)
    return [{ fileId, taskId: task.id, purpose: e.purpose!, capturedAt:e.capturedAt, coordinates:e.coordinates, checksum:ref?.checksumSha256 ?? e.checksumSha256 ?? undefined,
      source:'SUBMISSION' as const, repair: repair ? {packageId:repair.packageId,itemId:repair.itemId} : undefined }]
  })
}
export function proposedMapOffsets(task: FieldTaskDetail, itemId?: string | null): number[] {
  const { location } = parseTaskLocation(task.instructions ?? '', task.mode)
  if (location?.kind === 'measure') return [location.geometricOffsetMeters]
  if (location?.kind === 'repair' && location.itemId === itemId && location.routeVersionId === task.routeVersionId && location.segmentSetId === (task.segmentSetId ?? null) && location.fromOffset !== null && location.toOffset !== null) return [location.fromOffset,location.toOffset]
  return []
}
