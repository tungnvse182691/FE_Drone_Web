import { isAxiosError } from 'axios'
import { apiClient } from '../client'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { normalizeStrongEtag } from './repairLateClaimService'

export type FieldObservationState =
  | 'DRAFT'
  | 'PENDING_PM'
  | 'SUPPLEMENT_REQUIRED'
  | 'FAST_TRACK_READY'
  | 'KEEP_NEW'
  | 'LINK_EXISTING'
  | 'REJECTED'
  | 'REJECT'

export type FieldObservationDecisionKind =
  | 'REQUEST_SUPPLEMENT'
  | 'KEEP_NEW'
  | 'LINK_EXISTING'
  | 'REJECT'

export interface FieldObservationEvidenceDto {
  fileId: string
  checksumSha256: string
  longitude?: number | null
  latitude?: number | null
  capturedAt?: string | null
}

export interface FieldObservationMeasurementDto {
  sampleId?: string
  type: string
  dimension?: string | null
  unit?: string | null
  instrument?: string | null
  method?: string | null
  state: 'KNOWN' | 'UNKNOWN' | string
  value?: number | null
  unknownReason?: string | null
}

export interface FieldObservationScopeDto {
  physicalRoadId?: string | null
  routeVersionId?: string | null
  segmentSetId?: string | null
  layoutRevisionId?: string | null
  slabId?: string | null
  fromMeters?: number | null
  toMeters?: number | null
  offsetFromMeters?: number | null
  offsetToMeters?: number | null
}

export interface FieldObservationRepairBindingDto {
  packageId: string
  itemId: string
  taskId: string
  assignmentId: string
  version: string
}

export interface FieldObservationHistoryEntryDto {
  id: string
  kind?: string
  decision?: string | null
  actorId?: string | null
  reason?: string | null
  recordedAt?: string | null
  reasonCodes?: string[]
  payload?: { defectTypeCode?: string; severity?: number; observedAt?: string; description?: string; evidence?: FieldObservationEvidenceDto[]; scope?: FieldObservationScopeDto }
}

export interface FieldObservationListItemDto {
  id: string
  projectId?: string
  taskId?: string | null
  parentTaskId?: string | null
  crewId?: string | null
  grantId?: string | null
  description?: string | null
  defectTypeCode?: string | null
  severity?: number | null
  observedAt?: string | null
  state: FieldObservationState
  reasonCodes?: string[]
  defectId?: string | null
  version?: string
  createdAt?: string | null
}

export interface FieldObservationListResponseDto {
  items: FieldObservationListItemDto[]
  nextAfterId: string | null
}

export interface FieldObservationDetailDto extends FieldObservationListItemDto {
  version: string
  etag: string
  evidence?: FieldObservationEvidenceDto[]
  scope?: FieldObservationScopeDto | null
  checklistVersion?: string | null
  measurements?: FieldObservationMeasurementDto[]
  stopConditions?: Record<string, boolean | null> | null
  reasonCodes: string[]
  history: FieldObservationHistoryEntryDto[]
  repair: FieldObservationRepairBindingDto | null
}

export interface FieldObservationDecisionRequest {
  originId?: string
  decision: FieldObservationDecisionKind
  reason: string
  defectId?: string | null
  defectVersion?: string
  previousPointConfirmationId?: string
}

export interface FieldObservationPendingJournal {
  actorId: string
  projectId: string
  observationId: string
  originId: string
  key: string
  etag: string
  bodyJson: string
  decision: FieldObservationDecisionKind
  reason: string
  defectId?: string | null
  received?: boolean
  conflict?: boolean
}

export const FIELD_OBSERVATION_STATE_LABEL: Record<FieldObservationState, string> = {
  DRAFT: 'Crew đang soạn nháp',
  PENDING_PM: 'Chờ PM xem xét',
  SUPPLEMENT_REQUIRED: 'Cần Crew bổ sung',
  FAST_TRACK_READY: 'Đạt chuẩn Fast Track (chờ Crew START trực tuyến)',
  KEEP_NEW: 'Đã ghi nhận khiếm khuyết mới',
  LINK_EXISTING: 'Đã liên kết khiếm khuyết hiện có',
  REJECTED: 'Đã từ chối hồ sơ phát sinh',
  REJECT: 'Đã từ chối hồ sơ phát sinh',
}

export const FIELD_OBSERVATION_SEVERITY_LABEL: Record<number, string> = {
  1: 'Mức 1 — Nhẹ',
  2: 'Mức 2 — Trung bình',
  3: 'Mức 3 — Cao',
  4: 'Mức 4 — Nghiêm trọng',
}

const REASON_CODE_LABELS: Record<string, string> = {
  FIELD_GRANT_REQUIRED: 'Chưa có quyền Fast Track theo chuyến được PM cấp trước',
  FIELD_GRANT_NOT_ACTIVE: 'Quyền Fast Track theo chuyến đã hết hạn, chưa đến hạn hoặc đã bị thu hồi',
  FIELD_GRANT_SCOPE_MISMATCH: 'Vị trí / phạm vi lỗi nằm ngoài phạm vi tuyến của quyền Fast Track đã cấp',
  FIELD_LOCATION_UNVERIFIED: 'Chưa xác minh được vị trí định vị theo mốc đoạn tuyến',
  FIELD_COVERAGE_UNVERIFIED: 'Chưa xác minh được độ phủ tuyến (coverage) hợp lệ',
  FIELD_BEFORE_EVIDENCE_REQUIRED: 'Thiếu ảnh minh chứng trước sửa chữa (BEFORE) đã VERIFIED',
  FIELD_SCOPE_CONFLICT: 'Phạm vi tuyến / tấm bê tông có mâu thuẫn cần PM đối soát',
  FIELD_CHECKLIST_VERSION_MISMATCH: 'Phiên bản checklist Crew nộp không khớp chính sách Fast Track hiện hành',
  STOP_CONDITION_OBSERVATION_UNKNOWN: 'Có điều kiện dừng (stop condition) chưa xác minh (UNKNOWN/null) — không coi là an toàn',
}

export function formatObservationReasonCode(code: string): string {
  if (REASON_CODE_LABELS[code]) return REASON_CODE_LABELS[code]
  if (code.startsWith('POLICY_')) return `Điều kiện chính sách Fast Track chưa đạt (${code})`
  return `Mã lý do từ máy chủ: ${code}`
}

export function fieldObservationErrorText(error: unknown): string {
  if (!isAxiosError(error)) {
    return error instanceof Error ? error.message : 'Không thể xử lý hồ sơ lỗi phát sinh hiện trường.'
  }
  const status = error.response?.status
  const data = error.response?.data as { code?: string; detail?: string; correlationId?: string } | undefined
  const code = data?.code || ''
  const corr = data?.correlationId || (error.response?.headers?.['x-correlation-id'] as string | undefined)
  const suffix = [code && `[${code}]`, corr && `Mã đối chiếu: ${corr}`].filter(Boolean).join(' · ')
  const fmt = (m: string) => (suffix ? `${m} (${suffix})` : m)

  if (status === 400) return fmt(data?.detail || 'Dữ liệu quyết định hoặc tham số truy vấn chưa hợp lệ.')
  if (status === 401) return fmt('Phiên đăng nhập đã hết hạn.')
  if (status === 403) {
    if (code === 'csrf_failed') return fmt('Token bảo mật CSRF không hợp lệ cho phiên hiện tại.')
    return fmt('Bạn không có quyền truy cập hoặc quyết định hồ sơ lỗi phát sinh này.')
  }
  if (status === 404) return fmt('Không tìm thấy hồ sơ lỗi phát sinh hoặc khiếm khuyết liên kết.')
  if (status === 409) {
    if (code === 'concurrency_conflict') return fmt('Hồ sơ lỗi phát sinh đã thay đổi trên máy chủ. Hãy tải lại chi tiết rồi xác nhận ý định mới.')
    if (code === 'origin_content_conflict') return fmt('Origin ID đã được dùng cho nội dung khác; không gửi đè.')
    if (code === 'evidence_scope_mismatch') return fmt('Ảnh minh chứng không khớp hồ sơ hoặc checksum SHA-256.')
    if (code === 'field_observation_grant_not_active') return fmt('Quyền Fast Track theo chuyến không còn hiệu lực.')
    if (code === 'field_observation_parent_assignment_changed') return fmt('Phân công nhiệm vụ nguồn đã thay đổi.')
    if (code === 'field_observation_location_changed') return fmt('Vị trí / phạm vi tuyến đã thay đổi so với quyền đã cấp.')
    if (code === 'field_observation_before_photo_required') return fmt('Cần ảnh hiện trạng trước sửa chữa đã xác minh để tạo khiếm khuyết mới. Hãy chọn "Yêu cầu đội hiện trường bổ sung hồ sơ".')
    if (code === 'field_observation_online_start_required') return fmt('Nhiệm vụ Fast Track phát sinh bắt buộc tổ đội bắt đầu trực tuyến; không được dùng khai báo muộn để vượt điều kiện này.')
    return fmt(data?.detail || 'Yêu cầu xung đột với trạng thái hiện tại của hồ sơ.')
  }
  if (status === 428) return fmt('Thiếu điều kiện phiên bản If-Match; hãy tải lại hồ sơ.')
  return fmt(data?.detail || error.message || 'Không thể hoàn tất yêu cầu.')
}

export function buildFieldObservationDecisionBody(input: FieldObservationDecisionRequest, originId: string): Record<string, unknown> {
  const reason = input.reason.trim()
  if (!reason || reason.length > 2000) {
    throw new Error('Lý do quyết định bắt buộc và tối đa 2.000 ký tự.')
  }
  if (input.decision === 'LINK_EXISTING') {
    const defectId = (input.defectId || '').trim()
    if (!defectId) {
      throw new Error('Cần chọn một khiếm khuyết hiện có hợp lệ khi chọn LINK_EXISTING.')
    }
    return {
      originId,
      decision: 'LINK_EXISTING',
      reason,
      defectId,
      ...(input.defectVersion ? { defectVersion: input.defectVersion } : {}),
    }
  }
  if (['REQUEST_SUPPLEMENT', 'KEEP_NEW', 'REJECT'].includes(input.decision)) {
    return {
      originId,
      decision: input.decision,
      reason,
      ...(input.decision === 'KEEP_NEW' && input.previousPointConfirmationId ? { previousPointConfirmationId: input.previousPointConfirmationId } : {}),
    }
  }
  throw new Error('Loại quyết định lỗi phát sinh không hợp lệ.')
}

const activeDecisionWrites = new Set<string>()

function journalKey(actorId: string, projectId: string, observationId: string): string {
  return `rg_field_obs_dec_${actorId}_${projectId}_${observationId}`
}

function assertActor(requirePm = false) {
  const s = useAuthStore.getState()
  if (!s.isAuthenticated || !s.user?.id) throw new Error('Phiên đăng nhập không còn hiệu lực.')
  if (requirePm && s.user.role !== RoleCode.PROJECT_MANAGER) {
    throw new Error('Chỉ Chỉ huy trưởng (PM) mới được ghi quyết định lỗi phát sinh hiện trường.')
  }
  return { authEpoch: s.authEpoch, userId: s.user.id, role: s.user.role }
}

function assertSameActor(expected: { authEpoch: number; userId: string; role: RoleCode }, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const s = useAuthStore.getState()
  if (!s.isAuthenticated || s.authEpoch !== expected.authEpoch || s.user?.id !== expected.userId || s.user.role !== expected.role) {
    throw new Error('Phiên tài khoản đã thay đổi; hủy kết quả lỗi phát sinh cũ.')
  }
}

export const fieldObservationService = {
  pendingDecision(projectId: string, observationId: string): FieldObservationPendingJournal | null {
    const user = useAuthStore.getState().user
    if (!user?.id || user.role !== RoleCode.PROJECT_MANAGER) return null
    const raw = sessionStorage.getItem(journalKey(user.id, projectId, observationId))
    if (!raw) return null
    try {
      const parsed = JSON.parse(raw) as FieldObservationPendingJournal
      return parsed.actorId === user.id && parsed.key && parsed.etag ? parsed : null
    } catch {
      return null
    }
  },

  discardPendingDecision(projectId: string, observationId: string): void {
    const user = useAuthStore.getState().user
    if (!user?.id) return
    const key = journalKey(user.id, projectId, observationId)
    if (activeDecisionWrites.has(key)) return
    sessionStorage.removeItem(key)
  },

  async list(
    projectId: string,
    params?: { state?: FieldObservationState | 'ALL'; limit?: number; afterId?: string | null },
    signal?: AbortSignal,
  ): Promise<FieldObservationListResponseDto> {
    const scope = assertActor(false)
    const queryParams: Record<string, string | number> = {
      limit: Math.min(100, Math.max(1, params?.limit ?? 50)),
    }
    if (params?.state && params.state !== 'ALL') queryParams.state = params.state
    if (params?.afterId) queryParams.afterId = params.afterId
    const { data } = await apiClient.get<FieldObservationListResponseDto>(
      `/projects/${projectId}/field-observations`,
      { params: queryParams, signal },
    )
    assertSameActor(scope, signal)
    if (!data || !Array.isArray(data.items)) {
      throw new Error('Danh sách lỗi phát sinh hiện trường sai contract.')
    }
    return {
      items: data.items,
      nextAfterId: typeof data.nextAfterId === 'string' && data.nextAfterId ? data.nextAfterId : null,
    }
  },

  async detail(projectId: string, observationId: string, signal?: AbortSignal): Promise<FieldObservationDetailDto> {
    const scope = assertActor(false)
    const response = await apiClient.get<Omit<FieldObservationDetailDto, 'etag'>>(
      `/projects/${projectId}/field-observations/${observationId}`,
      { signal },
    )
    assertSameActor(scope, signal)
    const raw = response.data
    if (!raw || typeof raw.id !== 'string') {
      throw new Error('Chi tiết lỗi phát sinh hiện trường sai contract.')
    }
    const etag = normalizeStrongEtag(response.headers?.etag, raw.version)
    const latest = Array.isArray(raw.history) ? raw.history.filter(entry => entry.kind === 'SUBMISSION').at(-1)?.payload : undefined
    return {
      ...raw,
      taskId: raw.taskId ?? raw.parentTaskId,
      description: raw.description ?? latest?.description,
      defectTypeCode: raw.defectTypeCode ?? latest?.defectTypeCode,
      severity: raw.severity ?? latest?.severity,
      observedAt: raw.observedAt ?? latest?.observedAt,
      evidence: raw.evidence ?? latest?.evidence,
      scope: raw.scope ?? latest?.scope,
      reasonCodes: Array.isArray(raw.reasonCodes) ? raw.reasonCodes : [],
      history: Array.isArray(raw.history) ? raw.history : [],
      repair: raw.repair ?? null,
      etag,
    }
  },

  async decide(
    projectId: string,
    observationId: string,
    input: FieldObservationDecisionRequest,
    observationEtag: string,
    options?: { replayPending?: boolean },
  ): Promise<{ detail: FieldObservationDetailDto; replayed: boolean }> {
    const scope = assertActor(true)
    const storeKey = journalKey(scope.userId, projectId, observationId)
    if (activeDecisionWrites.has(storeKey)) {
      throw new Error('Đang gửi quyết định cho hồ sơ lỗi phát sinh này. Vui lòng chờ.')
    }

    const held = this.pendingDecision(projectId, observationId)
    let journal: FieldObservationPendingJournal
    if (options?.replayPending) {
      if (!held) throw new Error('Không còn lệnh quyết định đang chờ để thử lại.')
      if (held.conflict) throw new Error('Hồ sơ đã xung đột phiên bản (409); cần tải lại và xác nhận ý định mới.')
      journal = held
    } else {
      if (held) throw new Error('Hồ sơ có quyết định đang chờ đối soát. Hoàn tất yêu cầu cũ trước khi gửi quyết định mới.')
      const strongEtag = normalizeStrongEtag(observationEtag)
      const originId = input.originId || crypto.randomUUID()
      const bodyObj = buildFieldObservationDecisionBody(input, originId)
      const bodyJson = JSON.stringify(bodyObj)
      journal = {
        actorId: scope.userId,
        projectId,
        observationId,
        originId,
        key: crypto.randomUUID(),
        etag: strongEtag,
        bodyJson,
        decision: input.decision,
        reason: input.reason.trim(),
        defectId: input.defectId ?? null,
      }
    }

    activeDecisionWrites.add(storeKey)
    try {
      sessionStorage.setItem(storeKey, JSON.stringify(journal))
      if (journal.received) {
        const fresh = await this.detail(projectId, observationId)
        assertSameActor(scope)
        sessionStorage.removeItem(storeKey)
        return { detail: fresh, replayed: true }
      }
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Idempotency-Key': journal.key,
        'If-Match': journal.etag,
      }
      if (!useAuthStore.getState().token) {
        headers['X-CSRF-TOKEN'] = await useAuthStore.getState().ensureCsrfToken()
      }
      assertSameActor(scope)

      const response = await apiClient.post(
        `/projects/${projectId}/field-observations/${observationId}/decisions`,
        journal.bodyJson,
        {
          headers,
          transformRequest: [
            (data: unknown) => {
              assertSameActor(scope)
              return typeof data === 'string' ? data : JSON.stringify(data)
            },
          ],
        },
      )
      assertSameActor(scope)
      if (response.status !== 200 && response.status !== 201) {
        throw new Error(`Phản hồi quyết định lỗi phát sinh không đúng contract (HTTP ${response.status}).`)
      }
      journal.received = true
      sessionStorage.setItem(storeKey, JSON.stringify(journal))

      const replayed =
        response.status === 200 ||
        String(response.headers?.['idempotency-replayed'] || '').toLowerCase() === 'true'

      const fresh = await this.detail(projectId, observationId)
      assertSameActor(scope)
      sessionStorage.removeItem(storeKey)
      return { detail: fresh, replayed }
    } catch (error) {
      assertSameActor(scope)
      if (isAxiosError(error)) {
        const status = error.response?.status
        const code = (error.response?.data as { code?: string } | undefined)?.code
        if (!journal.received && status === 409 && code === 'concurrency_conflict') {
          journal.conflict = true
          sessionStorage.setItem(storeKey, JSON.stringify(journal))
        } else if (!journal.received && status && status >= 400 && status < 500) {
          sessionStorage.removeItem(storeKey)
        }
      }
      throw error
    } finally {
      activeDecisionWrites.delete(storeKey)
    }
  },

  async readEvidenceContent(fileId: string, signal?: AbortSignal): Promise<Blob> {
    const scope = assertActor(false)
    const { data } = await apiClient.get<Blob>(`/files/${encodeURIComponent(fileId)}/content`, {
      responseType: 'blob',
      signal,
    })
    assertSameActor(scope, signal)
    return data
  },
}
