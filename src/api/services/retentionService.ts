import { apiClient } from '../client'
import type { LegalHoldProject, ProjectLegalHold } from '../../types/domain'
import { verifiedVersionEtag } from '../versionEtag'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { mapConcurrent } from '../../utils/mapConcurrent'

type HoldView = Omit<ProjectLegalHold, 'etag'>
type HoldInput = { enabled: boolean; reason?: string; authority?: string; reference?: string; hold?: ProjectLegalHold }
type HoldCommand = {
  key: string
  body: { reason: string; scopeType?: 'PROJECT'; scopeId?: string }
  target?: { id: string; etag: string }
  receiptId?: string
  uncertain?: boolean
}

const holdWrites = new Set<string>()
export type RetentionBasisSnapshot = { projectId: string; fileId: string; inventoryVersion: string; basisEtag: string }
const locatorKey = (projectId: string) => `rg.retention.hold-ids.${projectId}`
const commandKey = (actorId: string, projectId: string) => `rg.retention.command.${actorId}.${projectId}`

// Browser storage records only known IDs for GET. It cannot establish project-wide hold status.
function knownHoldIds(projectId: string): string[] {
  const ids = new Set<string>()
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(locatorKey(projectId)) || '[]')
    if (Array.isArray(stored)) for (const id of stored) if (typeof id === 'string' && id) ids.add(id)
  } catch { /* no stored locator */ }
  try {
    const formerId = JSON.parse(sessionStorage.getItem('rg_retention_holds') || '{}')?.[projectId]?.holdId
    if (typeof formerId === 'string' && formerId) ids.add(formerId)
  } catch { /* no legacy locator */ }
  return [...ids]
}

function matchesHold(data: HoldView | undefined, projectId: string, id: string) {
  return !!data && !!id && data.id === id && data.scopeType === 'PROJECT' && data.scopeId === projectId &&
    (data.state === 'ACTIVE' || data.state === 'RELEASED') && Number.isFinite(Date.parse(data.createdAt)) &&
    typeof data.reason === 'string'
}

async function readHold(projectId: string, id: string, signal?: AbortSignal): Promise<ProjectLegalHold> {
  const response = await apiClient.get<HoldView>(`/retention/holds/${encodeURIComponent(id)}`, {
    signal, headers: { 'Cache-Control': 'no-cache' },
  })
  const etag = verifiedVersionEtag(response.headers?.etag, response.data?.version)
  if (!matchesHold(response.data, projectId, id) || !etag) throw new Error('Không xác minh được lệnh phong tỏa.')
  return { ...response.data, etag }
}

function holdRejection(error: unknown) {
  const response = (error as { response?: { status?: number; data?: { code?: string } } })?.response
  return response?.status === 412 && response.data?.code === 'concurrency_conflict' ||
    response?.status === 409 && response.data?.code === 'invalid_transition'
}

function readCommand(key: string): HoldCommand | null {
  const raw = sessionStorage.getItem(key)
  return raw ? JSON.parse(raw) : null
}

export const retentionService = {
  hasKnownHoldIds(projectId: string): boolean {
    return knownHoldIds(projectId).length > 0
  },

  async readProjectHolds(projectId: string, signal?: AbortSignal) {
    const holds: ProjectLegalHold[] = []
    let readError = false
    for (const id of knownHoldIds(projectId)) {
      signal?.throwIfAborted()
      try {
        holds.push(await readHold(projectId, id, signal))
      } catch (error) {
        signal?.throwIfAborted()
        console.warn('Legal hold read failed', error)
        readError = true
      }
    }
    return { holds, readError }
  },

  async getRetentionProjects(signal?: AbortSignal): Promise<LegalHoldProject[]> {
    const projects: Array<{ projectId: string; projectCode: string; name: string }> = []
    let cursor: string | null | undefined
    for (let page = 0; page < 20; page++) {
      const res = await apiClient.get<any>('/projects', { params: cursor ? { cursor } : undefined, signal })
      projects.push(...(res.data?.items || []))
      cursor = res.data?.nextCursor
      if (!cursor) break
    }
    return mapConcurrent(projects, 4, async (project): Promise<LegalHoldProject> => {
      const wp = await apiClient.get<any>(`/projects/${project.projectId}/work-package`, { signal })
      const ends: string[] = (wp.data?.warranties || []).map((w: any) => w.warrantyEndDate).filter(Boolean).sort()
      const end = ends.at(-1)
      const endMs = end ? Date.parse(end) : NaN
      const expired = Number.isFinite(endMs) && endMs < Date.now()
      return {
        project_id: project.projectId,
        project_code: project.projectCode,
        project_name: project.name,
        warranty_end_date: end ? new Date(end).toLocaleDateString('vi-VN') : '—',
        warranty_end_iso: end,
        is_warranty_expired: expired,
        years_since_warranty_end: expired ? Math.floor((Date.now() - endMs) / (365.25 * 86400000)) : 0,
      }
    })
  },

  pendingLegalHold(projectId: string) {
    const actor = useAuthStore.getState().user
    if (actor?.role !== RoleCode.SUPERVISOR) return null
    const command = readCommand(commandKey(actor.id, projectId))
    return command ? { releasing: !!command.target, hasReceipt: !!command.receiptId } : null
  },

  async setLegalHold(projectId: string, payload?: HoldInput): Promise<ProjectLegalHold> {
    const { user, authEpoch } = useAuthStore.getState()
    if (user?.role !== RoleCode.SUPERVISOR) throw new Error('Chỉ Giám sát được cập nhật phong tỏa pháp lý.')
    const actorId = user.id
    const key = commandKey(actorId, projectId)
    const current = () => {
      const auth = useAuthStore.getState()
      if (auth.authEpoch !== authEpoch || auth.user?.id !== actorId) throw new Error('Phiên làm việc đã thay đổi.')
    }
    let command = readCommand(key)
    if (payload) {
      if (command) throw new Error('Vui lòng đối chiếu yêu cầu đang chờ.')
      const reason = [payload.reason?.trim(), payload.authority?.trim() && `Cơ quan: ${payload.authority.trim()}`,
        payload.reference?.trim() && `Văn bản: ${payload.reference.trim()}`].filter(Boolean).join(' | ')
      if (!payload.reason?.trim() || reason.length > 2000) throw new Error('Vui lòng nhập lý do. Nội dung đầy đủ tối đa 2000 ký tự.')
      if (payload.enabled) {
        command = { key: crypto.randomUUID(), body: { scopeType: 'PROJECT', scopeId: projectId, reason } }
      } else {
        const hold = payload.hold
        if (!hold || !matchesHold(hold, projectId, hold.id) || hold.state !== 'ACTIVE' ||
          verifiedVersionEtag(hold.etag, hold.version) !== hold.etag) throw new Error('Vui lòng đọc lại lệnh trước khi giải tỏa.')
        command = { key: crypto.randomUUID(), body: { reason }, target: { id: hold.id, etag: hold.etag } }
      }
    }
    if (!command) throw new Error('Chưa có yêu cầu đang chờ đối chiếu.')
    if (holdWrites.has(key)) throw new Error('Yêu cầu đang được xử lý.')
    holdWrites.add(key)
    try {
      current()
      sessionStorage.setItem(key, JSON.stringify(command))
      const target = command.target
      if (!command.receiptId) {
        const path = target ? `/retention/holds/${encodeURIComponent(target.id)}/release` : '/retention/holds'
        let data: HoldView
        try {
          const response = await apiClient.post<HoldView>(path, command.body, {
            headers: { 'Idempotency-Key': command.key, ...(target ? { 'If-Match': target.etag } : {}) },
            transformRequest: [(body: unknown) => { current(); return JSON.stringify(body) }],
          })
          current()
          data = response.data
        } catch (error) {
          current()
          const status = (error as { response?: { status?: number } }).response?.status
          if (holdRejection(error) || (!command.uncertain && [400, 403, 404, 422].includes(status ?? 0))) sessionStorage.removeItem(key)
          else {
            command.uncertain = true
            sessionStorage.setItem(key, JSON.stringify(command))
          }
          throw error
        }
        if (!matchesHold(data, projectId, target?.id ?? data?.id) ||
          (target ? data.state !== 'RELEASED' : data.createdBy !== actorId || data.reason !== command.body.reason)) {
          command.uncertain = true
          sessionStorage.setItem(key, JSON.stringify(command))
          throw new Error('Chưa xác nhận được biên nhận phong tỏa.')
        }
        command.receiptId = data.id
        sessionStorage.setItem(key, JSON.stringify(command))
      }
      const fresh = await readHold(projectId, command.receiptId)
      current()
      if (target ? fresh.state !== 'RELEASED' : fresh.createdBy !== actorId || fresh.reason !== command.body.reason) {
        throw new Error('Chưa xác nhận được kết quả phong tỏa.')
      }
      localStorage.setItem(locatorKey(projectId), JSON.stringify([...new Set([...knownHoldIds(projectId), fresh.id])]))
      sessionStorage.removeItem(key)
      return fresh
    } finally {
      holdWrites.delete(key)
    }
  },

  // =========================================================================
  // CANONICAL RETENTION & LEGAL HOLD API CANDIDATE3 (CỤM L4 - SPEC 17_10)
  // =========================================================================

  /**
   * Đọc danh sách đánh giá lưu trữ hồ sơ (GET /api/v1/projects/{projectId}/retention/evaluations)
   */
  async getRetentionEvaluations(projectId: string, signal?: AbortSignal,
    params?: { sort?: 'newest' | 'oldest'; limit?: number },
  ): Promise<any[]> {
    if (!projectId || projectId === 'ALL') return []
    const res = await apiClient.get(`/projects/${projectId}/retention/evaluations`, { params, signal })
    return res.data?.items || []
  },

  /** Xem tệp lưu trữ: GET /projects/{projectId}/retention/files/{fileId} (phân loại, nghĩa vụ bảo hành, số lệnh phong tỏa đang hiệu lực). */
  async getRetentionFile(projectId: string, fileId: string, signal?: AbortSignal): Promise<any> {
    const res = await apiClient.get(`/projects/${projectId}/retention/files/${fileId}`, { signal })
    const f = res.data
    const version = f?.basisVersion ?? (f?.basisHeadId == null ? 'none' : null)
    const etag = verifiedVersionEtag(res.headers?.etag, version)
    const basisSnapshot: RetentionBasisSnapshot | null =
      f?.fileId === fileId && typeof f.inventoryVersion === 'string' && f.inventoryVersion &&
      etag && /^"(?:none|[A-Za-z0-9+/]{11}=)"$/.test(etag)
        ? { projectId, fileId, inventoryVersion: f.inventoryVersion, basisEtag: etag }
        : null
    return { ...f, basisSnapshot }
  },

  /** Use the basis and inventory versions from the file view the Supervisor reviewed. */
  async confirmRetentionBasis(projectId: string, fileId: string, warrantyIds: string[], reason: string, snapshot: RetentionBasisSnapshot | null): Promise<any> {
    if (!reason.trim()) throw new Error('Cần nhập lý do xác nhận căn cứ lưu trữ.')
    if (snapshot?.projectId !== projectId || snapshot.fileId !== fileId) throw new Error('Chưa xác minh được phiên bản kiểm kê/căn cứ của tệp. Vui lòng đọc lại hồ sơ.')
    const res = await apiClient.put(`/projects/${projectId}/retention/files/${fileId}/basis`,
      { warrantyIds, expectedReferenceInventoryVersion: snapshot.inventoryVersion, reason: reason.trim() },
      { headers: { 'Idempotency-Key': crypto.randomUUID(), 'If-Match': snapshot.basisEtag } })
    return res.data
  },

  /**
   * Tạo đánh giá lưu trữ hồ sơ công trình (POST /api/v1/projects/{projectId}/retention/evaluations)
   */
  async createRetentionEvaluation(projectId: string, request: any): Promise<any> {
    const key = crypto.randomUUID()
    const res = await apiClient.post(`/projects/${projectId}/retention/evaluations`, request, {
      headers: { 'Idempotency-Key': key }
    })
    return res.data
  },

  /**
   * Lấy chi tiết đánh giá lưu trữ hồ sơ (GET /api/v1/projects/{projectId}/retention/evaluations/{id})
   */
  async getRetentionEvaluationDetail(projectId: string, id: string, signal?: AbortSignal): Promise<any> {
    const res = await apiClient.get(`/projects/${projectId}/retention/evaluations/${id}`, { signal })
    return res.data
  },
}
