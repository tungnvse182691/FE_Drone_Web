import { apiClient } from '../client'
import { isAxiosError } from 'axios'

export type MeasurementScope = {
  physicalRoadId: string; routeVersionId: string; segmentSetId: string | null; layoutRevisionId?: string | null; slabId?: string | null
  fromMeters: number; toMeters: number; offsetFromMeters: number; offsetToMeters: number
}
export type PointRow = {
  projectId?: string; flowVersion?: number; authorityMode?: string; assignmentMode?: string; subjectKind?: string
  subjectVersion?: { kind: string; id: string; version: string }; latestReviewId?: string; startOriginId?: string; originalStartedAt?: string
  normalReferral?: { id: string; state: string; assessmentId: string; version: string; contentHash: string; measurementAccepted: boolean }
  measurement?: { assessmentId: string; photos: PointPhoto[]; facts: { defectTypeCode: string; observedAt: string; checklistVersion?: string
    locationProof?: { observedChainageMeters?: number }; scope: MeasurementScope; measurements: { sampleId: string; type: string; value?: number; unit?: string }[] } }
  evaluation?: { measurementReadiness: string; fastTrackDisposition: string; reasonCodes: string[]; executionAdmission: string; rules?: { code: string; observed?: number; unit: string; minimum: number; maximum: number; result: string }[] }
  id: string; parentTaskId: string; state: string; sourceState: string; createdAt: string; version: string }
export type Point = PointRow & {
  assignmentId: string; crewId: string; defectId?: string; sourceVersion?: string
  latestAssessmentId?: string; latestSubmissionId?: string; executionTimeBasis?: string
  startedAt?: string; finishedAt?: string; windowExpiresAt?: string
  claimedStartedAt?: string; claimedFinishedAt?: string; confirmedAt?: string
}
export type PointPhoto = { fileId: string; purpose: string }
export type PointEntry = {
  id: string; originId: string; kind: string; serverRecordedAt: string
  payload?: Record<string, unknown>; photos?: PointPhoto[]; reasonCodes?: string[]; resultVersion?: string
}
export type Candidate = {
  defectId: string; version?: string; distanceMeters?: number | null; accuracyMeters?: number | null
  reasonCodes?: string[]; evidenceRefs?: string[]
}
export type GroupMember = {
  itemId: string; packageId: string; defectId: string; contextId: string; itemVersion?: string
  state: string; confirmed: boolean; taskId?: string
}
export type Group = {
  id: string; name: string; state: string; recordedState?: string; confirmedCount: number; members: GroupMember[]; version: string
}
export type GroupCandidate = {
  packageId: string; itemId: string; itemVersion?: string
  grouping: { defectId: string; hasConflictingWork: boolean; locationVersion?: string | null }
  context: null | { id: string; defectId: string; sourceSubmissionId: string | null; measuredSourceId?: string; measuredSourceVersion?: string; sourceHash: string; chainageMeters: number; roadPart: string; methodCode: string; physicalRoadId: string; routeVersionId: string }
}
export type GroupSuggestion = {
  fromMeters: number; toMeters: number; methodCode: string; roadPart: string; physicalRoadId: string; routeVersionId: string
  members: { defectId: string; chainageMeters: number; version?: string; locationVersion?: string | null }[]
}
export type GroupProgress = { state: string; steps: { itemId: string; state: string; code?: string; taskId?: string }[] }
const project = (id: string) => '/projects/' + encodeURIComponent(id)
export const pointPath = (id: string, pointId: string) => project(id) + '/field-repair-points/' + encodeURIComponent(pointId)
export const groupPath = (id: string, groupId?: string) => project(id) + '/normal-dispatch-groups' + (groupId ? '/' + encodeURIComponent(groupId) : '')
export const taskPath = (id: string, taskId: string) => project(id) + '/field-inspection-tasks/' + encodeURIComponent(taskId)
export function strongVersion(value: unknown): string {
  if (typeof value !== 'string' || value.length < 3 || !/^"[\x21\x23-\x7e\x80-\xff]*"$/.test(value)) {
    throw new Error('Máy chủ chưa trả Strong ETag hợp lệ. Hãy tải lại hồ sơ trước khi thao tác.')
  }
  return value
}
export function unifiedError(error: unknown): string {
  if (isAxiosError(error)) {
    const status = error.response?.status
    const detail = error.response?.data as { detail?: string; code?: string; correlationId?: string; reasonCodes?: string[]; blockingReasons?: {memberId?: string; code: string}[] } | undefined
    const message = detail?.code === 'feature_disabled' ? 'Máy chủ chưa bật tính năng này.'
      : status === 409 && detail?.code === 'point_source_decision_required' ? 'Chọn “Xác minh nguồn Crew”, xử lý nguồn phát sinh rồi mở lại điểm để nghiệm thu.'
      : status === 409 && detail?.code === 'point_admission_denied' && detail.reasonCodes?.includes('FIELD_SCOPE_CONFLICT')
        ? 'Có xung đột phạm vi xử lý. Đối chiếu lỗi, phần việc, ảnh và lịch sử trước khi quyết định.'
      : status === 412 ? 'Hồ sơ đã thay đổi. Đọc lại trước khi thao tác.'
      : status === 428 ? 'Thiếu phiên bản đối chiếu. Hãy tải lại hồ sơ.'
      : status === 409 ? 'Máy chủ từ chối thao tác. Kiểm tra dữ liệu hiện hành và tải lại nếu có xung đột.'
      : status === 403 ? 'Bạn không có quyền thực hiện thao tác này.'
        : status === 404 ? 'Không tìm thấy hồ sơ trong phạm vi hiện tại.'
          : 'Không thể hoàn thành yêu cầu.'
    return [message, detail?.detail, detail?.code, ...(detail?.blockingReasons?.map(r => [r.memberId?.slice(0,8), r.code].filter(Boolean).join(' · ')) ?? []), ...(Array.isArray(detail?.reasonCodes) ? detail.reasonCodes : []), detail?.correlationId].filter(Boolean).join(' · ')
  }
  return error instanceof Error ? error.message : 'Không thể hoàn thành yêu cầu.'
}
export type UnifiedCommand = { body: object; key: string; etag?: string }
export function prepareUnifiedCommand(body: object, etag?: unknown): UnifiedCommand {
  return { body, key: crypto.randomUUID(), ...(etag === undefined ? {} : { etag: strongVersion(etag) }) }
}
export function runUnifiedCommand<T>(path: string, command: UnifiedCommand, assertActive?: () => void) {
  return apiClient.post<T>(path, command.body, {
    headers: {
      'Idempotency-Key': command.key,
      ...(command.etag ? { 'If-Match': command.etag } : {}),
    },
    transformRequest: [(body: unknown) => {
      assertActive?.()
      return JSON.stringify(body)
    }],
  })
}
export const unifiedField = {
  points(projectId: string, params: { parentTaskId?: string; state?: string; cursor?: string; flowVersion?: 3; limit?: number }, signal?: AbortSignal) {
    return apiClient.get<{ items: PointRow[]; nextCursor?: string }>(project(projectId) + '/field-repair-points', {
      params: { limit: 30, ...params }, signal,
    }).then(result => result.data)
  },
  point(projectId: string, pointId: string, signal?: AbortSignal) {
    return apiClient.get<Point>(pointPath(projectId, pointId), { signal })
  },
  history(projectId: string, pointId: string, afterEntryId?: string, signal?: AbortSignal) {
    return apiClient.get<{ point: Point; entries: PointEntry[]; originalWindowStartedAt?: string; nextAfterEntryId?: string }>(pointPath(projectId, pointId) + '/history', {
      params: { afterEntryId }, signal,
    }).then(result => result.data)
  },
  candidates(projectId: string, sourceId: string, cursor?: string, signal?: AbortSignal) {
    return apiClient.get<{ items: Candidate[]; sourceEvidenceRefs?: string[]; matchingLocationStatus?: string; nextCursor?: string }>(project(projectId) + '/candidates', {
      params: { sourceKind: 'FIELD_OBSERVATION', sourceId, expand: true, pageSize: 30, cursor }, signal,
    }).then(result => result.data)
  },
  groups(projectId: string, afterGroupId?: string, signal?: AbortSignal) {
    return apiClient.get<{ items: Group[]; nextAfterGroupId?: string }>(groupPath(projectId), { params: { limit: 20, afterGroupId }, signal })
      .then(result => result.data)
  },
  group(projectId: string, groupId: string, signal?: AbortSignal) {
    return apiClient.get<Group>(groupPath(projectId, groupId), { signal })
  },
  groupCandidates(projectId: string, signal?: AbortSignal) {
    return apiClient.get<{ items: GroupCandidate[]; suggestions: { suggestions?: GroupSuggestion[]; exclusions?: { defectId: string; reason: string }[] } }>(
      project(projectId) + '/normal-dispatch-candidates', { signal },
    ).then(result => result.data)
  },
  dispatchProgress(projectId: string, groupId: string, intentId: string, signal?: AbortSignal) {
    return apiClient.get<GroupProgress>(groupPath(projectId, groupId) + '/dispatches/' + encodeURIComponent(intentId), { signal })
      .then(result => result.data)
  },
}
