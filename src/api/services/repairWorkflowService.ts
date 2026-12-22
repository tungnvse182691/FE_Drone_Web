import { requireAvailableFormalScope } from './formalRepairScope'
import { apiClient } from '../client'
import { verifiedVersionEtag } from '../versionEtag'
import { useAuthStore } from '../../store/authStore'
import { workflowCollection } from './workflowCollection'
import { projectService } from './projectService'

export interface RepairPackage { id: string; projectId: string; defectId: string; allMandatoryResolved: boolean; version: string }
export interface RepairItem { id: string; projectId: string; defectId: string; obligationId: string; mode: string; state: string; result: string; version: string; effectiveDecisionId?: string | null; repairPlan?: string | null; checklistVersion?: string | null; proposalPlanHash?: string | null; approvedPlanHash?: string | null }
export interface RepairHistory {
  item: RepairItem
  decisions: Array<{ id: string; itemId: string; obligationId: string; defectId: string; role: string; reason: string; at: string; result: string }>
  attempts: Array<{ id: string; taskId: string; performed: boolean; unperformedReason?: string; startedAt?: string; finishedAt?: string; evidence: Array<{fileId: string; verified: boolean; purpose: string}> }>
  reviewRequests: Array<{id: string; role: string; reason: string; at: string}>
}
export interface RepairDraft {
  measuredSource?: { kind: 'POINT_MEASUREMENT'; id: string; version: string; contentHash: string }
  layoutRevisionId?: string | null; slabId?: string | null
  defectId: string; physicalRoadId: string; routeVersionId: string; segmentSetId: string | null
  fromMeters: number; toMeters: number; offsetFromMeters: number; offsetToMeters: number
  reason: string; repairPlan: string; checklistVersion: string
}
export interface RepairEligibility {
  eligible: boolean; itemId: string; version: string; policyState: string
  missingReasons: string[]; originalVerifiedStart?: string | null; executionExpiresAt?: string | null
  rules: Array<{code: string; unit: string; minimum: number; maximum: number}>
}
export interface RoadCoverage {
  projectId: string; version: string
  scopes: Array<{obligationId: string; roadSectionId: string; locationVersion?: string; from: number; to: number; offsetFrom: number; offsetTo: number}>
  sources: Array<{kind: string; id: string; from?: string; to?: string; provenance?: string}>
  history: Array<{id: string; applicableFromUtc: string; applicableToUtc: string; confirmedAtUtc: string; reason?: string; provenance?: string}>
}
export interface RepairResponsibility { obligationId: string; originProjectId: string; currentProjectId: string; acceptanceActionId?: string; packageId?: string | null; currentRepairItemId?: string | null }
interface RepairLifecycle {
  projectId: string
  responsibilities?: RepairResponsibility[]
  transferableObligations?: Array<{ id: string; defectId: string }>
}
export interface DefectRepairProfileItem extends Pick<RepairItem, 'id' | 'mode' | 'state' | 'obligationId'> {
  taskCode?: string | null
  taskStatus?: string | null
  assignedCrewName?: string | null
}
export interface DefectRepairProfile {
  packageId: string
  items: DefectRepairProfileItem[]
  allMandatoryResolved?: boolean
}
interface Creation {
  uncertain?:boolean
  input: RepairDraft; createKey: string; proposeKey: string
  createBody: unknown; version: string; packageReceived?: boolean
  receipt?: RepairPackage & { unresolvedMandatoryObligationIds: string[] }
  proposalReceived?: boolean; proposalBody?: unknown
}
type Command = { path: string; key: string; version: string; body: { reason: string }; received?: boolean; receipt?:RepairItem }
const busy = new Set<string>()
function identity() {
  const s = useAuthStore.getState()
  if (!s.user || !['PROJECT_MANAGER', 'SUPERVISOR'].includes(s.user.role)) throw new Error('Chưa có quyền đọc sửa chữa.')
  return `${s.authEpoch}:${s.user.id}:${s.user.role}`
}
function active(s: string, signal?: AbortSignal) { if (signal?.aborted || identity() !== s) throw new Error('Phiên sửa chữa đã thay đổi.') }
function key(path: string) { return `rg_repair_${useAuthStore.getState().user?.id}_${path}` }
// BE LD06: sau khi dự án nhận tiếp nhận nghĩa vụ, hạng mục đọc dưới URL dự án nhận vẫn mang projectId GỐC (provenance).
// Chỉ chấp nhận khi lifecycle xác nhận trách nhiệm hiện tại của đúng nghĩa vụ đó thuộc dự án đang xem.
function validate(row: RepairItem, p: string, id?: string, origins: readonly RepairResponsibility[] = []) {
  const foreignOk = row?.projectId !== p && origins.some(o => o.obligationId === row.obligationId && o.currentProjectId === p && o.originProjectId === row.projectId)
  if (!row?.id || id && row.id !== id || (row.projectId !== p && !foreignOk) || !row.version || !row.state || !row.mode || !row.obligationId) throw new Error('Hạng mục sửa chữa sai phạm vi hoặc thiếu trạng thái/version.')
  return row
}
async function repairLifecycle(p: string, signal?: AbortSignal) {
  const session = identity()
  const { data } = await apiClient.get<RepairLifecycle>(`/projects/${p}/lifecycle`, { signal })
  active(session, signal)
  if (data?.projectId !== p || (data.responsibilities != null && !Array.isArray(data.responsibilities))) throw new Error('Vòng đời dự án sai phạm vi/cấu trúc.')
  return data
}
export const repairWorkflowService = {
  /** GET /projects/{p}/lifecycle → responsibilities[] có currentProjectId = p (nghĩa vụ đang thuộc p, kể cả nhận chuyển). */
  async responsibilities(p: string, signal?: AbortSignal): Promise<RepairResponsibility[]> {
    const data = await repairLifecycle(p, signal)
    return (data.responsibilities || []).filter(x => x.currentProjectId === p)
  },
  /** Nghĩa vụ dự án p đã tiếp nhận từ dự án khác và còn hạng mục hiện hành: dùng packageId/currentRepairItemId từ lifecycle. */
  async transferredIn(p: string, signal?: AbortSignal) {
    return (await this.responsibilities(p, signal)).filter(x => x.originProjectId !== p && !!x.packageId && !!x.currentRepairItemId) as Array<RepairResponsibility & { packageId: string; currentRepairItemId: string }>
  },
  async coverage(p: string, signal?: AbortSignal) {
    const s = identity(), r = await apiClient.get<RoadCoverage>(`/projects/${p}/road-coverage`, {signal}); active(s, signal)
    if (r.data?.projectId !== p || !Array.isArray(r.data.scopes) || !Array.isArray(r.data.sources) || !Array.isArray(r.data.history) || !verifiedVersionEtag(r.headers?.etag, r.data.version)) throw new Error('Nguồn độ phủ sai dự án/cấu trúc/ETag.')
    return r.data
  },
  async eligibility(p: string, pkg: string, id: string, signal?: AbortSignal) {
    const s = identity(), r = await apiClient.get<RepairEligibility>(`/projects/${p}/repair-packages/${pkg}/items/${id}/eligibility`, {signal}); active(s, signal)
    if (r.data?.itemId !== id || typeof r.data.eligible !== 'boolean' || !Array.isArray(r.data.missingReasons) || !Array.isArray(r.data.rules) || !verifiedVersionEtag(r.headers?.etag, r.data.version)) throw new Error('Nguồn đủ điều kiện không khớp hạng mục/ETag.')
    return r.data
  },
  async defects(p: string, signal?: AbortSignal) {
    const s = identity(), rows: Array<{id: string; projectId: string; defectTypeCode?: string; status?: string; severity?: string | null; roadSectionVersionId?: string; version: string}> = []
    let cursor: string | undefined
    const seen = new Set<string>()
    do {
      const {data} = await apiClient.get(`/projects/${p}/defects`, {params: {pageSize: 100, cursor}, signal}); active(s, signal)
      if (!Array.isArray(data?.items)) throw new Error('Danh sách Defect sai cấu trúc.')
      for (const row of data.items) { if (row.projectId !== p || !row.id || !row.version || rows.some(r => r.id === row.id)) throw new Error('Defect sai phạm vi/version hoặc bị trùng.'); rows.push(row) }
      cursor = data.nextCursor || undefined
      if (cursor && seen.has(cursor)) throw new Error('Cursor Defect lặp.')
      if (cursor) seen.add(cursor)
    } while (cursor)
    return rows
  },
  async defectProfiles(p: string, signal?: AbortSignal): Promise<Map<string, DefectRepairProfile[]>> {
    const profiles = new Map<string, DefectRepairProfile[]>()
    const assignedStates = new Set(['Assigned', 'InProgress', 'Submitted', 'Reviewed', 'CorrectionRequired', 'Confirmed'])
    const packages = await this.packages(p, signal)
    const rawPackages: Array<{ pkg: RepairPackage; items: DefectRepairProfileItem[] }> = []
    let hasAssignedItem = false
    for (const pkg of packages) {
      const items = await this.items(p, pkg.id, signal)
      if (!pkg.defectId || typeof pkg.allMandatoryResolved !== 'boolean' || items.some(item => item.defectId !== pkg.defectId)) {
        throw new Error('Hồ sơ sửa chữa thiếu thông tin hoặc không khớp khiếm khuyết.')
      }
      const mappedItems: DefectRepairProfileItem[] = items.map(item => {
        if (assignedStates.has(item.state)) hasAssignedItem = true
        return { id: item.id, mode: item.mode, state: item.state, obligationId: item.obligationId }
      })
      rawPackages.push({ pkg, items: mappedItems })
    }
    if (hasAssignedItem) {
      let tasks: Array<{ id: string; projectId: string; taskCode?: string | null; status?: string | null; assignedToUserId?: string | null }> = []
      const crewNames = new Map<string, string>()
      try {
        tasks = await workflowCollection<{ id: string; projectId: string; taskCode?: string | null; status?: string | null; assignedToUserId?: string | null }>(`/projects/${p}/field-inspection-tasks`, p, signal)
      } catch (e) {
        if (signal?.aborted) throw e
      }
      if (tasks.length > 0) {
        try {
          const members = await projectService.fetchProjectMembers(p, false, signal)
          for (const m of members as Array<{ userId?: string; displayName?: string }>) {
            if (m.userId && m.displayName) crewNames.set(m.userId, m.displayName)
          }
        } catch (e) {
          if (signal?.aborted) throw e
        }
        const taskById = new Map(tasks.map(t => [t.id, t]))
        for (const { pkg, items } of rawPackages) {
          for (const item of items) {
            if (!assignedStates.has(item.state)) continue
            try {
              const detail = await this.detail(p, pkg.id, item.id, signal) as RepairItem & { currentBinding?: { taskId?: string } | null }
              const taskId = detail.currentBinding?.taskId
              const task = taskId ? taskById.get(taskId) : undefined
              if (task) {
                item.taskCode = task.taskCode || null
                item.taskStatus = task.status || null
                item.assignedCrewName = task.assignedToUserId ? (crewNames.get(task.assignedToUserId) || null) : null
              }
            } catch (e) {
              if (signal?.aborted) throw e
            }
          }
        }
      }
    }
    for (const { pkg, items } of rawPackages) {
      const key = pkg.defectId.toLowerCase()
      const current = profiles.get(key) || []
      current.push({ packageId: pkg.id, items, allMandatoryResolved: pkg.allMandatoryResolved })
      profiles.set(key, current)
    }
    return profiles
  },
  pendingCreation(p: string): Creation | null {
    identity(); const raw = sessionStorage.getItem(key(`create:${p}`))
    return raw ? JSON.parse(raw) as Creation : null
  },
  async createAndPropose(p: string, input: RepairDraft, preflightSignal?: AbortSignal) {
    const s = identity(), k = key(`create:${p}`)
    if (useAuthStore.getState().user?.role !== 'PROJECT_MANAGER') throw new Error('Chỉ PM được tạo gói và đề xuất hạng mục.')
    if (busy.has(k)) throw new Error('Đang đối chiếu gói sửa chữa.')
    busy.add(k)
    let held:Creation|null=null
    let freshPackage = false
    let dispatched = false
    try {
      held = this.pendingCreation(p)
      if (held && JSON.stringify(held.input) !== JSON.stringify(input)) throw new Error('Giữ nguyên dữ liệu gói đang chờ; không tạo key/body khác.')
      if (!held) {
        if (!input.reason.trim() || !input.repairPlan.trim() || !input.checklistVersion.trim() || !input.physicalRoadId ||
          ![input.fromMeters, input.toMeters, input.offsetFromMeters, input.offsetToMeters].every(Number.isFinite) || input.fromMeters < 0 || input.toMeters <= input.fromMeters || input.offsetToMeters <= input.offsetFromMeters) throw new Error('Nhập đủ phạm vi, lý do, phương án và phiên bản checklist; mốc kết thúc phải lớn hơn mốc bắt đầu.')
        const r = await apiClient.get(`/projects/${p}/defects/${input.defectId}`); active(s)
        if (r.data?.id !== input.defectId || r.data.projectId !== p || r.data.roadSectionVersionId !== input.routeVersionId || !verifiedVersionEtag(r.headers?.etag, r.data.version)) throw new Error('Defect/tuyến/ETag không còn khớp. Đọc lại nguồn.')
        const {reason, physicalRoadId, routeVersionId, segmentSetId, fromMeters, toMeters, offsetFromMeters, offsetToMeters} = input
        const body = {defectId: input.defectId, defectVersion: r.data.version, obligations: [{kind: 'FORMAL_REPAIR', mandatory: true, scope: {physicalRoadId, routeVersionId, segmentSetId:segmentSetId || null, ...(input.measuredSource ? { layoutRevisionId: input.layoutRevisionId, slabId: input.slabId } : {}), fromMeters, toMeters, offsetFromMeters, offsetToMeters}, reason}], reason}
        await requireAvailableFormalScope(p, input.defectId, body.obligations[0].scope, preflightSignal)
        preflightSignal?.throwIfAborted(); active(s)
        held = {input, createBody: body, version: r.data.version, createKey: crypto.randomUUID(), proposeKey: crypto.randomUUID()}
        freshPackage = true
        sessionStorage.setItem(k, JSON.stringify(held))
      }
      if (!held.packageReceived) {
        const {data} = await apiClient.post(`/projects/${p}/repair-packages`, held.createBody, {
          headers: {'Idempotency-Key': held.createKey, 'If-Match': `"${held.version}"`},
          transformRequest: [(body: unknown) => {
            active(s)
            if (freshPackage) preflightSignal?.throwIfAborted()
            const serialized = JSON.stringify(body)
            dispatched = true
            return serialized
          }],
        })
        held.packageReceived = true; held.receipt = data; sessionStorage.setItem(k, JSON.stringify(held)); active(s)
      }
      const receipt = held.receipt
      if (!receipt?.id || receipt.projectId !== p || receipt.defectId !== input.defectId || !receipt.version || receipt.unresolvedMandatoryObligationIds?.length !== 1) throw new Error('Đã nhận receipt tạo gói nhưng thiếu nguồn nghĩa vụ/version; giữ receipt, không POST tạo lại.')
      // Readback precedes the separate proposal command; no invented obligation ID.
      const packages = await this.packages(p); active(s)
      if (!packages.some(row => row.id === receipt.id)) throw new Error('Đã nhận gói nhưng chưa đọc lại được trong danh mục.')
      if (!held.proposalBody) {
        held.proposalBody = {...(input.measuredSource ? { measuredSource: input.measuredSource } : {}), obligationId: receipt.unresolvedMandatoryObligationIds[0], mode: 'NORMAL', repairPlan: input.repairPlan, checklistVersion: input.checklistVersion, reason: input.reason}
        sessionStorage.setItem(k, JSON.stringify(held))
      }
      if (!held.proposalReceived) {
        const r = await apiClient.post(`/projects/${p}/repair-packages/${receipt.id}/items`, held.proposalBody, {headers: {'Idempotency-Key': held.proposeKey, 'If-Match': `"${receipt.version}"`}}); active(s)
        held.proposalReceived = true; sessionStorage.setItem(k, JSON.stringify(held)); validate(r.data, p)
      }
      const items = await this.items(p, receipt.id); active(s)
      if (!items.some(row => row.obligationId === receipt.unresolvedMandatoryObligationIds[0])) throw new Error('Đã nhận đề xuất nhưng chưa đọc lại được hạng mục.')
      sessionStorage.removeItem(k)
      return receipt.id
    } catch(error:any) {
      if (freshPackage && !dispatched && preflightSignal?.aborted) sessionStorage.removeItem(k)
      else if(held && !held.packageReceived && !held.receipt){const status=error.response?.status;if(!status || status>=500 || status===408 || status===429){held.uncertain=true;sessionStorage.setItem(k,JSON.stringify(held))}else if(!held.uncertain && status>=400 && status<500)sessionStorage.removeItem(k)}
      throw error
    } finally { busy.delete(k) }
  },
  async packages(p: string, signal?: AbortSignal) {
    const path = `/projects/${p}/repair-packages`
    let origins: RepairResponsibility[] | undefined
    // Gói nhận chuyển giữ projectId gốc. Xác minh đúng gói trước khi đọc tiếp cursor.
    return workflowCollection<RepairPackage>(path, p, signal, async transferred => {
      origins ??= await this.responsibilities(p, signal)
      for (const row of transferred) {
        if (!origins.some(origin => origin.packageId === row.id && origin.originProjectId === row.projectId)) {
          throw new Error('Gói sửa chữa mang projectId khác nhưng lifecycle không xác nhận trách nhiệm hiện tại của dự án này.')
        }
      }
    })
  },
  async items(p: string, pkg: string, signal?: AbortSignal) {
    const path = `/projects/${p}/repair-packages/${pkg}/items`
    let origins: RepairResponsibility[] | undefined
    const rows = await workflowCollection<RepairItem>(path, p, signal, async transferred => {
      origins ??= await this.responsibilities(p, signal)
      for (const row of transferred) validate(row, p, undefined, origins)
    })
    for (const row of rows) if (row.projectId === p) validate(row, p)
    return rows
  },
  async detail(p: string, pkg: string, id: string, signal?: AbortSignal) {
    const s = identity(), r = await apiClient.get<RepairItem>(`/projects/${p}/repair-packages/${pkg}/items/${id}`, { signal })
    active(s, signal)
    validate(r.data, p, id, r.data?.projectId !== p ? await this.responsibilities(p, signal) : [])
    if (!verifiedVersionEtag(r.headers?.etag, r.data.version)) throw new Error('Hạng mục thiếu ETag khớp version.')
    return r.data
  },
  async history(p: string, pkg: string, id: string, signal?: AbortSignal) {
    const s = identity(), r = await apiClient.get<RepairHistory>(`/projects/${p}/repair-packages/${pkg}/items/${id}/history`, { signal })
    active(s, signal); validate(r.data?.item, p, id)
    if (!Array.isArray(r.data.decisions) || !Array.isArray(r.data.attempts) || !Array.isArray(r.data.reviewRequests)) throw new Error('Lịch sử thiếu nguồn quyết định/thi công.')
    return r.data
  },
  pending(p: string, pkg: string, id: string, action: 'approve' | 'final-confirmation'): Command | null {
    identity()
    const path = `/projects/${p}/repair-packages/${pkg}/items/${id}/${action}`
    const raw = sessionStorage.getItem(key(path))
    if (!raw) return null
    const c = JSON.parse(raw) as Command
    if (c.path !== path || !c.key || !c.version || !c.body?.reason) throw new Error('Yêu cầu đang chờ sai phạm vi; giữ lại để đối chiếu.')
    return c
  },
  async decide(p: string, pkg: string, id: string, action: 'approve' | 'final-confirmation', reason: string, reviewed?: RepairItem) {
    const s = identity(), path = `/projects/${p}/repair-packages/${pkg}/items/${id}/${action}`, storageKey = key(path)
    if (busy.has(storageKey)) throw new Error('Đang xử lý yêu cầu này.')
    busy.add(storageKey)
    try {
      let c = this.pending(p, pkg, id, action)
      if (reviewed && (action !== 'approve' || reviewed.id !== id || reviewed.projectId !== p || !reviewed.version ||
        (c && c.version !== reviewed.version))) throw new Error('Hồ sơ đã thay đổi. Mở lại hồ sơ để kiểm tra.')
      if (c && c.body.reason !== reason) throw new Error('Giữ nguyên lý do và yêu cầu đang chờ để đọc lại hoặc thử lại cùng key.')
      if (!c) {
        if (!reason.trim()) throw new Error('Nhập lý do quyết định.')
        const row = await this.detail(p, pkg, id); active(s)
        if (reviewed && (row.version !== reviewed.version || row.defectId !== reviewed.defectId || row.projectId !== p))
          throw new Error('Hồ sơ đã thay đổi. Tải lại và kiểm tra trước khi duyệt.')
        const role = useAuthStore.getState().user?.role
        if (action === 'approve' ? role !== 'SUPERVISOR' || row.mode !== 'Normal' || row.state !== 'AwaitingApproval'
          : row.state !== 'Reviewed' || role !== (row.mode === 'Normal' ? 'SUPERVISOR' : 'PROJECT_MANAGER')) throw new Error('Vai trò hoặc trạng thái không cho phép quyết định này.')
        c = { path, key: crypto.randomUUID(), version: row.version, body: { reason } }
        sessionStorage.setItem(storageKey, JSON.stringify(c))
      }
      if (!c.received) {
        // Network/HTTP ambiguity retains exact key, body and If-Match. Never invent a new command.
        const r = await apiClient.post(path, c.body, { headers: { 'Idempotency-Key': c.key, 'If-Match': `"${c.version}"` } })
        active(s)
        // Persist receipt before DTO validation/readback: subsequent calls must only GET.
        c.received = true;c.receipt=r.data; sessionStorage.setItem(storageKey, JSON.stringify(c))
        validate(r.data, p, id)
      }
      const row = await this.detail(p, pkg, id); active(s)
      if(action==='approve' && row.state!=='ReadyToAssign' || action==='final-confirmation' && row.state!=='Confirmed' || c.receipt && (row.id!==c.receipt.id || row.version!==c.receipt.version || row.state!==c.receipt.state))throw new Error('GET chưa khớp quyết định đã nhận; giữ biên nhận và chỉ đọc lại.')
      sessionStorage.removeItem(storageKey)
      return row
    } finally { busy.delete(storageKey) }
  }
}
