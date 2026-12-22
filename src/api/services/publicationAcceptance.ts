import { repairWorkflowService } from './repairWorkflowService'
import { unifiedField, type Point } from './unifiedFieldService'

export async function readPublicationAcceptance(projectId: string, defectId: string, signal: AbortSignal) {
  const profiles = await repairWorkflowService.defectProfiles(projectId, signal)
  const items = (profiles.get(defectId) ?? []).flatMap(p => p.items.filter(item => item.state !== 'Cancelled'))
  if (items.length) return items.every(item => item.state === 'Confirmed')

  // Policy repairs can have a final PM confirmation without a traditional repair package.
  let cursor: string | undefined
  const seen = new Set<string>()
  do {
    const page = await unifiedField.points(projectId, { flowVersion: 3, state: 'CONFIRMED', limit: 50, cursor }, signal)
    if (page.items.some((point: Partial<Point>) =>
      point.projectId === projectId && point.defectId === defectId &&
      point.flowVersion === 3 && point.authorityMode === 'PROJECT_POLICY' &&
      point.state === 'CONFIRMED' && point.confirmedAt && point.latestReviewId && point.latestSubmissionId
    )) return true
    cursor = page.nextCursor
    if (cursor && seen.has(cursor)) throw new Error('Không đọc được trang tiếp theo của danh sách điểm sửa.')
    if (cursor) seen.add(cursor)
  } while (cursor)
  return false
}
