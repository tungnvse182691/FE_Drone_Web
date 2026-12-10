import { isAxiosError } from 'axios'
import { apiClient } from '../client'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'

export type LateClaimState =
  | 'DRAFT'
  | 'PENDING_PM'
  | 'SUPPLEMENT_REQUIRED'
  | 'ACCEPTED_RESULT_ONLY'
  | 'REJECTED'

export type LateClaimEntryKind =
  | 'CREATED'
  | 'SUBMITTED'
  | 'REQUEST_SUPPLEMENT'
  | 'REJECT'
  | 'ACCEPT_RESULT'

export type LateClaimDecisionKind = 'REQUEST_SUPPLEMENT' | 'REJECT' | 'ACCEPT_RESULT'

export interface LateClaimContext {
  projectId: string
  packageId: string
  itemId: string
  taskId: string
}

export interface LateClaimListItemDto {
  id: string
  taskId: string
  crewId: string
  state: LateClaimState
  revision: number
  createdAt: string
  version: string
}

export interface LateClaimListResponseDto {
  items: LateClaimListItemDto[]
  nextAfterId: string | null
}

export interface LateClaimSourceReadbackDto {
  startBindingId: string
  startBatchId: string
  startAdmissionId: string
  startOriginId: string
  startEffectId: string
  startContentHash: string
  deviceRegistrationId: string
  authorizationId: string | null
  assessmentId: string | null
  originalWindowStart: string | null
  originalWindowEnd: string | null
  claimedStartAt: string | null
  startReceivedAt: string | null
  finishOriginId: string | null
  finishEffectId: string | null
  finishContentHash: string | null
  finishBatchId: string | null
  finishAdmissionId: string | null
  claimedFinishAt: string | null
}

export interface LateClaimEvidenceReadbackDto {
  fileId: string
  checksumSha256: string
  fileVersion?: string | null
  claimedCapturedAt?: string | null
}

export interface LateClaimHistoryEntryDto {
  id: string
  previousEntryId: string | null
  kind: LateClaimEntryKind
  actorId: string
  reason: string
  recordedAt: string
  contentHash?: string | null
  source: LateClaimSourceReadbackDto | null
  evidence: LateClaimEvidenceReadbackDto[]
  missingReasons: string[]
  originalTimeVerified: false
  executionAuthorizationCreated: false
  formalRepairResolved: false
}

export interface LateClaimDetailDto {
  id: string
  projectId: string
  packageId: string
  itemId: string
  taskId: string
  crewId: string
  startOriginId: string
  state: LateClaimState
  revision: number
  latestSubmissionId: string | null
  version: string
  history: LateClaimHistoryEntryDto[]
  originalTimeVerified: false
  executionAuthorizationCreated: false
  formalRepairResolved: false
  etag: string
}

export interface LateClaimDecisionRequest {
  decision: LateClaimDecisionKind
  reason: string
  evidenceReviewed?: boolean
  originalTimeUnverifiedAcknowledged?: boolean
  noRetroactiveAuthorityAcknowledged?: boolean
}

export interface LateClaimPendingJournal {
  actorId: string
  path: string
  key: string
  etag: string
  bodyJson: string
  decision: LateClaimDecisionKind
  reason: string
  received?: boolean
  rejected?: boolean
  conflict?: boolean
}

export interface LateClaimEvidenceMetaDto {
  id?: string
  fileId?: string
  originalName?: string | null
  mediaType?: string | null
  sizeBytes?: number | null
  status?: string | null
  checksumSha256?: string | null
  version?: string | null
}

export const LATE_CLAIM_STATE_LABEL: Record<LateClaimState, string> = {
  DRAFT: 'Crew đang chuẩn bị hồ sơ',
  PENDING_PM: 'Chờ PM đối soát',
  SUPPLEMENT_REQUIRED: 'Cần Crew bổ sung',
  ACCEPTED_RESULT_ONLY: 'Đã chấp nhận kết quả ngoại lệ',
  REJECTED: 'Hồ sơ ngoại lệ bị từ chối',
}

export const LATE_CLAIM_ENTRY_LABEL: Record<LateClaimEntryKind, string> = {
  CREATED: 'Khởi tạo hồ sơ khai báo muộn',
  SUBMITTED: 'Crew nộp hồ sơ / bổ sung',
  REQUEST_SUPPLEMENT: 'PM yêu cầu bổ sung',
  REJECT: 'PM từ chối hồ sơ ngoại lệ',
  ACCEPT_RESULT: 'PM chấp nhận kết quả ngoại lệ',
}

export const LATE_CLAIM_MISSING_REASON_LABEL: Record<string, string> = {
  SIGNED_FINISH_REQUIRED: 'Chưa có nguồn FINISH đã ký hợp lệ',
  VERIFIED_AFTER_REQUIRED: 'Chưa có ảnh AFTER đã xác minh (VERIFIED)',
  COMPLETION_DECLARATION_REQUIRED: 'Crew chưa khai báo hoàn tất sửa chữa',
  CLAIMED_TIME_WINDOW_CONFLICT: 'Cửa sổ quyền gốc / thứ tự hoặc giờ khai báo mâu thuẫn',
  SOURCE_DEVICE_REVOKED: 'Thiết bị ký nguồn đã bị thu hồi',
  SIGNED_TIME_METADATA_CONFLICT: 'Metadata thời gian đã ký bị mâu thuẫn hoặc không hợp lệ',
  CURRENT_REPAIR_SOURCE_CONFLICT: 'Nguồn đánh giá / kế hoạch / nghĩa vụ sửa chữa hiện hành đã đổi',
  ORIGINAL_COVERAGE_UNAVAILABLE: 'Độ phủ tuyến (coverage mapping) gốc/hiện hành không đạt',
  CURRENT_EXECUTION_AUTHORITY_DENIED: 'Không còn thẩm quyền thi công hiện hành',
  TEST_ONLY_SOURCE_NOT_EXECUTABLE: 'Nguồn thử nghiệm (TEST_ONLY) không đủ điều kiện thi công',
}

export function formatLateClaimMissingReason(code: string): string {
  return LATE_CLAIM_MISSING_REASON_LABEL[code] || `Lý do từ máy chủ: ${code}`
}

export class LateClaimConflictError extends Error {
  readonly code?: string
  readonly correlationId?: string
  constructor(message: string, code?: string, correlationId?: string) {
    super(message)
    this.name = 'LateClaimConflictError'
    this.code = code
    this.correlationId = correlationId
  }
}

export function lateClaimBasePath(ctx: LateClaimContext): string {
  return `/projects/${ctx.projectId}/repair-packages/${ctx.packageId}/items/${ctx.itemId}/tasks/${ctx.taskId}/late-claims`
}

export function lateClaimEvidenceBasePath(ctx: LateClaimContext, fileId: string): string {
  return `/projects/${ctx.projectId}/repair-packages/${ctx.packageId}/items/${ctx.itemId}/source-tasks/${ctx.taskId}/evidence/${fileId}`
}

export function normalizeStrongEtag(headerEtag?: string | null, fallbackVersion?: string | null): string {
  const raw = (headerEtag || '').trim()
  if (raw) {
    if (raw.startsWith('W/') || raw.startsWith('w/')) {
      throw new Error('Cần strong claim ETag; không được dùng weak ETag.')
    }
    if (/^"[^"]+"$/.test(raw)) return raw
    return `"${raw.replace(/^"|"$/g, '')}"`
  }
  const ver = (fallbackVersion || '').trim()
  if (!ver) throw new Error('Thiếu strong ETag / version của hồ sơ khai báo muộn.')
  if (ver.startsWith('W/') || ver.startsWith('w/')) {
    throw new Error('Cần strong claim ETag; không được dùng weak ETag.')
  }
  return /^"[^"]+"$/.test(ver) ? ver : `"${ver}"`
}

export function buildLateClaimDecisionBody(input: LateClaimDecisionRequest): Record<string, unknown> {
  const reason = input.reason.trim()
  if (!reason || reason.length > 2000) {
    throw new Error('Lý do quyết định bắt buộc và tối đa 2.000 ký tự.')
  }
  if (input.decision === 'REQUEST_SUPPLEMENT' || input.decision === 'REJECT') {
    return {
      decision: input.decision,
      reason,
    }
  }
  if (input.decision === 'ACCEPT_RESULT') {
    if (
      input.evidenceReviewed !== true ||
      input.originalTimeUnverifiedAcknowledged !== true ||
      input.noRetroactiveAuthorityAcknowledged !== true
    ) {
      throw new Error('Cần xác nhận đầy đủ cả 3 cam kết độc lập trước khi chấp nhận kết quả ngoại lệ.')
    }
    return {
      decision: 'ACCEPT_RESULT',
      reason,
      evidenceReviewed: true,
      originalTimeUnverifiedAcknowledged: true,
      noRetroactiveAuthorityAcknowledged: true,
    }
  }
  throw new Error('Loại quyết định hồ sơ khai báo muộn không hợp lệ.')
}

export function lateClaimErrorText(error: unknown): string {
  if (!isAxiosError(error)) {
    return error instanceof Error ? error.message : 'Không thể xử lý hồ sơ khai báo muộn.'
  }
  const status = error.response?.status
  const data = error.response?.data as { code?: string; detail?: string; title?: string; correlationId?: string } | undefined
  const code = data?.code || ''
  const corr = data?.correlationId || (error.response?.headers?.['x-correlation-id'] as string | undefined)
  const suffix = [code && `[${code}]`, corr && `Mã đối chiếu: ${corr}`].filter(Boolean).join(' · ')
  const withSuffix = (msg: string) => (suffix ? `${msg} (${suffix})` : msg)

  if (status === 400) return withSuffix(data?.detail || 'Dữ liệu gửi lên hoặc điều kiện ETag chưa hợp lệ.')
  if (status === 401) return withSuffix('Phiên đăng nhập đã hết hạn hoặc không hợp lệ.')
  if (status === 403) {
    if (code === 'csrf_failed') return withSuffix('Token bảo mật CSRF không hợp lệ cho phiên hiện tại.')
    if (code === 'current_review_assignee_required') return withSuffix('Chỉ PM đang giữ nhiệm vụ thẩm định hiện hành mới được quyết định.')
    if (code === 'repair_binding_not_current' || code === 'repair_assignment_not_current') {
      return withSuffix('Liên kết nhiệm vụ hoặc phân công đã thay đổi; hãy tải lại hồ sơ để đối soát.')
    }
    if (code === 'evidence_access_forbidden') return withSuffix('Không có quyền truy cập tệp minh chứng của nhiệm vụ này.')
    return withSuffix('Bạn không có quyền thực hiện thao tác trên hồ sơ khai báo muộn này.')
  }
  if (status === 404) {
    if (code === 'evidence_not_found') return withSuffix('Không tìm thấy tệp minh chứng trong phạm vi nhiệm vụ.')
    return withSuffix('Không tìm thấy hồ sơ khai báo muộn hoặc bối cảnh nhiệm vụ trong phạm vi quyền.')
  }
  if (status === 409) {
    if (code === 'late_claim_source_invalid') return withSuffix('Chưa đủ căn cứ nguồn đã ký để mở hồ sơ ngoại lệ. Giữ nguyên hồ sơ nguồn và đối chiếu lại kết quả đồng bộ.')
    if (code === 'late_claim_exists') return withSuffix('Nguồn START này đã có hồ sơ ngoại lệ. Hãy tải lại danh sách để mở hồ sơ hiện có.')
    if (code === 'late_claim_evidence_time_conflict') return withSuffix('Thời điểm khai báo của minh chứng mâu thuẫn với nguồn hồ sơ. Hãy đối chiếu lại, không sửa giờ gốc.')
    if (code === 'evidence_pending') return withSuffix('Ảnh minh chứng đang chờ xác minh. Hãy tải lại hồ sơ sau khi ảnh được xác minh.')
    if (code === 'evidence_version_mismatch') return withSuffix('Phiên bản ảnh minh chứng đã thay đổi. Hãy đọc lại hồ sơ và đối chiếu đúng ảnh.')
    if (code === 'concurrency_conflict') return withSuffix('Hồ sơ đã thay đổi trên máy chủ. Đã giữ bản nháp; hãy đọc lại chi tiết rồi xác nhận ý định mới.')
    if (code === 'idempotency_key_reused') return withSuffix('Khóa Idempotency-Key đã dùng cho nội dung khác. Hãy đối chiếu lệnh đang chờ.')
    if (code === 'late_claim_sources_incomplete') return withSuffix('Hồ sơ chưa đủ nguồn/điều kiện hiện hành để ACCEPT_RESULT. Không thể ép chấp nhận; hãy đối soát hoặc yêu cầu Crew bổ sung.')
    if (code === 'invalid_state_transition') return withSuffix('Trạng thái hồ sơ không còn cho phép thao tác này (hồ sơ đã chuyển trạng thái hoặc kết thúc).')
    if (code === 'field_observation_online_start_required') return withSuffix('Lỗi phát sinh hiện trường bắt buộc START trực tuyến; không dùng hồ sơ khai báo muộn để vượt điều kiện này.')
    if (code === 'late_claim_binding_not_current' || code === 'project_not_active') {
      return withSuffix('Dự án hoặc liên kết nhiệm vụ không còn ở trạng thái cho phép ghi quyết định.')
    }
    return withSuffix(data?.detail || 'Yêu cầu xung đột với trạng thái hiện tại của hồ sơ.')
  }
  if (status === 428) return withSuffix('Thiếu điều kiện tiên quyết (If-Match / Idempotency-Key). Hãy tải lại hồ sơ.')
  if (status && status >= 500) return withSuffix('Máy chủ đang gặp lỗi. Chưa rõ kết quả thao tác; có thể thử lại đúng lệnh đã lưu.')
  return withSuffix(data?.detail || error.message || 'Không kết nối được máy chủ.')
}

const activeWrites = new Set<string>()

function journalStorageKey(actorId: string, ctx: LateClaimContext, claimId: string): string {
  return `rg_late_claim_dec_${actorId}_${ctx.projectId}_${ctx.packageId}_${ctx.itemId}_${ctx.taskId}_${claimId}`
}

function getActorScope() {
  const s = useAuthStore.getState()
  if (!s.isAuthenticated || !s.user?.id) {
    throw new Error('Phiên đăng nhập không còn hiệu lực.')
  }
  return { authEpoch: s.authEpoch, userId: s.user.id, role: s.user.role }
}

function assertActorScope(expected: { authEpoch: number; userId: string; role: RoleCode }, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const s = useAuthStore.getState()
  if (!s.isAuthenticated || s.authEpoch !== expected.authEpoch || s.user?.id !== expected.userId || s.user.role !== expected.role) {
    throw new Error('Phiên tài khoản đã thay đổi; hủy kết quả hồ sơ khai báo muộn cũ.')
  }
}

function assertValidDetail(raw: any, headerEtag?: string | null): LateClaimDetailDto {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !Array.isArray(raw.history)) {
    throw new Error('Dữ liệu chi tiết hồ sơ khai báo muộn không đúng contract.')
  }
  const etag = normalizeStrongEtag(headerEtag, raw.version)
  return {
    ...raw,
    originalTimeVerified: false,
    executionAuthorizationCreated: false,
    formalRepairResolved: false,
    etag,
  } as LateClaimDetailDto
}

export const repairLateClaimService = {
  pendingDecision(ctx: LateClaimContext, claimId: string): LateClaimPendingJournal | null {
    const user = useAuthStore.getState().user
    if (!user?.id || user.role !== RoleCode.PROJECT_MANAGER) return null
    const raw = sessionStorage.getItem(journalStorageKey(user.id, ctx, claimId))
    if (!raw) return null
    try {
      const parsed = JSON.parse(raw) as LateClaimPendingJournal
      if (!parsed.key || !parsed.etag || !parsed.bodyJson || parsed.actorId !== user.id) return null
      return parsed
    } catch {
      return null
    }
  },

  discardPendingDecision(ctx: LateClaimContext, claimId: string): void {
    const user = useAuthStore.getState().user
    if (!user?.id) return
    const key = journalStorageKey(user.id, ctx, claimId)
    if (activeWrites.has(key)) return
    sessionStorage.removeItem(key)
  },

  async list(
    ctx: LateClaimContext,
    params?: { limit?: number; afterId?: string | null; state?: LateClaimState | 'ALL' },
    signal?: AbortSignal,
  ): Promise<LateClaimListResponseDto> {
    const scope = getActorScope()
    const queryParams: Record<string, string | number> = {
      limit: Math.min(100, Math.max(1, params?.limit ?? 50)),
    }
    if (params?.afterId) queryParams.afterId = params.afterId
    if (params?.state && params.state !== 'ALL') queryParams.state = params.state

    const { data } = await apiClient.get<LateClaimListResponseDto>(lateClaimBasePath(ctx), {
      params: queryParams,
      signal,
    })
    assertActorScope(scope, signal)
    if (!data || !Array.isArray(data.items)) {
      throw new Error('Danh sách hồ sơ khai báo muộn sai contract.')
    }
    return {
      items: data.items,
      nextAfterId: typeof data.nextAfterId === 'string' && data.nextAfterId ? data.nextAfterId : null,
    }
  },

  async detail(ctx: LateClaimContext, claimId: string, signal?: AbortSignal): Promise<LateClaimDetailDto> {
    const scope = getActorScope()
    const response = await apiClient.get<Omit<LateClaimDetailDto, 'etag'>>(`${lateClaimBasePath(ctx)}/${claimId}`, {
      signal,
    })
    assertActorScope(scope, signal)
    return assertValidDetail(response.data, response.headers?.etag)
  },

  async decide(
    ctx: LateClaimContext,
    claimId: string,
    input: LateClaimDecisionRequest,
    claimEtag: string,
    options?: { replayPending?: boolean },
  ): Promise<{ detail: LateClaimDetailDto; replayed: boolean }> {
    const scope = getActorScope()
    if (scope.role !== RoleCode.PROJECT_MANAGER) {
      throw new Error('Chỉ Chỉ huy trưởng (PM) đúng quyền mới được quyết định hồ sơ khai báo muộn.')
    }
    const storeKey = journalStorageKey(scope.userId, ctx, claimId)
    if (activeWrites.has(storeKey)) {
      throw new Error('Đang gửi quyết định cho hồ sơ này. Vui lòng chờ.')
    }

    const held = this.pendingDecision(ctx, claimId)
    const path = `${lateClaimBasePath(ctx)}/${claimId}/decisions`

    let journal: LateClaimPendingJournal
    if (options?.replayPending) {
      if (!held) throw new Error('Không còn lệnh quyết định đang chờ để thử lại.')
      if (held.conflict) throw new Error('Hồ sơ đã xung đột phiên bản (409); cần đọc lại và xác nhận ý định mới.')
      journal = held
    } else {
      const strongEtag = normalizeStrongEtag(claimEtag)
      const bodyObj = buildLateClaimDecisionBody(input)
      const bodyJson = JSON.stringify(bodyObj)
      if (held && !held.rejected && !held.conflict) {
        if (held.bodyJson !== bodyJson || held.etag !== strongEtag) {
          throw new Error('Đang có lệnh quyết định trước chưa rõ kết quả. Hãy thử lại đúng lệnh cũ hoặc đọc lại hồ sơ.')
        }
        journal = held
      } else {
        journal = {
          actorId: scope.userId,
          path,
          key: crypto.randomUUID(),
          etag: strongEtag,
          bodyJson,
          decision: input.decision,
          reason: input.reason.trim(),
        }
      }
    }

    activeWrites.add(storeKey)
    try {
      sessionStorage.setItem(storeKey, JSON.stringify(journal))
      let replayed = Boolean(journal.received)
      if (!journal.received) {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'Idempotency-Key': journal.key,
          'If-Match': journal.etag,
        }
        if (!useAuthStore.getState().token) {
          headers['X-CSRF-TOKEN'] = await useAuthStore.getState().ensureCsrfToken()
        }
        assertActorScope(scope)

        const response = await apiClient.post(journal.path, journal.bodyJson, {
          headers,
          transformRequest: [
            (data: unknown) => {
              assertActorScope(scope)
              return typeof data === 'string' ? data : JSON.stringify(data)
            },
          ],
        })
        assertActorScope(scope)

        if (response.status !== 200 && response.status !== 201) {
          throw new Error(`Phản hồi quyết định không đúng contract (HTTP ${response.status}).`)
        }
        journal.received = true
        sessionStorage.setItem(storeKey, JSON.stringify(journal))

        replayed =
          response.status === 200 ||
          String(response.headers?.['idempotency-replayed'] || '').toLowerCase() === 'true'
      }

      // Always GET fresh detail readback so UI reflects current authoritative state (especially on 200 replay)
      const freshDetail = await this.detail(ctx, claimId)
      assertActorScope(scope)
      sessionStorage.removeItem(storeKey)
      return { detail: freshDetail, replayed }
    } catch (error) {
      assertActorScope(scope)
      if (isAxiosError(error)) {
        const status = error.response?.status
        const code = (error.response?.data as { code?: string; correlationId?: string } | undefined)?.code
        const corr = (error.response?.data as { correlationId?: string } | undefined)?.correlationId
        if (!journal.received && status === 409 && code === 'concurrency_conflict') {
          journal.conflict = true
          sessionStorage.setItem(storeKey, JSON.stringify(journal))
          throw new LateClaimConflictError(lateClaimErrorText(error), code, corr)
        }
        if (!journal.received && status && status >= 400 && status < 500 && code !== 'idempotency_key_reused') {
          journal.rejected = true
          sessionStorage.removeItem(storeKey)
        }
      }
      throw error
    } finally {
      activeWrites.delete(storeKey)
    }
  },

  async readEvidenceMetadata(
    ctx: LateClaimContext,
    fileId: string,
    signal?: AbortSignal,
  ): Promise<LateClaimEvidenceMetaDto> {
    const scope = getActorScope()
    const { data } = await apiClient.get<LateClaimEvidenceMetaDto>(lateClaimEvidenceBasePath(ctx, fileId), {
      signal,
    })
    assertActorScope(scope, signal)
    return data
  },

  async readEvidenceContent(
    ctx: LateClaimContext,
    fileId: string,
    signal?: AbortSignal,
  ): Promise<Blob> {
    const scope = getActorScope()
    const { data } = await apiClient.get<Blob>(`${lateClaimEvidenceBasePath(ctx, fileId)}/content`, {
      responseType: 'blob',
      signal,
    })
    assertActorScope(scope, signal)
    return data
  },
}
