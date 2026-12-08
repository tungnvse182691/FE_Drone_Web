import { isAxiosError } from 'axios'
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
  crewId?: string | null
  policyRevisionId: string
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
  UPCOMING: 'Chưa tới hiệu lực',
  EXPIRED: 'Đã hết hạn',
  REVOKED: 'Đã thu hồi',
}

export function fieldGrantErrorText(error: unknown): string {
  if (!isAxiosError(error)) {
    return error instanceof Error ? error.message : 'Không thể xử lý quyền Fast Track theo chuyến.'
  }
  const status = error.response?.status
  const data = error.response?.data as { code?: string; detail?: string; correlationId?: string } | undefined
  const code = data?.code || ''
  const corr = data?.correlationId || (error.response?.headers?.['x-correlation-id'] as string | undefined)
  const suffix = [code && `[${code}]`, corr && `Mã đối chiếu: ${corr}`].filter(Boolean).join(' · ')
  const fmt = (m: string) => (suffix ? `${m} (${suffix})` : m)
  if (status === 400) return fmt(data?.detail || 'Thông tin cấp/thu hồi quyền chưa hợp lệ.')
  if (status === 401) return fmt('Phiên đăng nhập đã hết hạn.')
  if (status === 403) {
    if (code === 'csrf_failed') return fmt('Token bảo mật CSRF không hợp lệ cho phiên hiện tại.')
    return fmt('Bạn không có quyền cấp hoặc thu hồi quyền Fast Track trên nhiệm vụ này.')
  }
  if (status === 404) return fmt('Không tìm thấy nhiệm vụ, phân công hoặc quyền Fast Track.')
  if (status === 409) {
    if (code === 'concurrency_conflict') return fmt('Quyền Fast Track đã thay đổi trên máy chủ; hãy tải lại trước khi thao tác.')
    return fmt(data?.detail || 'Yêu cầu xung đột với trạng thái hiện tại của quyền hoặc nhiệm vụ.')
  }
  if (status === 428) return fmt('Thiếu điều kiện phiên bản If-Match của quyền; hãy tải lại.')
  return fmt(data?.detail || error.message || 'Không thể hoàn tất yêu cầu.')
}

function assertPmActor() {
  const s = useAuthStore.getState()
  if (!s.isAuthenticated || !s.user?.id || s.user.role !== RoleCode.PROJECT_MANAGER) {
    throw new Error('Chỉ Chỉ huy trưởng (PM) mới được cấp hoặc thu hồi quyền Fast Track theo chuyến.')
  }
  return { authEpoch: s.authEpoch, userId: s.user.id, role: s.user.role }
}

function assertSameActor(expected: { authEpoch: number; userId: string; role: RoleCode }, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const s = useAuthStore.getState()
  if (!s.isAuthenticated || s.authEpoch !== expected.authEpoch || s.user?.id !== expected.userId || s.user.role !== expected.role) {
    throw new Error('Phiên tài khoản đã thay đổi; hủy kết quả quyền Fast Track cũ.')
  }
}

export function grantDistanceError(from: number, to: number): string {
  return !Number.isFinite(from) || !Number.isFinite(to) || to <= from
    ? 'Khoảng lý trình chưa hợp lệ. Điểm đến phải lớn hơn điểm bắt đầu.'
    : ''
}

export function grantPeriodError(startsAt: string, endsAt: string): string {
  const start = Date.parse(startsAt)
  const end = Date.parse(endsAt)
  return !Number.isFinite(start) || !Number.isFinite(end) || end <= start
    ? 'Thời hạn quyền chưa hợp lệ. Thời điểm kết thúc phải sau thời điểm bắt đầu.'
    : ''
}

export function validateCreateGrantInput(input: CreateFieldObservationGrantInput): CreateFieldObservationGrantInput {
  if (!input.assignmentId.trim()) throw new Error('Cần chọn phân công (assignment) đang hiệu lực.')
  if (!input.policyRevisionId.trim()) throw new Error('Cần chọn phiên bản chính sách Fast Track đã công bố.')
  if (!input.segmentId.trim()) throw new Error('Cần chọn phân đoạn tuyến áp dụng.')
  if (!input.scope.physicalRoadId.trim() || !input.scope.routeVersionId.trim()) {
    throw new Error('Phạm vi tuyến thiếu physicalRoadId hoặc routeVersionId.')
  }
  const distanceError = grantDistanceError(input.scope.fromMeters, input.scope.toMeters)
  if (distanceError) throw new Error('Khoảng lý trình áp dụng (fromMeters → toMeters) chưa hợp lệ.')
  const repairPlan = input.repairPlan.trim()
  if (!repairPlan || repairPlan.length > 2000) {
    throw new Error('Phương án sửa chữa bắt buộc và tối đa 2.000 ký tự.')
  }
  const periodError = grantPeriodError(input.startsAt, input.endsAt)
  if (periodError) throw new Error('Thời hạn quyền (startsAt → endsAt) chưa hợp lệ.')
  return {
    ...input,
    repairPlan,
    startsAt: new Date(input.startsAt).toISOString(),
    endsAt: new Date(input.endsAt).toISOString(),
  }
}

export const fieldObservationGrantService = {
  async list(projectId: string, taskId: string, signal?: AbortSignal): Promise<FieldObservationGrantDto[]> {
    const s = useAuthStore.getState()
    if (!s.isAuthenticated || !s.user?.id) throw new Error('Phiên đăng nhập không còn hiệu lực.')
    const expected = { authEpoch: s.authEpoch, userId: s.user.id, role: s.user.role }
    const { data } = await apiClient.get<FieldObservationGrantDto[] | { items?: FieldObservationGrantDto[] }>(
      `/projects/${projectId}/field-inspection-tasks/${taskId}/observation-grants`,
      { signal },
    )
    assertSameActor(expected, signal)
    const rows = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : []
    return rows.map(row => ({
      ...row,
      etag: row.version ? normalizeStrongEtag(null, row.version) : row.etag,
    }))
  },

  async create(
    projectId: string,
    taskId: string,
    input: CreateFieldObservationGrantInput,
    idempotencyKey?: string,
  ): Promise<FieldObservationGrantDto> {
    const scope = assertPmActor()
    const payload = validateCreateGrantInput(input)
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey || crypto.randomUUID(),
    }
    if (!useAuthStore.getState().token) {
      headers['X-CSRF-TOKEN'] = await useAuthStore.getState().ensureCsrfToken()
    }
    assertSameActor(scope)
    const response = await apiClient.post<FieldObservationGrantDto>(
      `/projects/${projectId}/field-inspection-tasks/${taskId}/observation-grants`,
      payload,
      { headers },
    )
    assertSameActor(scope)
    if (response.status !== 200 && response.status !== 201) {
      throw new Error(`Phản hồi cấp quyền không đúng contract (HTTP ${response.status}).`)
    }
    const etag = normalizeStrongEtag(response.headers?.etag, response.data?.version)
    return { ...response.data, etag }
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
    if (!trimmedReason || trimmedReason.length > 2000) {
      throw new Error('Lý do thu hồi quyền bắt buộc và tối đa 2.000 ký tự.')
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
      throw new Error(`Phản hồi thu hồi quyền không đúng contract (HTTP ${response.status}).`)
    }
    const etag = response.data?.version ? normalizeStrongEtag(response.headers?.etag, response.data.version) : strongEtag
    return { ...response.data, etag }
  },
}
