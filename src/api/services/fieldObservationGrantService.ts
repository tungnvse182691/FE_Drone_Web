import { isAxiosError } from 'axios'
import { strongVersion, taskPath } from './unifiedFieldService'
import { apiClient } from '../client'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { normalizeStrongEtag } from './repairLateClaimService'

export interface FieldObservationGrantScopeDto {
  physicalRoadId: string
  routeVersionId: string
  segmentSetId: string | null
  layoutRevisionId?: string | null
  slabId?: string | null
  fromMeters: number
  toMeters: number
  offsetFromMeters: number
  offsetToMeters: number
}

export interface FieldObservationMeasurementRuleDto {
  code: string
  unit: string
  minimum?: number | null
  maximum?: number | null
}

export interface FieldObservationGrantDto {
  id: string
  projectId: string
  taskId: string
  assignmentId: string
  parentAssignmentId?: string
  crewId?: string | null
  policyRevisionId: string
  defectTypeCode?: string | null
  segmentId: string
  scope: FieldObservationGrantScopeDto
  repairPlan: string
  checklistVersion?: string | null
  measurements?: FieldObservationMeasurementRuleDto[]
  stopConditions?: string[]
  startsAt: string
  endsAt: string
  revokedAt?: string | null
  revokeReason?: string | null
  revocationReason?: string | null
  createdAt?: string | null
  version: string
  etag?: string
}

export interface CreateFieldObservationGrantInput {
  assignmentId: string
  policyRevisionId: string
  segmentId: string
  scope: FieldObservationGrantScopeDto
  repairPlan: string
  startsAt: string
  endsAt: string
}

export type GrantRuntimeStatus = 'ACTIVE' | 'UPCOMING' | 'EXPIRED' | 'REVOKED'

/**
 * Các mã chỉ tiêu đo được Backend hỗ trợ cho Field Discovery Fast Track
 * (đối chiếu `RepairWorkflowRepository.DiscoveryMeasurementType` trong RoadGuardSystem).
 */
export const DISCOVERY_MEASUREMENT_CODES = new Set([
  'DepressionDepth',
  'SlabFaultingHeight',
  'ShoulderErosionExtent',
  'Area',
  'DepressionLength',
  'DepressionWidth',
])

export const MEASUREMENT_CODE_LABELS: Record<string, string> = {
  DepressionDepth: 'Độ sâu lún',
  SlabFaultingHeight: 'Chênh cao tấm',
  ShoulderErosionExtent: 'Mức xói lở lề',
  Area: 'Diện tích hư hỏng',
  DepressionLength: 'Chiều dài vùng lún',
  DepressionWidth: 'Chiều rộng vùng lún',
}

export function formatMeasurementCodeLabel(code: string): string {
  return MEASUREMENT_CODE_LABELS[code] || code
}

export function isPolicySupportedForFieldDiscovery(policy: {
  state?: string | null
  revision?: number | null
  measurements?: Array<{ code: string }> | null
}): boolean {
  if (String(policy.state || '').toUpperCase() !== 'PUBLISHED') return false
  if (policy.revision == null) return false
  return Array.isArray(policy.measurements) && policy.measurements.some(m => DISCOVERY_MEASUREMENT_CODES.has(m.code))
}

const GRANT_ELIGIBLE_TASK_STATUSES = new Set([
  'NEWASSIGNED',
  'ACCEPTED',
  'INPROGRESS',
  'SUPPLEMENTREQUIRED',
])

export function isTaskStatusEligibleForGrant(status?: string | null): boolean {
  const normalized = String(status || '').replace(/[\s_-]+/g, '').toUpperCase()
  return GRANT_ELIGIBLE_TASK_STATUSES.has(normalized)
}

export function computeGrantStatus(grant: Pick<FieldObservationGrantDto, 'startsAt' | 'endsAt' | 'revokedAt'>, nowMs = Date.now()): GrantRuntimeStatus {
  if (grant.revokedAt) return 'REVOKED'
  const start = Date.parse(grant.startsAt)
  const end = Date.parse(grant.endsAt)
  if (Number.isFinite(end) && nowMs > end) return 'EXPIRED'
  if (Number.isFinite(start) && nowMs < start) return 'UPCOMING'
  return 'ACTIVE'
}

export const GRANT_STATUS_LABEL: Record<GrantRuntimeStatus, string> = {
  ACTIVE: 'Đang hiệu lực',
  UPCOMING: 'Chưa có hiệu lực',
  EXPIRED: 'Hết hạn',
  REVOKED: 'Đã thu hồi',
}

export function fieldGrantErrorText(error: unknown): string {
  if (!isAxiosError(error)) {
    return error instanceof Error ? error.message : 'Không thể xử lý quyền sửa nhanh theo chuyến.'
  }
  const status = error.response?.status
  const data = error.response?.data as { code?: string; detail?: string; correlationId?: string } | undefined
  const code = data?.code || ''
  const corr = data?.correlationId || (error.response?.headers?.['x-correlation-id'] as string | undefined)
  const suffix = [code && `[${code}]`, corr && `Mã đối chiếu: ${corr}`].filter(Boolean).join(' · ')
  const fmt = (m: string) => (suffix ? `${m} (${suffix})` : m)
  if (status === 400) return fmt(data?.detail || 'Thông tin cấp hoặc thu hồi quyền chưa hợp lệ.')
  if (status === 401) return fmt('Phiên đăng nhập đã hết hạn.')
  if (status === 403) {
    if (code === 'csrf_failed') return fmt('Token bảo mật CSRF không hợp lệ cho phiên hiện tại.')
    return fmt('Bạn không có quyền cấp hoặc thu hồi quyền sửa nhanh trên nhiệm vụ này.')
  }
  if (status === 404) return fmt('Không tìm thấy nhiệm vụ, phân công hoặc quyền sửa nhanh.')
  if (status === 409) {
    if (code === 'concurrency_conflict') return fmt('Quyền sửa nhanh đã thay đổi trên máy chủ; hãy tải lại trước khi thao tác.')
    if (code === 'field_parent_assignment_unavailable') return fmt('Nhiệm vụ hoặc phân công đội hiện trường không còn ở trạng thái cho phép cấp quyền.')
    if (code === 'field_grant_time_conflict') return fmt('Thời gian hiệu lực chưa hợp lệ: phải nằm trong khoảng từ thời điểm phân công đến hạn nhiệm vụ gốc và kết thúc ở tương lai.')
    if (code === 'policy_unavailable') return fmt('Chính sách đã chọn không còn hiệu lực hoặc chưa được hỗ trợ cho lỗi phát sinh.')
    if (code === 'field_grant_scope_mismatch') return fmt('Phạm vi lý trình hoặc phân đoạn không khớp với tuyến và bộ phân đoạn hiện hành của nhiệm vụ.')
    if (code === 'invalid_state_transition') return fmt('Quyền sửa nhanh này đã được thu hồi trước đó.')
    return fmt(data?.detail || 'Yêu cầu xung đột với trạng thái hiện tại của quyền hoặc nhiệm vụ.')
  }
  if (status === 428) return fmt('Thiếu điều kiện phiên bản của quyền; hãy tải lại trước khi thu hồi.')
  return fmt(data?.detail || error.message || 'Không thể hoàn tất yêu cầu.')
}

function assertPmActor() {
  const s = useAuthStore.getState()
  if (!s.isAuthenticated || !s.user?.id || s.user.role !== RoleCode.PROJECT_MANAGER) {
    throw new Error('Chỉ Chỉ huy trưởng (PM) mới được cấp hoặc thu hồi quyền sửa nhanh theo chuyến.')
  }
  return { authEpoch: s.authEpoch, userId: s.user.id, role: s.user.role }
}

function assertSameActor(expected: { authEpoch: number; userId: string; role: RoleCode }, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const s = useAuthStore.getState()
  if (!s.isAuthenticated || s.authEpoch !== expected.authEpoch || s.user?.id !== expected.userId || s.user.role !== expected.role) {
    throw new Error('Phiên tài khoản đã thay đổi; hủy kết quả quyền sửa nhanh cũ.')
  }
}

export function grantDistanceError(
  from: number,
  to: number,
  bounds?: { min?: number | null; max?: number | null },
): string {
  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    return 'Vui lòng nhập đầy đủ lý trình bắt đầu và kết thúc.'
  }
  if (to <= from) {
    return 'Lý trình kết thúc phải lớn hơn lý trình bắt đầu.'
  }
  if (bounds?.min != null && Number.isFinite(bounds.min) && from < bounds.min - 1e-6) {
    return `Lý trình bắt đầu không được nhỏ hơn mốc đầu phân đoạn (${bounds.min} m).`
  }
  if (bounds?.max != null && Number.isFinite(bounds.max) && to > bounds.max + 1e-6) {
    return `Lý trình kết thúc không được vượt quá mốc cuối phân đoạn (${bounds.max} m).`
  }
  return ''
}

export function grantOffsetError(offsetFrom: number, offsetTo: number): string {
  if (!Number.isFinite(offsetFrom) || !Number.isFinite(offsetTo)) {
    return 'Vui lòng nhập đầy đủ độ lệch ngang từ và đến.'
  }
  if (offsetTo <= offsetFrom) {
    return 'Độ lệch ngang đến phải lớn hơn độ lệch ngang từ.'
  }
  return ''
}

export function grantPeriodError(
  startsAt: string,
  endsAt: string,
  bounds?: { assignedAt?: string | null; dueAt?: string | null; nowMs?: number },
): string {
  const start = Date.parse(startsAt)
  const end = Date.parse(endsAt)
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return 'Vui lòng chọn đầy đủ thời điểm bắt đầu và kết thúc hiệu lực.'
  }
  if (end <= start) {
    return 'Thời điểm kết thúc phải sau thời điểm bắt đầu.'
  }
  const now = bounds?.nowMs ?? Date.now()
  if (end <= now) {
    return 'Thời điểm kết thúc hiệu lực phải nằm trong tương lai.'
  }
  if (bounds?.assignedAt) {
    const assigned = Date.parse(bounds.assignedAt)
    if (Number.isFinite(assigned) && start < assigned - 60_000) {
      return 'Thời điểm bắt đầu không được sớm hơn thời điểm phân công nhiệm vụ.'
    }
  }
  if (bounds?.dueAt) {
    const due = Date.parse(bounds.dueAt)
    if (Number.isFinite(due) && end > due) {
      return 'Thời điểm kết thúc không được vượt quá hạn hoàn thành nhiệm vụ gốc.'
    }
  }
  return ''
}

export function validateCreateGrantInput(
  input: CreateFieldObservationGrantInput,
  bounds?: { min?: number | null; max?: number | null; assignedAt?: string | null; dueAt?: string | null; nowMs?: number },
): CreateFieldObservationGrantInput {
  if (!input.assignmentId.trim()) throw new Error('Nhiệm vụ chưa có phân công đội hiện trường đang hiệu lực.')
  if (!input.policyRevisionId.trim()) throw new Error('Vui lòng chọn chính sách sửa nhanh đã công bố.')
  if (!input.segmentId.trim()) throw new Error('Vui lòng chọn phân đoạn tuyến áp dụng.')
  if (!input.scope.physicalRoadId.trim() || !input.scope.routeVersionId.trim() || !input.scope.segmentSetId?.trim()) {
    throw new Error('Phạm vi tuyến chưa xác định đủ tuyến, phiên bản tuyến hoặc bộ phân đoạn đã công bố.')
  }
  const distanceError = grantDistanceError(input.scope.fromMeters, input.scope.toMeters, bounds)
  if (distanceError) throw new Error(distanceError)
  const offsetError = grantOffsetError(input.scope.offsetFromMeters, input.scope.offsetToMeters)
  if (offsetError) throw new Error(offsetError)
  const repairPlan = input.repairPlan.trim()
  if (!repairPlan || repairPlan.length > 1000) {
    throw new Error('Phương án sửa chữa áp dụng là bắt buộc và tối đa 1.000 ký tự.')
  }
  const periodError = grantPeriodError(input.startsAt, input.endsAt, bounds)
  if (periodError) throw new Error(periodError)
  return {
    ...input,
    repairPlan,
    startsAt: new Date(input.startsAt).toISOString(),
    endsAt: new Date(input.endsAt).toISOString(),
  }
}

function normalizeGrantRow(row: FieldObservationGrantDto, etagHeader?: string): FieldObservationGrantDto {
  return {
    ...row,
    assignmentId: row.assignmentId || row.parentAssignmentId || '',
    revokeReason: row.revokeReason ?? row.revocationReason ?? null,
    etag: row.version ? normalizeStrongEtag(etagHeader ?? null, row.version) : row.etag,
  }
}

export const fieldObservationGrantService = {
  async list(projectId: string, taskId: string, signal?: AbortSignal, pointExecution = false): Promise<FieldObservationGrantDto[]> {
    const s = useAuthStore.getState()
    if (!s.isAuthenticated || !s.user?.id) throw new Error('Phiên đăng nhập không còn hiệu lực.')
    const expected = { authEpoch: s.authEpoch, userId: s.user.id, role: s.user.role }
    const { data } = await apiClient.get<FieldObservationGrantDto[] | { items?: FieldObservationGrantDto[] } | { grant: FieldObservationGrantDto }[]>(
      taskPath(projectId, taskId) + (pointExecution ? '/point-execution-grants' : '/observation-grants'),
      { signal },
    )
    assertSameActor(expected, signal)
    const rows = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : []
    return rows.map(row => normalizeGrantRow('grant' in row ? row.grant : row))
  },

  async create(
    projectId: string,
    taskId: string,
    input: CreateFieldObservationGrantInput,
    idempotencyKey?: string,
    bounds?: { min?: number | null; max?: number | null; assignedAt?: string | null; dueAt?: string | null },
    pointExecution = false,
  ): Promise<FieldObservationGrantDto> {
    const scope = assertPmActor()
    const payload = validateCreateGrantInput(input, bounds)
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey || crypto.randomUUID(),
    }
    if (!useAuthStore.getState().token) {
      headers['X-CSRF-TOKEN'] = await useAuthStore.getState().ensureCsrfToken()
    }
    assertSameActor(scope)
    const path = taskPath(projectId, taskId)
    const journal = 'rg_point_grant:' + useAuthStore.getState().user?.id + ':' + path
    const saved = pointExecution ? sessionStorage.getItem(journal) : null
    if (pointExecution) {
      if (saved) {
        const previous = JSON.parse(saved) as { body: typeof payload; key: string; etag: string }
        if (JSON.stringify(previous.body) !== JSON.stringify(payload)) {
          throw new Error('Đã có yêu cầu cấp quyền đang chờ đối soát. Giữ nguyên các giá trị đã gửi và thử lại.')
        }
        headers['Idempotency-Key'] = previous.key
        headers['If-Match'] = strongVersion(previous.etag)
      } else {
        const task = await apiClient.get(path)
        assertSameActor(scope)
        headers['If-Match'] = strongVersion(task.headers.etag)
        sessionStorage.setItem(journal, JSON.stringify({ body: payload, key: headers['Idempotency-Key'], etag: headers['If-Match'] }))
      }
    }
    const response = await apiClient.post<FieldObservationGrantDto | { grant: FieldObservationGrantDto }>(
      path + (pointExecution ? '/point-execution-grants' : '/observation-grants'),
      payload,
      { headers },
    ).catch(error => {
      if (pointExecution && !saved && isAxiosError(error) && [400, 403, 404, 409, 412, 422, 428].includes(error.response?.status ?? 0)) {
        sessionStorage.removeItem(journal)
      }
      throw error
    })
    if (pointExecution && [200, 201].includes(response.status)) sessionStorage.removeItem(journal)
    assertSameActor(scope)
    if (response.status !== 200 && response.status !== 201) {
      throw new Error(`Phản hồi cấp quyền không đúng hợp đồng (HTTP ${response.status}).`)
    }
    return normalizeGrantRow('grant' in response.data ? response.data.grant : response.data, response.headers?.etag as string | undefined)
  },

  async revoke(
    projectId: string,
    taskId: string,
    grantId: string,
    reason: string,
    grantEtag: string,
    idempotencyKey?: string,
  ): Promise<FieldObservationGrantDto> {
    const scope = assertPmActor()
    const trimmedReason = reason.trim()
    if (!trimmedReason || trimmedReason.length > 1000) {
      throw new Error('Lý do thu hồi quyền là bắt buộc và tối đa 1.000 ký tự.')
    }
    const strongEtag = normalizeStrongEtag(grantEtag)
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'If-Match': strongEtag,
      'Idempotency-Key': idempotencyKey || crypto.randomUUID(),
    }
    if (!useAuthStore.getState().token) {
      headers['X-CSRF-TOKEN'] = await useAuthStore.getState().ensureCsrfToken()
    }
    assertSameActor(scope)
    const response = await apiClient.post<FieldObservationGrantDto>(
      `/projects/${projectId}/field-inspection-tasks/${taskId}/observation-grants/${grantId}/revoke`,
      { reason: trimmedReason },
      { headers },
    )
    assertSameActor(scope)
    if (response.status !== 200 && response.status !== 201) {
      throw new Error(`Phản hồi thu hồi quyền không đúng hợp đồng (HTTP ${response.status}).`)
    }
    return normalizeGrantRow(response.data, (response.headers?.etag as string | undefined) || strongEtag)
  },
}
