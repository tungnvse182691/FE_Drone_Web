import { apiClient } from '../client'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'

/**
 * PM-13 Điều phối ngoại tuyến (web) — chỉ các thao tác BE cho Web PM/Giám sát:
 * đọc danh sách thiết bị/gói/cấp quyền (GET …/offline/devices|packages|grants, limit+cursor), đọc chi tiết theo ID,
 * thu hồi thiết bị (PM, chỉ đăng ký của chính actor) và thu hồi cấp quyền (Giám sát) bằng POST …/revoke {reason} với Idempotency-Key.
 * BE KHÔNG dùng ETag/If-Match cho revoke H5 (GET device/grant không trả ETag): không gửi If-Match.
 * Web chuyển tiếp gói đã ký cho thao tác chuẩn bị của Giám sát. Khóa riêng và thao tác ký do thiết bị nguồn quản lý.
 */
export type OfflineKind = 'devices' | 'packages' | 'grants'
export interface OfflineRow { id: string; [k: string]: unknown }
export interface OfflineDetail { data: Record<string, unknown>; etag: string }

/** Thông báo lỗi theo mã BE (offline controller trả ProblemDetails + code + correlationId). */
const CODE_TEXT: Record<string, string> = {
  access_forbidden: 'Máy chủ từ chối quyền: tài khoản/vai trò hiện tại không được thao tác tài nguyên này.',
  not_found: 'Không tìm thấy tài nguyên trong dự án này.',
  offline_key_revoked: 'Đăng ký thiết bị này đã được thu hồi trước đó.',
  handover_grant_revoked: 'Cấp quyền này đã được thu hồi trước đó.',
  idempotency_key_reused: 'Khóa yêu cầu đã dùng cho nội dung khác; không gửi lại bằng khóa mới khi chưa đối soát.',
  idempotency_key_required: 'Không thể gửi yêu cầu. Vui lòng thử lại.',
  origin_content_conflict: 'Nội dung yêu cầu không khớp dữ liệu đã ghi nhận trên máy chủ.',
  project_not_active: 'Dự án không còn hoạt động.',
  validation_error: 'Dữ liệu gửi không hợp lệ theo máy chủ.',
  offline_signature_invalid: 'Chữ ký của gói ngoại tuyến không hợp lệ.',
  offline_admission_proof_unavailable: 'Chưa thể xác minh kết quả đồng bộ của lệnh này.',
  stale_snapshot: 'Phiên bản dữ liệu đã thay đổi sau khi tải xuống thiết bị.',
  dependency_not_committed: 'Đang chờ hoàn tất thao tác liên quan.',
  concurrency_conflict: 'Dữ liệu đã thay đổi. Vui lòng đọc lại.',
}
class OfflineInputError extends Error {}
export function offlineError(e: unknown): string {
  if (e instanceof OfflineInputError) return e.message
  console.warn('Offline coordination request failed', e)
  const err = e as { response?: { status?: number; data?: { code?: string } } }
  const r = err?.response
  if (!r) return 'Chưa thể xác nhận kết quả. Vui lòng thử lại.'
  return CODE_TEXT[r.data?.code || ''] || 'Không thể hoàn tất yêu cầu. Vui lòng thử lại.'
}

export function offlineResultReason(code?: string): string {
  if (code === 'origin_content_conflict') return 'Nội dung lệnh không khớp với dữ liệu đã ghi nhận trên máy chủ.'
  if (code === 'not_processed') return 'Máy chủ chưa xử lý lệnh này.'
  if (code === 'evidence_upload_required') return 'Đang chờ tải lên minh chứng.'
  if (code === 'evidence_verification_pending') return 'Đang chờ xác minh minh chứng.'
  return code ? CODE_TEXT[code] ?? '' : ''
}
/** Không có phản hồi HTTP (timeout/mất mạng) hoặc 5xx: kết quả ghi CHƯA RÕ — giữ nguyên identity, không tự gửi mới. */
export const isUnknownOutcome = (e: unknown) => { const s = (e as { response?: { status?: number } })?.response?.status; return !s || s >= 500 }

const present = (r: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(r, k)
const validTime = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v))

/** Trạng thái hiệu lực của cấp quyền bàn giao (hiển thị; quyết định admission vẫn do máy chủ). Không suy "còn hiệu lực" từ việc thiếu revokedAt. */
export type GrantEffect = 'ACTIVE' | 'EXPIRED' | 'REVOKED' | 'MISSING'
export function grantEffect(r: Record<string, unknown>, now = Date.now()): GrantEffect {
  if (validTime(r.revokedAt)) return 'REVOKED'
  if (!present(r, 'revokedAt') || r.revokedAt !== null || !validTime(r.expiresAt)) return 'MISSING'
  return Date.parse(r.expiresAt as string) > now ? 'ACTIVE' : 'EXPIRED'
}
export const GRANT_EFFECT_LABEL: Record<GrantEffect, string> = { ACTIVE: 'Còn hạn', EXPIRED: 'Hết hạn', REVOKED: 'Đã thu hồi', MISSING: 'Thiếu thông tin' }
/** Đăng ký thiết bị không có hạn; chỉ phân biệt đã thu hồi / chưa thu hồi / thiếu thông tin. */
export type DeviceState = 'REVOKED' | 'NOT_REVOKED' | 'MISSING'
export function deviceState(r: Record<string, unknown>): DeviceState {
  if (validTime(r.revokedAt)) return 'REVOKED'
  return present(r, 'revokedAt') && r.revokedAt === null ? 'NOT_REVOKED' : 'MISSING'
}

/** Journal ý định ghi (key + body) theo actor/dự án/tài nguyên: sống qua F5/mất phản hồi, không dùng lẫn actor. In-memory dự phòng khi sessionStorage lỗi. */
const mem = new Map<string, string>()
export const intentJournal = {
  get<T>(k: string): T | null { let raw: string | null | undefined; try { raw = sessionStorage.getItem(k) } catch { raw = undefined } if (raw == null) raw = mem.get(k) ?? null; try { return raw ? JSON.parse(raw) as T : null } catch { return null } },
  set(k: string, v: unknown) { const s = JSON.stringify(v); mem.set(k, s); try { sessionStorage.setItem(k, s) } catch { /* giữ trong bộ nhớ */ } },
  clear(k: string) { mem.delete(k); try { sessionStorage.removeItem(k) } catch { /* bỏ qua */ } },
}

export const offlineCoordinationService = {
  async list(projectId: string, kind: OfflineKind, signal?: AbortSignal): Promise<OfflineRow[]> {
    const rows: OfflineRow[] = []
    const seen = new Set<string>()
    let cursor: string | undefined
    do {
      const { data } = await apiClient.get<{ items?: OfflineRow[]; nextCursor?: string | null }>(`/projects/${projectId}/offline/${kind}`, { params: { limit: 100, cursor }, signal })
      if (!Array.isArray(data?.items)) throw new Error('Danh sách ngoại tuyến trả sai contract.')
      for (const r of data.items) { if (!r.id) throw new Error('Mục ngoại tuyến thiếu ID.'); rows.push(r) }
      cursor = data.nextCursor || undefined
      if (cursor && seen.has(cursor)) throw new Error('Cursor ngoại tuyến bị lặp.')
      if (cursor) seen.add(cursor)
    } while (cursor)
    return rows
  },
  /** GET chi tiết (devices|grants|packages|snapshots|artifacts|batches|origins). Đối chiếu ID/dự án trả về. */
  async detail(projectId: string, kind: OfflineKind | 'snapshots' | 'artifacts' | 'batches' | 'origins', id: string, signal?: AbortSignal): Promise<OfflineDetail> {
    const r = await apiClient.get<Record<string, unknown>>(`/projects/${projectId}/offline/${kind}/${id}`, { signal })
    const data = r.data || {}
    if (typeof data.id === 'string' && data.id !== id) throw new Error('Máy chủ trả chi tiết không khớp mã đã chọn.')
    if (typeof data.projectId === 'string' && data.projectId !== projectId) throw new Error('Máy chủ trả chi tiết thuộc dự án khác.')
    return { data, etag: (r.headers.etag as string | undefined) || '' }
  },
  /**
   * Thu hồi thiết bị (PM, chính chủ) / cấp quyền (Giám sát): POST …/revoke {reason} + Idempotency-Key, KHÔNG If-Match.
   * Giữ nguyên key khi gửi lại cùng ý định; 201 = ghi mới, 200 = phát lại kết quả đã lưu.
   */
  async revoke(projectId: string, kind: 'devices' | 'grants', id: string, reason: string, idempotencyKey: string = crypto.randomUUID()): Promise<{ status: number; data: Record<string, unknown> }> {
    if (!reason.trim()) throw new Error('Cần nhập lý do thu hồi.')
    const r = await apiClient.post<Record<string, unknown>>(`/projects/${projectId}/offline/${kind}/${id}/revoke`, { reason: reason.trim() }, { headers: { 'Idempotency-Key': idempotencyKey } })
    return { status: r.status, data: r.data || {} }
  },
}

export interface OfflineSyncItem {
  originId: string
  kind: string
  state: string
  code?: string
  durableAcknowledgment: boolean
  serverReceivedAt: string
  admission?: { originId: string; batchId: string; projectId: string; currentImporterId: string }
}

export async function readOfflineArtifact(projectId: string, id: string, signal?: AbortSignal) {
  const { user, authEpoch } = useAuthStore.getState()
  if (user?.role !== RoleCode.PROJECT_MANAGER && user?.role !== RoleCode.SUPERVISOR) {
    throw new OfflineInputError('Bạn không có quyền tra cứu tệp ngoại tuyến.')
  }
  const { data } = await offlineCoordinationService.detail(projectId, 'artifacts', encodeURIComponent(id), signal)
  if (useAuthStore.getState().authEpoch !== authEpoch) throw new OfflineInputError('Phiên làm việc đã thay đổi.')
  const { parentPackageId, taskId, captureOriginId, chunkIndex } = data
  if (data.id !== id || data.projectId !== projectId || typeof parentPackageId !== 'string' ||
      typeof taskId !== 'string' || typeof captureOriginId !== 'string' ||
      typeof chunkIndex !== 'number' || !Number.isInteger(chunkIndex) || chunkIndex < 0) {
    throw new OfflineInputError('Thông tin tệp ngoại tuyến không khớp yêu cầu tra cứu.')
  }
  return { id, parentPackageId, taskId, captureOriginId, chunkIndex }
}

const artifactWrites = new Set<string>()
const guid = (value: unknown): value is string => typeof value === 'string' &&
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) && /[1-9a-f]/i.test(value)

export async function registerOfflineArtifact(projectId: string, raw: string) {
  const { user, authEpoch } = useAuthStore.getState()
  if (user?.role !== RoleCode.PROJECT_MANAGER && user?.role !== RoleCode.SUPERVISOR) {
    throw new OfflineInputError('Bạn không có quyền đăng ký tệp ngoại tuyến.')
  }
  let input
  try { input = JSON.parse(raw) } catch { throw new OfflineInputError('Không đọc được tệp ngoại tuyến.') }
  const { manifest, manifestSignature, chunkIndex, envelope } = input ?? {}
  const header = envelope?.header
  if (manifest?.projectId !== projectId || header?.projectId !== projectId) {
    throw new OfflineInputError('Tệp ngoại tuyến không thuộc dự án đang chọn.')
  }
  const chunk = Array.isArray(manifest.chunks) && manifest.chunks[chunkIndex]
  const id = chunk?.artifactId
  if (!guid(id) || header.packageId !== id || !guid(manifest.parentPackageId) || !guid(manifest.taskId) ||
      !guid(manifest.captureOriginId) || !Number.isInteger(chunkIndex) || chunkIndex < 0 || chunk.index !== chunkIndex ||
      typeof chunk.envelopeFingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(chunk.envelopeFingerprint) ||
      typeof manifestSignature !== 'string' || !manifestSignature || typeof envelope.signature !== 'string' ||
      !envelope.signature || typeof envelope.ciphertext !== 'string' || !envelope.ciphertext) {
    throw new OfflineInputError('Tệp phải có danh mục đã ký và phần dữ liệu mã hóa tương ứng.')
  }
  const matches = (data: Record<string, unknown> | undefined) => data?.id === id &&
    data.parentPackageId === manifest.parentPackageId && data.taskId === manifest.taskId &&
    data.captureOriginId === manifest.captureOriginId && data.chunkIndex === chunkIndex &&
    data.envelopeFingerprint === chunk.envelopeFingerprint
  const assertSession = () => {
    const current = useAuthStore.getState()
    if (current.authEpoch !== authEpoch || current.user?.id !== user.id) throw new OfflineInputError('Phiên làm việc đã thay đổi.')
  }
  const journalKey = `rg.offline.artifact.${user.id}.${projectId}.${id}`
  if (artifactWrites.has(journalKey)) throw new OfflineInputError('Tệp ngoại tuyến đang được xử lý.')
  artifactWrites.add(journalKey)
  try {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
    const fingerprint = Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('')
    assertSession()
    const saved = intentJournal.get<{ key: string; fingerprint: string; hasReceipt: boolean }>(journalKey)
    if (saved && saved.fingerprint !== fingerprint) throw new OfflineInputError('Vui lòng chọn lại đúng tệp ban đầu.')
    const command = saved ?? { key: crypto.randomUUID(), fingerprint, hasReceipt: false }
    if (!command.hasReceipt) {
      intentJournal.set(journalKey, command)
      try {
        const { data } = await apiClient.post<OfflineRow>(`/projects/${projectId}/offline/artifacts`, raw, {
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': command.key },
          transformRequest: [body => { assertSession(); return body }],
        })
        assertSession()
        if (!matches(data)) throw new OfflineInputError('Biên nhận đăng ký không khớp tệp đã gửi.')
      } catch (err) {
        if (!saved && !isUnknownOutcome(err)) intentJournal.clear(journalKey)
        throw err
      }
      intentJournal.set(journalKey, { ...command, hasReceipt: true })
    }
    const { data } = await offlineCoordinationService.detail(projectId, 'artifacts', id)
    assertSession()
    if (data.projectId !== projectId || !matches(data)) throw new OfflineInputError('Chưa xác nhận được tệp đã đăng ký.')
    intentJournal.clear(journalKey)
    return id
  } finally {
    artifactWrites.delete(journalKey)
  }
}

const startWrites = new Set<string>()

export function canReconcileOfflineStart(items: OfflineSyncItem[]) {
  return items.length === 1 && items[0].kind === 'FIELD_START' && !items[0].durableAcknowledgment
}

export async function reconcileOfflineStart(projectId: string, batchId: string, items: OfflineSyncItem[]): Promise<OfflineSyncItem[]> {
  const { user, authEpoch } = useAuthStore.getState()
  const item = items[0]
  if (user?.role !== RoleCode.PROJECT_MANAGER || !canReconcileOfflineStart(items) ||
      item.admission?.projectId !== projectId || item.admission.currentImporterId !== user.id ||
      item.admission.batchId !== batchId || item.admission.originId !== item.originId) {
    throw new OfflineInputError('Lô này không đủ điều kiện đối soát lệnh bắt đầu thi công.')
  }
  const journalKey = `rg.offline.start.${user.id}.${projectId}.${batchId}.${item.originId}`
  if (startWrites.has(journalKey)) throw new OfflineInputError('Yêu cầu đang được xử lý.')
  const savedKey = intentJournal.get<string>(journalKey)
  const key = savedKey ?? crypto.randomUUID()
  const assertSession = () => {
    const current = useAuthStore.getState()
    if (current.authEpoch !== authEpoch || current.user?.id !== user.id) throw new OfflineInputError('Phiên làm việc đã thay đổi.')
  }
  startWrites.add(journalKey)
  intentJournal.set(journalKey, key)
  try {
    const body = { batchId, originId: item.originId }
    const { data } = await apiClient.post<{ batchId: string; items: OfflineSyncItem[] }>(
      `/projects/${projectId}/offline/starts/reconcile`, body, {
        headers: { 'Idempotency-Key': key },
        transformRequest: [(payload: unknown) => { assertSession(); return JSON.stringify(payload) }],
      })
    assertSession()
    const result = data?.items?.[0]
    if (data?.batchId !== batchId || !Array.isArray(data.items) || data.items.length !== 1 ||
        result?.originId !== item.originId || result.kind !== 'FIELD_START' || typeof result.state !== 'string' ||
        typeof result.durableAcknowledgment !== 'boolean' || !Number.isFinite(Date.parse(result.serverReceivedAt)) ||
        (result.admission && (result.admission.batchId !== batchId || result.admission.originId !== item.originId ||
          result.admission.projectId !== projectId || result.admission.currentImporterId !== user.id))) {
      throw new OfflineInputError('Kết quả đối soát không khớp lệnh đã gửi.')
    }
    intentJournal.clear(journalKey)
    return [result]
  } catch (error) {
    if (!savedKey && !isUnknownOutcome(error)) intentJournal.clear(journalKey)
    throw error
  } finally {
    startWrites.delete(journalKey)
  }
}

export async function readOwnOfflineResults(projectId: string, resource: 'batches' | 'origins', id: string, signal?: AbortSignal): Promise<OfflineSyncItem[]> {
  const { user, authEpoch } = useAuthStore.getState()
  if (user?.role !== RoleCode.PROJECT_MANAGER) throw new OfflineInputError('Chỉ Chỉ huy trưởng được đối chiếu lệnh của tài khoản mình tại đây.')
  const { data } = await offlineCoordinationService.detail(projectId, resource, encodeURIComponent(id), signal)
  const current = useAuthStore.getState()
  if (current.authEpoch !== authEpoch || current.user?.id !== user.id) throw new OfflineInputError('Phiên làm việc đã thay đổi.')
  const items = resource === 'origins' ? [data] : data.batchId === id ? data.items : undefined
  if (!Array.isArray(items) || items.some(item =>
    typeof item?.originId !== 'string' || typeof item.state !== 'string' ||
    typeof item.durableAcknowledgment !== 'boolean' || !Number.isFinite(Date.parse(item.serverReceivedAt)) ||
    item.admission?.projectId !== projectId || item.admission.currentImporterId !== user.id ||
    item.admission.originId !== item.originId ||
    (resource === 'batches' ? item.admission.batchId !== id : item.originId !== id)
  )) throw new OfflineInputError('Kết quả đồng bộ không khớp mã tra cứu hoặc tài khoản hiện tại.')
  return items
}

interface OfflinePackageIdentity {
  id: string
  sourceBatchId: string
  sourceDeviceRegistrationId: string
  payloadHash: string
}
interface PreparePackageCommand {
  key: string
  fingerprint: string
  package: OfflinePackageIdentity
  hasReceipt?: boolean
  uncertain?: boolean
}

export function readOfflinePackageInput(projectId: string, raw: string): OfflinePackageIdentity {
  let input
  try { input = JSON.parse(raw) } catch { throw new OfflineInputError('Tệp gói ngoại tuyến không đọc được.') }
  const header = input?.package?.header
  const manifest = input?.manifest
  if (header?.projectId !== projectId) throw new OfflineInputError('Gói ngoại tuyến không thuộc dự án đang chọn.')
  if (!guid(header.packageId) || !guid(manifest?.sourceBatchId) || !guid(manifest?.sourceDeviceRegistrationId) ||
      typeof header.payloadSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(header.payloadSha256) ||
      typeof input.package.ciphertext !== 'string' || !input.package.ciphertext ||
      typeof input.package.signature !== 'string' || !input.package.signature ||
      typeof manifest.signature !== 'string' || !manifest.signature ||
      !Array.isArray(input.package.recipients) || !input.package.recipients.length ||
      !Array.isArray(manifest.items) || !manifest.items.length || input.sourceFileId != null) {
    throw new OfflineInputError('Tệp phải có gói mã hóa và danh mục đã ký từ thiết bị nguồn.')
  }
  return { id: header.packageId, sourceBatchId: manifest.sourceBatchId,
    sourceDeviceRegistrationId: manifest.sourceDeviceRegistrationId, payloadHash: header.payloadSha256 }
}

const prepareKey = (actorId: string, projectId: string) => `rg.offline.prepare.${actorId}.${projectId}`
const prepareWrites = new Set<string>()
const readPrepareCommand = (key: string): PreparePackageCommand | null => {
  const saved = sessionStorage.getItem(key)
  return saved ? JSON.parse(saved) : null
}

export function pendingOfflinePackage(projectId: string) {
  const actor = useAuthStore.getState().user
  if (actor?.role !== RoleCode.SUPERVISOR) return null
  const command = readPrepareCommand(prepareKey(actor.id, projectId))
  return command ? { hasReceipt: !!command.hasReceipt } : null
}

export async function prepareOfflinePackage(projectId: string, raw?: string) {
  const { user, authEpoch } = useAuthStore.getState()
  if (user?.role !== RoleCode.SUPERVISOR) throw new Error('Chỉ Giám sát được chuẩn bị gói ngoại tuyến.')
  const journalKey = prepareKey(user.id, projectId)
  const assertSession = () => {
    const current = useAuthStore.getState()
    if (current.authEpoch !== authEpoch || current.user?.id !== user.id) throw new Error('Phiên làm việc đã thay đổi.')
  }
  if (prepareWrites.has(journalKey)) throw new Error('Đang xử lý gói ngoại tuyến.')
  prepareWrites.add(journalKey)
  try {
    let command = readPrepareCommand(journalKey)
    if (!command?.hasReceipt) {
      if (raw === undefined) throw new Error('Vui lòng chọn tệp gói ngoại tuyến.')
      const packageIdentity = readOfflinePackageInput(projectId, raw)
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
      const fingerprint = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('')
      assertSession()
      if (command && command.fingerprint !== fingerprint) throw new OfflineInputError('Vui lòng chọn lại đúng tệp ban đầu.')
      command ??= { key: crypto.randomUUID(), fingerprint, package: packageIdentity }
      const hadUncertainResult = command.uncertain
      command.uncertain = true
      sessionStorage.setItem(journalKey, JSON.stringify(command))
      const confirmed = (data: Record<string, unknown> | undefined) => !!data &&
        data.id === packageIdentity.id && data.projectId === projectId &&
        data.sourceBatchId === packageIdentity.sourceBatchId &&
        data.sourceDeviceRegistrationId === packageIdentity.sourceDeviceRegistrationId &&
        data.payloadHash === packageIdentity.payloadHash
      try {
        const response = await apiClient.post<OfflineRow>(`/projects/${projectId}/offline/packages/prepare`, raw, {
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': command.key },
          transformRequest: [body => { assertSession(); return body }],
        })
        assertSession()
        if (!confirmed(response.data)) throw new Error('Chưa xác minh được biên nhận chuẩn bị gói.')
      } catch (error) {
        assertSession()
        const status = (error as { response?: { status?: number } }).response?.status
        if (!hadUncertainResult && [400, 403, 404, 409, 422].includes(status ?? 0)) sessionStorage.removeItem(journalKey)
        throw error
      }
      command.hasReceipt = true
      sessionStorage.setItem(journalKey, JSON.stringify(command))
    }
    const expected = command.package
    const { data } = await offlineCoordinationService.detail(projectId, 'packages', expected.id)
    assertSession()
    if (data.id !== expected.id || data.projectId !== projectId || data.sourceBatchId !== expected.sourceBatchId ||
        data.sourceDeviceRegistrationId !== expected.sourceDeviceRegistrationId || data.payloadHash !== expected.payloadHash) {
      throw new Error('Chưa xác nhận được gói ngoại tuyến đã chuẩn bị.')
    }
    sessionStorage.removeItem(journalKey)
  } finally {
    prepareWrites.delete(journalKey)
  }
}

/** Mục manifest đã ký của gói (nguồn: GET …/offline/packages/{id}.signedManifestJson) — dùng nguyên văn làm phạm vi cấp quyền, không tự dựng. */
export interface GrantItemScope { originId: string; kind: string; corePayloadHash: string; envelopeHash: string; taskId: string; assignmentId: string; snapshotId: string; repairResourceId: string | null }
export interface GrantPackageView { items: GrantItemScope[]; recipients: Array<{ actorId: string; deviceId: string; fingerprint: string }>; sourceDeviceRegistrationId: string }
const pick = (o: any, k: string) => (o && typeof o === 'object' ? (o[k] ?? o[k[0].toUpperCase() + k.slice(1)]) : undefined)

export const offlineGrantService = {
  /** GET …/offline/packages/{id}: đọc manifest đã ký + danh sách người nhận được mã hóa. Lỗi/thiếu cấu trúc → ném lỗi (không coi là rỗng). */
  async packageView(projectId: string, packageId: string, signal?: AbortSignal): Promise<GrantPackageView> {
    const { data } = await apiClient.get<Record<string, unknown>>(`/projects/${projectId}/offline/packages/${packageId}`, { signal })
    if (pick(data, 'id') !== packageId) throw new Error('BE trả gói ngoại tuyến không khớp mã đã chọn.')
    let manifest: any, cipher: any
    try { manifest = JSON.parse(String(pick(data, 'signedManifestJson'))); cipher = JSON.parse(String(pick(data, 'cipherPackageJson'))) } catch { throw new Error('Không đọc được manifest/gói mã hóa của gói ngoại tuyến (sai cấu trúc).') }
    const rawItems = pick(manifest, 'items')
    if (!Array.isArray(rawItems) || !rawItems.length) throw new Error('Gói ngoại tuyến không có mục nào trong manifest đã ký.')
    const items: GrantItemScope[] = rawItems.map((x: any) => {
      const it = { originId: pick(x, 'originId'), kind: pick(x, 'kind'), corePayloadHash: pick(x, 'corePayloadHash'), envelopeHash: pick(x, 'envelopeHash'), taskId: pick(x, 'taskId'), assignmentId: pick(x, 'assignmentId'), snapshotId: pick(x, 'snapshotId'), repairResourceId: pick(x, 'repairResourceId') ?? null }
      if (![it.originId, it.kind, it.corePayloadHash, it.envelopeHash, it.taskId, it.assignmentId, it.snapshotId].every((v) => typeof v === 'string' && v)) throw new Error('Manifest của gói thiếu trường bắt buộc cho phạm vi cấp quyền.')
      return it as GrantItemScope
    })
    const recipients = (pick(cipher, 'recipients') as any[] | undefined)?.map((r) => ({ actorId: String(pick(r, 'actorId')), deviceId: String(pick(r, 'deviceId')), fingerprint: String(pick(r, 'recipientKeyFingerprint') ?? '') })) ?? []
    return { items, recipients, sourceDeviceRegistrationId: String(pick(data, 'sourceDeviceRegistrationId')) }
  },
  /** POST …/offline/grants (Giám sát): phạm vi lấy nguyên từ manifest đã ký; người nhận là thiết bị còn hiệu lực có trong danh sách người nhận của gói. */
  async issue(projectId: string, input: { packageId: string; recipientDeviceRegistrationId: string; items: GrantItemScope[]; reason: string }, idempotencyKey: string) {
    if (!input.reason.trim()) throw new Error('Cần nhập lý do cấp quyền.')
    if (!input.items.length) throw new Error('Gói chưa có phạm vi để cấp quyền.')
    const r = await apiClient.post<Record<string, unknown>>(`/projects/${projectId}/offline/grants`, { packageId: input.packageId, recipientDeviceRegistrationId: input.recipientDeviceRegistrationId, items: input.items, reason: input.reason.trim() }, { headers: { 'Idempotency-Key': idempotencyKey } })
    const id = pick(r.data, 'id') as string | undefined
    if (!id) throw new Error('BE không trả mã cấp quyền; cần đối chiếu danh sách cấp quyền, không gửi lại.')
    return { id, status: r.status, body: r.data }
  },
}

/** Fingerprint khóa mã hóa của thiết bị = SHA-256(hex thường) của byte khóa công khai base64 (cùng cách BE đối chiếu wrap người nhận). */
export async function recipientKeyFingerprint(encryptionPublicKeyBase64: string): Promise<string> {
  if (!crypto?.subtle) throw new Error('Trình duyệt không hỗ trợ SHA-256 (cần ngữ cảnh an toàn).')
  const bin = atob(encryptionPublicKeyBase64), bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Đối chiếu chi tiết grant đọc lại với ý định đã gửi: đúng grant/dự án/gói/thiết bị nhận/phạm vi. Trả chuỗi lỗi, rỗng nếu khớp. */
export function grantReadbackMismatch(detail: Record<string, unknown>, expect: { id: string; projectId: string; packageId: string; recipientDeviceRegistrationId: string; originIds: string[] }): string {
  const bad: string[] = []
  if (detail.id !== expect.id) bad.push('mã cấp quyền')
  if (detail.projectId !== expect.projectId) bad.push('dự án')
  if (detail.packageId !== expect.packageId) bad.push('gói')
  if (detail.recipientDeviceRegistrationId !== expect.recipientDeviceRegistrationId) bad.push('thiết bị nhận')
  try {
    const scope = JSON.parse(String(detail.scopeJson)) as { items?: Array<{ originId?: string; OriginId?: string }> }
    const got = (scope.items || []).map((i) => String(i.originId ?? i.OriginId)).sort().join('|'), want = [...expect.originIds].sort().join('|')
    if (got !== want) bad.push('phạm vi')
  } catch { bad.push('phạm vi (không đọc được)') }
  return bad.length ? `Đọc lại không khớp lệnh đã gửi: ${bad.join(', ')}.` : ''
}
