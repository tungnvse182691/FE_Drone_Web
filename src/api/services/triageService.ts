import { commonPublicationDefect, readPublicationLinks } from './publicationLinks'
import { readEligibleTriageProjects } from './triageProjectEligibility'
import { CanceledError, isCancel } from 'axios'
import { apiClient } from '../client'
import { verifiedVersionEtag } from '../versionEtag'
import { TriageCase } from '../../types/domain'
import { STORAGE_KEYS } from './storageHelper'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { caseReportService } from './caseReportService'
import { readProjectCatalog } from './projectCatalog'
import { mapConcurrent } from '../../utils/mapConcurrent'

// DTO Interfaces theo OpenAPI Candidate3 (docs/contracts/openapi.json)
export interface InternalCaseDto {
  id: string // uuid
  projectId?: string | null
  status?: string | null
  version?: string | null
  reportIds?: string[] | null
  defectIds?: string[] | null
  verificationMethod?: string | null
  warrantyRouting?: string | null
  routingDisposition?: TriageCase['routingDisposition']
  routingSource?: TriageCase['routingSource']
  conclusion?: {
    id?: string
    outcome?: string | null
    reason?: string | null
    concludedAt?: string
    defectIds?: string[] | null
    evidenceIds?: string[] | null
  } | null
  createdAt?: string
}

export interface CasePageDto {
  items?: InternalCaseDto[] | null
  nextCursor?: string | null
}

export interface CaseTriageInput {
  projectId: string
  verificationMethod?: 'FIELD' | 'DRONE' | 'EXISTING_EVIDENCE' | null
  reason?: string | null
  routeVersionId?: string | null
  segmentSetId?: string | null
  geometryVersion?: string | null
  // Căn cứ định tuyến (REPORTER-ROUTING-MAP.md §C): Case-level grounds, chỉ gửi khi người dùng đã chọn đúng ảnh.
  reportId?: string | null
  evidenceId?: string | null
  roadSectionId?: string | null
  routingEvaluationVersion?: string | null
  version?: string
}

export interface CaseConclusionInput {
  outcome: 'CONFIRMED' | 'NO_DEFECT' | 'NEEDS_EVIDENCE'
  reason?: string | null
  defectIds?: string[] | null
  evidenceIds?: string[] | null
  version?: string
}

export interface ReportLinkSelection { caseId: string; reportId: string }

export type RepairProgressStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'ACCEPTED'

export interface CasePublicationInput {
  summary?: string | null
  reportIds?: string[] | null
  defectIds?: string[] | null
  evidenceIds?: string[] | null
  repairProgressStatus?: RepairProgressStatus | null
  version?: string
}

export interface TriageFilterParams {
  source?: string
  status?: string
  projectId?: string
  priority?: string
  searchQuery?: string
  cursor?: string
  pageSize?: number
}


/**
 * Chuẩn hóa chuỗi ETag theo quy định Candidate3:
 * Bắt buộc có dấu nháy kép bọc ngoài chuỗi Base64: ^"[A-Za-z0-9+/]{11}="$
 */
function normalizeETag(version?: string): string {
  if (!version) throw new Error('Thiếu phiên bản hồ sơ; hãy tải lại trước khi gửi lệnh.')
  const trimmed = version.trim()
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed
  }
  return `"${trimmed}"`
}

/**
 * Ánh xạ từ InternalCaseDto của Candidate3 sang Domain Model TriageCase của FE
 */
function mapBackendCaseToDomain(
  item: InternalCaseDto,
  projectMap: Record<string, string>
): TriageCase {
  const id = item.id
  const code = `#CAS-${id.slice(0, 8).toUpperCase()}`
  const projId = item.projectId || ''
  const projName = projId ? projectMap[projId] || 'Đã phân công — chưa có tên dự án' : ''
  const isAssigned = !!projId && item.status !== 'UNASSIGNED'

  let status: TriageCase['status'] = 'PENDING'
  // Case OPEN chỉ nói hồ sơ đã thuộc dự án. Màn thẩm định đọc quyết định hiện hành của phản ánh được chọn.
  let status_label = isAssigned ? 'Đã phân công' : 'Chờ Giám sát điều phối'
  let conclusion: TriageCase['conclusion'] = null

  // Xử lý Candidate3 conclusion (safe navigation vì conclusion có thể bị omit theo AGENTS.md)
  // BE mở lại Case (CONCLUDED/AWAITING_EVIDENCE → OPEN) khi Reporter bổ sung nhưng vẫn trả kết luận cũ: đó là LỊCH SỬ, không phải kết luận hiện tại.
  const reopened = item.status === 'OPEN' && !!item.conclusion?.outcome
  if (item.status === 'LINKED') {
    status = 'MERGED'
    status_label = 'Hồ sơ nguồn đã chuyển phản ánh'
  } else if (reopened) {
    status = 'PENDING'
    status_label = 'Đã mở lại do có bổ sung'
    conclusion = null
  } else if (item.conclusion?.outcome) {
    const outcome = item.conclusion.outcome
    if (outcome === 'CONFIRMED') {
      status = 'VERIFIED'
      status_label = 'Đã xác minh (Hợp lệ)'
      conclusion = 'DEFECT_FOUND'
    } else if (outcome === 'NO_DEFECT') {
      status = 'REJECTED'
      status_label = 'Báo sai (Không có lỗi)'
      conclusion = 'NO_DEFECT'
    } else if (outcome === 'NEEDS_EVIDENCE' && item.status === 'AWAITING_EVIDENCE') {
      status = 'AWAITING_EVIDENCE'
      status_label = 'Chờ bổ sung bằng chứng'
      conclusion = 'NEEDS_EVIDENCE'
    }
  } else if (item.status === 'AWAITING_EVIDENCE') {
    status = 'AWAITING_EVIDENCE'
    status_label = 'Chờ bổ sung bằng chứng'
  } else if (item.status === 'CONCLUDED') {
    status = 'VERIFIED'
    status_label = 'Đã kết luận'
  } else if (item.status === 'REJECTED') {
    status = 'REJECTED'
    status_label = 'Báo sai (Không có lỗi)'
  }

  if (item.status === 'UNASSIGNED') { status = 'PENDING'; status_label = 'Chờ Giám sát điều phối'; conclusion = null }

  const version = item.version || undefined
  const etag = version ? normalizeETag(version) : undefined

  // InternalCaseDto describes report intake; verificationMethod is not source provenance.

  return {
    id,
    code,
    source: 'UNKNOWN',
    case_status: item.status || undefined,
    routingDisposition: item.routingDisposition,
    routingSource: item.routingSource,
    source_label: 'Chưa xác định nguồn tiếp nhận',
    source_detail: item.verificationMethod ? `Phương thức xác minh: ${item.verificationMethod}` : 'Chưa chọn phương thức xác minh',
    verification_method: item.verificationMethod || undefined,
    project_id: projId,
    project_code: undefined,
    project_name: projName || 'Chưa phân công dự án',
    stationing: 'Chưa có dữ liệu lý trình',
    lane: '',
    defect_title: 'Hồ sơ tiếp nhận',
    defect_type: '',
    severity: 'UNKNOWN',
    urgency: 'UNKNOWN',
    time_ago: item.createdAt ? new Date(item.createdAt).toLocaleString('vi-VN') : 'Chưa có ngày tiếp nhận',
    created_at: item.createdAt || '',
    status,
    status_label,
    image_url: '',
    gps: { lat: null, lng: null, altitude_m: 0, resolution_cm_px: 0 },
    ai_confidence: 0,
    area_sqm: Number.NaN,
    ai_area_sqm: 0,
    max_depth_cm: Number.NaN,
    ai_depth_cm: 0,
    pm_notes: reopened ? '' : item.conclusion?.reason || '',

    conclusion,
    conclusion_reason: reopened ? undefined : item.conclusion?.reason || undefined,
    reopened_after_conclusion: reopened,
    previous_conclusion: reopened ? { outcome: String(item.conclusion?.outcome), reason: item.conclusion?.reason || undefined, concluded_at: item.conclusion?.concludedAt || undefined } : null,
    report_ids: item.reportIds || [],
    defect_ids: item.defectIds || [],
    // Report references are evidence membership, not linked child Case records.
    linked_report_ids: [],
    is_assigned: isAssigned,
    is_published: false,
    version,
    etag
  }
}

let caseSessionEpoch = 0
const caseDetailSession = Symbol('caseDetailSession')
type CaseDetailSnapshot = TriageCase & { [caseDetailSession]?: string }
useAuthStore.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id || state.user?.role !== previous.user?.role ||
      state.isAuthenticated !== previous.isAuthenticated || state.authEpoch !== previous.authEpoch || state.token !== previous.token) {
    caseSessionEpoch += 1
    localStorage.removeItem(STORAGE_KEYS.TRIAGE_CASES)
  }
})

// Profile updates/renewed cookie DTO objects are not a new authorization session.
export function getCaseSessionKey(): string {
  const state = useAuthStore.getState()
  return JSON.stringify([caseSessionEpoch, state.authEpoch, state.user?.id, state.user?.role, state.isAuthenticated])
}

function assertCaseReadActive(session: string, signal?: AbortSignal): void {
  if (signal?.aborted || session !== getCaseSessionKey()) {
    throw new CanceledError('Case read is no longer active')
  }
}

function caseVersionEtag(header: unknown, version: unknown): string | null {
  if (typeof version !== 'string' || !/^[A-Za-z0-9+/]{11}=$/.test(version)) return null
  return verifiedVersionEtag(header, version)
}

function caseCommandVersion(header: unknown, version: unknown, reviewedVersion?: string): string {
  const tag = caseVersionEtag(header, version)
  if (!tag) throw new Error('Phiên bản hồ sơ không khớp ETag; chưa gửi lệnh.')
  return reviewedVersion ? normalizeETag(reviewedVersion) : tag
}
export interface CaseProjectOption { id: string; code: string; name: string }
export interface PendingTriage { key: string; body: Omit<CaseTriageInput,'version'>; version: string; fingerprint: string; receipt?: InternalCaseDto; received?: boolean; rejected?: boolean; conflict?: boolean }
function triageJournal(caseId: string) {
  const actor = useAuthStore.getState().user
  if (!actor) throw new Error('Chưa có phiên Case.')
  return `rg_triage_${actor.id}_${caseId}`
}
export class CaseListReadError extends Error {
  constructor(public readonly items: TriageCase[], public readonly failures: Array<{ projectId?: string; status?: string; cause: any }>) {
    super(`Danh sách chưa đầy đủ: ${failures.map(failure => `${failure.projectId || 'inbox chưa phân dự án'}${failure.status ? ` [${failure.status}]` : ''}: ${failure.cause.response?.data?.code || failure.cause.message}`).join('; ')}`)
  }
}

export const isCaseReadCanceled = isCancel

/**
 * Thông tin người gửi/nội dung của danh sách Case lấy từ GET /cases/{id}/reports (tài khoản hiện tại của Reporter),
 * không dùng InternalCaseDto (không có trường này). Lỗi đọc báo riêng từng Case; không điền dữ liệu giả.
 */
export function withCaseReporterInfo(item: TriageCase, reports: Awaited<ReturnType<typeof caseReportService.read>>): TriageCase {
  if (!reports.length) return item
  const ordered = [...reports].sort((a, b) => String(a.receivedAt).localeCompare(String(b.receivedAt)))
  const first = ordered[0]
  const names = [...new Set(reports.map(report => report.reporterDisplayName).filter(Boolean))]
  const uuid = (value: string | undefined | null) => !!value && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value) && value !== '00000000-0000-0000-0000-000000000000'
  const citizen = reports.every(report => uuid(report.reportId) && uuid(report.reporterUserId))
  const firstDescription = ordered.map(report => report.description?.trim()).find(Boolean)
  return {
    ...item,
    ...(citizen ? { source: 'CITIZEN' as const, source_label: 'Phản ánh từ người dân', reporter_channel: 'Ứng dụng Người dân' } : {}),
    reporter_name: names.length > 1 ? `${names[0]} (+${names.length - 1} người)` : names[0] || undefined,
    reporter_phone: first.reporterPhoneNumber || undefined,
    description: firstDescription || undefined,
  }
}

async function enrichReporterInfo(cases: TriageCase[], signal?: AbortSignal): Promise<TriageCase[]> {
  const role = useAuthStore.getState().user?.role
  if (role !== RoleCode.PROJECT_MANAGER && role !== RoleCode.SUPERVISOR) return cases
  const out = new Array<TriageCase>(cases.length)
  let next = 0
  const worker = async () => {
    while (next < cases.length) {
      const i = next++, c = cases[i]
      if (!c.report_ids?.length) { out[i] = c; continue }
      try {
        const reports = await caseReportService.read(c.id, signal)
        out[i] = withCaseReporterInfo(c, reports)
      } catch (error: any) {
        if (isCancel(error) || signal?.aborted) throw error
        out[i] = { ...c, reporter_read_error: 'Không đọc được thông tin người gửi' + (error?.response?.status ? ` (HTTP ${error.response.status})` : '') }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, cases.length) }, worker))
  return out
}

const pendingCaseCommands = new Map<string, { key: string; body: unknown; version: string }>()

// D2 preserves intent/key/version across F5. Repeating the same confirmation explicitly replays it.
const d2Busy = new Set<string>()
async function caseD2Command(caseId: string, action: string, intent: unknown, prepare: () => Promise<{ body: any; version: string }>) {
  const actor = useAuthStore.getState().user
  if (actor?.role !== RoleCode.PROJECT_MANAGER) throw new Error('Chỉ PM thuộc dự án được thực hiện lệnh Case.')
  const session = getCaseSessionKey(), journal = `rg_case_d2_${actor.id}_${caseId}_${action}`
  const active = () => assertCaseReadActive(session)
  if (d2Busy.has(journal)) throw new Error('Đang xử lý lệnh Case.')
  d2Busy.add(journal)
  try {
    const raw = sessionStorage.getItem(journal), held = raw ? JSON.parse(raw) : null
    if (held && held.intent !== JSON.stringify(intent)) throw new Error('Lệnh trước chưa rõ kết quả; giữ nguyên lựa chọn/lý do, không tạo key mới.')
    const command = held || { ...await prepare(), intent: JSON.stringify(intent), key: crypto.randomUUID() }
    active()
    if (!/^"[A-Za-z0-9+/]{11}="$/.test(command.version) || !command.key || !command.body) throw new Error('Journal/version Case sai contract; chưa gửi lệnh.')
    sessionStorage.setItem(journal, JSON.stringify(command))
    if (!command.received) {
      try {
        const response = await apiClient.post(`/cases/${caseId}/${action}`, command.body, {
          headers: { 'Idempotency-Key': command.key, 'If-Match': command.version },
          transformRequest: [(body: unknown) => { active(); return JSON.stringify(body) }]
        })
        active(); command.received = true; command.data = response.data; command.etag = response.headers?.etag
        sessionStorage.setItem(journal, JSON.stringify(command))
      } catch (error: any) {
        active()
        // A rejection of a replay does not resolve the outcome of its earlier attempt.
        if (!held && error.response?.status >= 400 && error.response.status < 500) sessionStorage.removeItem(journal)
        throw error
      }
    }
    active()
    return { data: command.data, etag: command.etag, body: command.body, complete: () => { active(); sessionStorage.removeItem(journal) } }
  } finally { d2Busy.delete(journal) }
}

export const triageService = {
  pendingD2(caseId: string, action: 'publications' | 'report-links' | 'report-splits') {
    const actor = useAuthStore.getState().user
    if (actor?.role !== RoleCode.PROJECT_MANAGER) return null
    const raw = sessionStorage.getItem(`rg_case_d2_${actor.id}_${caseId}_${action}`)
    return raw ? JSON.parse(raw) as { body: any; version: string; intent: string; received?: boolean } : null
  },
  /**
   * API-018: GET /api/v1/cases
   * Lấy danh sách hồ sơ ca phản ánh từ Backend Candidate3 Docker
   */
  async fetchCasesFromBackend(params?: {
    projectId?: string
    status?: string
    pageSize?: number
    cursor?: string
  }, signal?: AbortSignal, catalog?: readonly CaseProjectOption[], includeReporters = true): Promise<TriageCase[]> {
    const session = getCaseSessionKey()
    assertCaseReadActive(session, signal)
    try {
      const actor = useAuthStore.getState().user
      if (!actor || ![RoleCode.SUPERVISOR, RoleCode.PROJECT_MANAGER].includes(actor.role)) {
        throw new Error('Không có quyền đọc danh sách Case.')
      }
      const projects: Array<{ id: string; name: string; code?: string }> = catalog ? [...catalog] : []
      let projectCursor: string | undefined
      const seenProjectCursors = new Set<string>()
      while (!catalog) {
        const response = await apiClient.get<{ items: Array<{ id?: string; projectId?: string; name: string; projectCode?: string }>; nextCursor?: string }>('/projects', {
          params: { cursor: projectCursor }, signal
        })
        assertCaseReadActive(session, signal)
        if (!Array.isArray(response.data?.items) || response.data.nextCursor != null && (typeof response.data.nextCursor !== 'string' || !response.data.nextCursor)) throw new Error('Danh sách dự án sai contract; không coi là rỗng.')
        for (const project of response.data.items) {
          const id = project.projectId || project.id
          if (id) projects.push({ id, name: project.name, code: project.projectCode })
        }
        projectCursor = response.data.nextCursor || undefined
        if (!projectCursor) break
        if (seenProjectCursors.has(projectCursor)) throw new Error('Cursor dự án bị lặp.')
        seenProjectCursors.add(projectCursor)
      }
      assertCaseReadActive(session, signal)
      const projectMap = Object.fromEntries(projects.map(p => [p.id, p.name]))
      const statusFilter = params?.status && params.status !== 'ALL' ? params.status : undefined
      const unassigned = params?.projectId === 'UNASSIGNED'
      if (unassigned && actor.role !== RoleCode.SUPERVISOR) throw new Error('PM không được đọc hộp thư chưa phân công.')
      const selected = params?.projectId && !['ALL','UNASSIGNED'].includes(params.projectId) ? params.projectId : undefined
      if (selected && !projects.some(p => p.id === selected)) throw new Error('Dự án không thuộc phạm vi server trả về.')
      // /projects is server-scoped. Do not infer PM membership from primary PM/name/email.
      const scopes = unassigned ? [{projectId: undefined as string | undefined, status: statusFilter}] : selected ? [{ projectId: selected, status: statusFilter }] : [
        ...(actor.role === RoleCode.SUPERVISOR ? [{projectId: undefined as string | undefined, status: statusFilter}] : []),
        ...projects.map(project => ({ projectId: project.id as string | undefined, status: statusFilter }))
      ]
      const reads = await mapConcurrent(scopes, 4, async ({ projectId, status }) => {
        const items: InternalCaseDto[] = []
        try {
          let cursor: string | undefined
          const cursors = new Set<string>()
          do {
            const response = await apiClient.get<CasePageDto>('/cases', {
              params: { projectId, status, pageSize: params?.pageSize || 100, cursor }, signal
            })
            assertCaseReadActive(session, signal)
            if (!Array.isArray(response.data?.items) || response.data.nextCursor != null && (typeof response.data.nextCursor !== 'string' || !response.data.nextCursor)) throw new Error('Danh sách Case sai contract; không coi là rỗng.')
            for (const item of response.data.items) {
              if (!item.id || !['UNASSIGNED','OPEN','AWAITING_EVIDENCE','CONCLUDED','LINKED'].includes(item.status || '') || !item.version) throw new Error('Case summary thiếu ID/status/version.')
              if ((item.projectId || undefined) !== projectId) throw new Error('Case trả về sai phạm vi dự án.')
              items.push(item)
            }
            cursor = response.data.nextCursor || undefined
            if (cursor && cursors.has(cursor)) throw new Error('Cursor Case bị lặp.')
            if (cursor) cursors.add(cursor)
          } while (cursor)
          return { items, failure: null }
        } catch (cause) {
          assertCaseReadActive(session, signal)
          if (actor.role !== RoleCode.SUPERVISOR) throw cause
          return { items, failure: { projectId, status, cause } }
        }
      }, signal)
      const failures = reads.flatMap(read => read.failure ? [read.failure] : [])
      const items = new Map(reads.flatMap(read => read.items.map(item => [item.id, item] as const)))
      const mapped = Array.from(items.values(), item => ({ ...mapBackendCaseToDomain(item, projectMap), project_code: projects.find(project => project.id === item.projectId)?.code }))
      if (failures.length) {
        throw new CaseListReadError(mapped, failures)
      }
      const enriched = includeReporters ? await enrichReporterInfo(mapped, signal) : mapped
      assertCaseReadActive(session, signal)
      return enriched
    } catch (error) {
      assertCaseReadActive(session, signal)
      throw error
    }
  },

  /**
   * Lấy danh sách hồ sơ tiếp nhận Triage (Hộp thư AI & Phản ánh người dân - PA03, W03/W04)
   * 100% dữ liệu từ Database Candidate3 BE - Tuân thủ kỷ luật CẤM mock data ngầm khi đã gắn API
   */
  async getCases(params?: TriageFilterParams, signal?: AbortSignal, catalog?: readonly CaseProjectOption[], includeReporters = true): Promise<TriageCase[]> {
    const session = getCaseSessionKey()
    assertCaseReadActive(session, signal)
    // 1. Nạp từ Backend Candidate3 (CSDL thật)
    const backendCases = await this.fetchCasesFromBackend({
      projectId: params?.projectId,
      status: params?.status,
      pageSize: params?.pageSize,
      cursor: params?.cursor
    }, signal, catalog, includeReporters)

    assertCaseReadActive(session, signal)

    let list = [...backendCases]

    // 3. Áp dụng bộ lọc
    if (params?.source && params?.source !== 'ALL') {
      list = list.filter((c) => c.source === params.source)
    }

    if (params?.projectId && !['ALL','UNASSIGNED'].includes(params.projectId)) {
      const pId = params.projectId
      list = list.filter(
        (c) => c.project_id === pId
      )
    }

    if (params?.priority && params?.priority !== 'ALL') {
      list = list.filter((c) => c.severity === params.priority)
    }

    if (params?.searchQuery && params.searchQuery.trim()) {
      const q = params.searchQuery.toLowerCase()
      list = list.filter(
        (c) =>
          c.code.toLowerCase().includes(q) ||
          c.defect_title.toLowerCase().includes(q) ||
          c.stationing.toLowerCase().includes(q) ||
          c.project_name.toLowerCase().includes(q) ||
          (c.reporter_name && c.reporter_name.toLowerCase().includes(q))
      )
    }

    return list
  },

  /**
   * API-019: GET /api/v1/cases/{caseId}
   * Lấy chi tiết một ca khiếm khuyết theo ID từ Backend Candidate3 (kèm ETag)
   */
  /** Đọc Defect theo tham chiếu từ hồ sơ đang mở, sau khi drawer đã đọc Case. */
  async readCaseClassifications(snapshot: CaseDetailSnapshot, signal?: AbortSignal) {
    const session = getCaseSessionKey()
    assertCaseReadActive(session, signal)
    const c = snapshot[caseDetailSession] === session ? snapshot : await this.getCaseById(snapshot.id, signal)
    assertCaseReadActive(session, signal)
    if (!c) throw new Error('Nguồn phân loại không khớp Case/version.')
    const ids = [...new Set(c.defect_ids || [])]
    const results = await Promise.allSettled(ids.map(async id => {
      if (!c.project_id) throw new Error('Case chưa có dự án để đọc Defect liên kết.')
      const { data: d } = await apiClient.get(`/projects/${c.project_id}/defects/${id}`, { signal })
      assertCaseReadActive(session, signal)
      if (d.id !== id || d.projectId !== c.project_id || !d.version) throw new Error('Defect không khớp nguồn Case.')
      return { id, reportId: null as string | null, type: d.defectTypeCode as string | null, severity: d.severity as string | null, status: d.status as string | null }
    }))
    assertCaseReadActive(session, signal)
    return {
      rows: results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []),
      errors: results.flatMap((result, index) => result.status === 'rejected'
        ? [{ defectId: ids[index], error: result.reason as unknown }] : []),
    }
  },

  async getCaseById(id: string, signal?: AbortSignal): Promise<CaseDetailSnapshot | null> {
    const session = getCaseSessionKey()
    assertCaseReadActive(session, signal)
    try {
      const res = await apiClient.get<InternalCaseDto>(`/cases/${id}`, { signal })
      const beItem = res.data
      if (beItem?.id !== id || !['UNASSIGNED','OPEN','AWAITING_EVIDENCE','CONCLUDED','LINKED'].includes(beItem.status || '') || !caseVersionEtag(res.headers?.etag, beItem.version)) throw new Error('Case trả sai ID/status/version/ETag.')
      if (useAuthStore.getState().user?.role === RoleCode.PROJECT_MANAGER && !beItem.projectId) throw new Error('PM không được đọc Case chưa phân công dự án.')

      const projectMap: Record<string, string> = {} // Do not borrow cached project labels from another session.

      const domainCase = mapBackendCaseToDomain(beItem, projectMap)

      assertCaseReadActive(session, signal)

      return { ...domainCase, [caseDetailSession]: session }
    } catch (err: any) {
      assertCaseReadActive(session, signal)
      throw err // Preserve Axios/ProblemDetails metadata; callers decide how to display it.
    }
  },

  /**
   * API-024: POST /api/v1/cases/{caseId}/triage
   * Duy nhất Giám sát (Supervisor) có quyền điều phối gán ca vào dự án và chọn phương thức xác minh
   * Header bắt buộc: Idempotency-Key, If-Match (Quoted ETag)
   */
  async triageCase(caseId: string, payload: CaseTriageInput): Promise<TriageCase> {
    const session = getCaseSessionKey(), actor = useAuthStore.getState().user
    if (actor?.role !== RoleCode.SUPERVISOR) throw new Error('Chỉ Supervisor được điều phối Case.')
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(caseId) || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(payload.projectId) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(caseId) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(payload.projectId)) throw new Error('Thiếu Case/project UUID hợp lệ; chưa điều phối.')
    if (!payload.version || !payload.reason?.trim() || payload.reason.trim().length > 1000 || !['FIELD','DRONE','EXISTING_EVIDENCE'].includes(payload.verificationMethod || '')) throw new Error('Thiếu version, lý do (tối đa 1.000 ký tự) hoặc phương thức hợp lệ; chưa điều phối.')
    const version = normalizeETag(payload.version)
    if (!/^"[A-Za-z0-9+/]{11}="$/.test(version)) throw new Error('If-Match phải là version Case 8 byte đã đọc.')
    if (!!payload.routeVersionId !== !!payload.segmentSetId || !!payload.routeVersionId !== !!payload.geometryVersion?.trim()) throw new Error('Geometry cần đủ routeVersionId/segmentSetId/geometryVersion; không tự tạo pin.')
    if (payload.routeVersionId && (!/^[0-9a-f]{64}$/i.test(payload.geometryVersion || '') || !/^[0-9a-f-]{36}$/i.test(payload.routeVersionId) || !/^[0-9a-f-]{36}$/i.test(payload.segmentSetId || ''))) throw new Error('Pin hình học cần UUID tuyến/set và hash package 64 hex không ngoặc kép.')
    if (payload.reportId && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(payload.reportId) || payload.evidenceId && (!payload.reportId || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(payload.evidenceId))) throw new Error('Căn cứ triage cần Report/ảnh UUID hợp lệ (evidence phải kèm Report).')
    if (payload.roadSectionId && !payload.routeVersionId) throw new Error('roadSectionId chỉ gửi kèm đủ pin tuyến/bộ phân đoạn/geometryVersion từ geometry-package.')
    if (payload.routingEvaluationVersion && !payload.reportId) throw new Error('routingEvaluationVersion cần kèm Report đã chọn.')
    const body = {projectId:payload.projectId,verificationMethod:payload.verificationMethod,reason:payload.reason.trim(),...(payload.routeVersionId ? {routeVersionId:payload.routeVersionId,segmentSetId:payload.segmentSetId,geometryVersion:payload.geometryVersion} : {}),...(payload.reportId ? {reportId:payload.reportId,...(payload.evidenceId ? {evidenceId:payload.evidenceId} : {}),...(payload.roadSectionId ? {roadSectionId:payload.roadSectionId} : {}),...(payload.routingEvaluationVersion ? {routingEvaluationVersion:payload.routingEvaluationVersion} : {})} : {})}
    const fingerprint = JSON.stringify({body,version}), journalKey = triageJournal(caseId)
    const previous = this.pendingTriage(caseId)
    const command: PendingTriage = previous || {key:crypto.randomUUID(),body,version,fingerprint}
    if (command.fingerprint !== fingerprint) throw new Error('Lệnh điều phối trước chưa đối chiếu xong; không đổi key/body/version.')
    if (command.rejected || command.conflict) throw new Error('Lệnh đã bị từ chối; đọc lại và chủ động đối chiếu trước ý định mới.')
    const pendingKey = `${actor.id}:triage:${caseId}`
    if (pendingCaseCommands.has(pendingKey)) throw new Error('Đang gửi lệnh điều phối này.')
    pendingCaseCommands.set(pendingKey,command)
    try {
      assertCaseReadActive(session); sessionStorage.setItem(journalKey,JSON.stringify(command))
      if (!previous) {
        const current=await apiClient.get<InternalCaseDto>(`/cases/${caseId}`);assertCaseReadActive(session)
        const allowed=await readEligibleTriageProjects(undefined, command.body.projectId);assertCaseReadActive(session)
        if (!allowed.some(p=>p.id===command.body.projectId)) throw Object.assign(new Error('Dự án đích không còn đủ điều kiện điều phối (hoạt động, PM chính và tim tuyến).'),{triageGuard:true})
        if (current.data.id!==caseId || current.data.projectId || current.data.status!=='UNASSIGNED') throw Object.assign(new Error('Chỉ điều phối Case chưa phân công; hãy đọc lại hồ sơ.'),{triageGuard:true})
        if (caseVersionEtag(current.headers?.etag, current.data.version) !== command.version) throw Object.assign(new Error('Phiên bản đã đổi; giữ form và đối chiếu trước ý định mới.'),{triageGuard:true})
      }
      if (previous && !command.receipt && !command.received) {
        const allowed = await readEligibleTriageProjects(undefined, command.body.projectId); assertCaseReadActive(session)
        if (!allowed.some(p => p.id === command.body.projectId)) throw new Error('Dự án không còn đủ điều kiện; giữ yêu cầu đang chờ để đối chiếu, chưa gửi lại.')
      }
      if (!command.receipt && !command.received) {
        const response = await apiClient.post<InternalCaseDto>(`/cases/${caseId}/triage`,command.body,{headers:{'Idempotency-Key':command.key,'If-Match':command.version},transformRequest:[(data:unknown)=>{assertCaseReadActive(session);return JSON.stringify(data)}]})
        assertCaseReadActive(session)
        command.receipt=response.data;command.received=true;sessionStorage.setItem(journalKey,JSON.stringify(command))
      }
      const receipt=command.receipt
      if (!receipt || receipt.id!==caseId || receipt.projectId!==command.body.projectId || receipt.verificationMethod!==command.body.verificationMethod || receipt.status!=='OPEN' || !receipt.version) throw new Error('Receipt triage sai ID/project/method/status; chỉ đối chiếu, không POST lại.')
      const fresh=await apiClient.get<InternalCaseDto>(`/cases/${caseId}`)
      assertCaseReadActive(session)
      if (fresh.data.id!==caseId || fresh.data.projectId!==receipt.projectId || fresh.data.verificationMethod!==receipt.verificationMethod || fresh.data.status==='UNASSIGNED' || !caseVersionEtag(fresh.headers?.etag, fresh.data.version)) throw new Error('GET chưa khớp triage receipt; chỉ đọc lại, không POST thêm.')
      sessionStorage.removeItem(journalKey)
      return mapBackendCaseToDomain(fresh.data,{})
    }catch(error:any){
      assertCaseReadActive(session)
      if (!command.receipt && !command.received && (error.triageGuard || error?.response?.status>=400 && error.response.status<500)){command.rejected=true;command.conflict=!!error.triageGuard || [409,412,428].includes(error.response.status);sessionStorage.setItem(journalKey,JSON.stringify(command))}
      throw error
    }finally{pendingCaseCommands.delete(pendingKey)}
  },
  pendingTriage(caseId:string): PendingTriage | null {
    const raw=sessionStorage.getItem(triageJournal(caseId))
    if (!raw)return null
    const command=JSON.parse(raw) as PendingTriage
    if (typeof command.key!=='string' || !command.key || typeof command.body?.projectId!=='string' || !['FIELD','DRONE','EXISTING_EVIDENCE'].includes(command.body.verificationMethod || '') || typeof command.body.reason!=='string' || !command.body.reason.trim() || command.body.reason.trim().length>1000 || typeof command.version!=='string' || !/^"[A-Za-z0-9+/]{11}="$/.test(command.version) || typeof command.fingerprint!=='string' || command.fingerprint!==JSON.stringify({body:command.body,version:command.version}))throw new Error('Journal triage sai contract; cần đối chiếu trước khi ghi.')
    return command
  },
  reviseTriage(caseId:string) {
    const actor=useAuthStore.getState().user,held=this.pendingTriage(caseId)
    if (!held?.rejected || held.receipt || held.received || pendingCaseCommands.has(`${actor?.id}:triage:${caseId}`))throw new Error('Chỉ lập ý định mới sau lỗi xác định và thao tác đối chiếu chủ động.')
    sessionStorage.removeItem(triageJournal(caseId))
  },
  async getTriageProjects(signal?:AbortSignal): Promise<CaseProjectOption[]> {
    const role=useAuthStore.getState().user?.role
    if(!role || ![RoleCode.SUPERVISOR,RoleCode.PROJECT_MANAGER].includes(role))throw new Error('Không có quyền đọc dự án điều phối.')
    const session=getCaseSessionKey()
    const { items } = await readProjectCatalog(signal)
    assertCaseReadActive(session,signal)
    if (items.some(p => !p.projectCode || !p.name)) throw new Error('Dự án thiếu reference server.')
    return items.map(p => ({ id: p.projectId, code: p.projectCode, name: p.name }))
  },

  /**
   * API-020: POST /api/v1/cases/{caseId}/conclusions
   * Chỉ huy trưởng (PM) nhập kết luận thẩm định khiếm khuyết
   * Header bắt buộc: Idempotency-Key, If-Match (Quoted ETag)
   */
  async concludeCase(caseId: string, payload: CaseConclusionInput): Promise<TriageCase> {
    const actor = useAuthStore.getState().user
    if (actor?.role !== RoleCode.PROJECT_MANAGER) throw new Error('Chỉ PM được kết luận Case.')
    const detail = await apiClient.get<InternalCaseDto>(`/cases/${caseId}`)
    if (useAuthStore.getState().user !== actor) throw new Error('Phiên đã thay đổi; chưa gửi lệnh.')
    const server = mapBackendCaseToDomain(detail.data, {})
    if (detail.data.status === 'CONCLUDED') {
      throw Object.assign(new Error(`Hồ sơ đã có kết luận server: ${detail.data.conclusion?.outcome || 'chưa có dữ liệu'}. Lệnh mới chưa được gửi; hãy đối chiếu lại.`), {
        code: 'invalid_state_transition', serverCase: server
      })
    }
    const evidenceIds = [...new Set(payload.evidenceIds || [])]
    if (payload.outcome !== 'NEEDS_EVIDENCE' && !evidenceIds.length) throw new Error('Thiếu reference bằng chứng được phép đọc cho Case này. Chưa có nguồn chọn bằng chứng trong giao diện; không gửi lệnh (contract gap).')
    const defectIds = [...new Set(payload.defectIds || detail.data.defectIds || [])]
    if (payload.outcome === 'CONFIRMED' && !defectIds.length) throw new Error('Chưa có Defect nguồn; không thể kết luận CONFIRMED (P2-07).')
    const body = { outcome: payload.outcome, reason: payload.reason, evidenceIds, defectIds: payload.outcome === 'CONFIRMED' ? defectIds : [] }
    const version = caseCommandVersion(detail.headers?.etag, detail.data.version, payload.version)
    const key = crypto.randomUUID()
    const pendingKey = `${actor?.id}:conclude:${caseId}`
    const journalKey = `rg_case_conclusion_${actor?.id}_${caseId}`
    if (sessionStorage.getItem(journalKey)) throw new Error('Lệnh kết luận trước chưa đối chiếu xong; không tạo key mới sau F5.')
    if (pendingCaseCommands.has(pendingKey)) throw new Error('Lệnh trước chưa rõ kết quả. Hãy tải lại/đối chiếu; không tạo lệnh mới.')
    pendingCaseCommands.set(pendingKey, { key, body, version })
    sessionStorage.setItem(journalKey, JSON.stringify({ key, body, version }))
    try {
      const response = await apiClient.post<InternalCaseDto>(`/cases/${caseId}/conclusions`, body, {
        headers: { 'Idempotency-Key': key, 'If-Match': version }
      })
      pendingCaseCommands.delete(pendingKey)
      if (useAuthStore.getState().user !== actor) throw new Error('Phiên đã thay đổi; bỏ kết quả lệnh cũ.')
      const reread = await apiClient.get<InternalCaseDto>(`/cases/${caseId}`)
      if (useAuthStore.getState().user !== actor) throw new Error('Phiên đã thay đổi; bỏ kết luận cũ.')
      const confirmed = mapBackendCaseToDomain(reread.data, {})
      if (reread.data.conclusion?.outcome !== payload.outcome) {
        throw Object.assign(new Error('Kết quả server khác yêu cầu; hãy đối chiếu kết luận.'), { serverCase: confirmed })
      }
      sessionStorage.removeItem(journalKey)
      return confirmed
    } catch (error: any) {
      if (error.response && error.response.status < 500) { pendingCaseCommands.delete(pendingKey); sessionStorage.removeItem(journalKey) }
      if (error.serverCase) throw error
      const status = error.response?.status
      const code = error.response?.data?.code
      if (status === 409 || status === 412 || !error.response || status >= 500) {
        let current: TriageCase | undefined
        try {
          const fresh = await apiClient.get<InternalCaseDto>(`/cases/${caseId}`)
          if (useAuthStore.getState().user === actor) current = mapBackendCaseToDomain(fresh.data, {})
        } catch { /* Keep original command identity and report reconciliation failure below. */ }
        const reason = status === 412 ? 'Phiên bản đã thay đổi. Đối chiếu kết quả server, giữ bản nháp và xác nhận lại trước lệnh mới.'
          : status === 409 ? `Xung đột ${code || 'không rõ mã'}: ${error.response?.data?.detail || 'hãy đối chiếu trạng thái/nguồn.'}`
          : 'Chưa rõ lệnh đã được ghi nhận hay chưa; đã giữ identity lệnh, không tự gửi lại.'
        throw Object.assign(new Error(reason + (current ? '' : ' Không tải được kết quả để đối chiếu.')), {
          cause: error, code, response: error.response, serverCase: current, commandKey: key
        })
      }
      throw error
    }
  },

  async publishCase(caseId: string, payload: CasePublicationInput): Promise<TriageCase> {
    const session = getCaseSessionKey()
    const progressStatus = payload.repairProgressStatus || undefined
    if (progressStatus && !['NOT_STARTED', 'IN_PROGRESS', 'ACCEPTED'].includes(progressStatus)) {
      throw new Error('Mốc tiến độ sửa chữa không hợp lệ.')
    }
    const intent = {
      summary: payload.summary?.trim(),
      reportIds: [...(payload.reportIds || [])].sort(),
      evidenceIds: [...(payload.evidenceIds || [])].sort(),
      defectIds: [...(payload.defectIds || [])].sort(),
      ...(progressStatus ? { repairProgressStatus: progressStatus } : {}),
    }
    let receipt
    try {
      receipt = await caseD2Command(caseId, 'publications', intent, async () => {
        const detail = await apiClient.get<InternalCaseDto>(`/cases/${caseId}`)
        const reportIds = [...new Set(payload.reportIds || [])]
        if (!reportIds.length || reportIds.some(id => !detail.data.reportIds?.includes(id))) throw new Error('Thiếu hoặc sai recipient report thuộc Case; chưa gửi publication.')
        if (!payload.summary?.trim() || payload.summary.trim().length > 1000) throw new Error('Nội dung công bố cần từ 1 đến 1.000 ký tự.')
        // Nhánh công bố theo contract BE: không Defect chỉ khi Case đã kết luận NO_DEFECT; còn lại phải chọn Defect thuộc Case.
        const noDefect = detail.data.conclusion?.outcome === 'NO_DEFECT' && detail.data.status !== 'OPEN'
        const chosenDefects = [...new Set(payload.defectIds || [])]
        if (noDefect && chosenDefects.length) throw new Error('Case đã kết luận NO_DEFECT: công bố không kèm Defect.')
        if (noDefect && progressStatus) throw new Error('Case đã kết luận NO_DEFECT: không gắn mốc tiến độ sửa chữa.')
        if (!noDefect && !chosenDefects.length) throw new Error('Chọn ít nhất một Defect của Case để công bố; BE chỉ cho công bố không Defect khi Case đã kết luận NO_DEFECT.')
        if (!noDefect) {
          if (!detail.data.projectId || detail.data.id !== caseId) throw new Error('Không xác định được dự án của hồ sơ.')
          const links = await readPublicationLinks(detail.data.projectId, reportIds)
          assertCaseReadActive(session)
          const linked = commonPublicationDefect(links, reportIds)
          if (!linked || chosenDefects.length !== 1 || chosenDefects[0] !== linked)
            throw new Error('Liên kết khiếm khuyết đã thay đổi hoặc không khớp người nhận. Mở lại hồ sơ để kiểm tra.')
        }
        const body: Record<string, unknown> = {
          summary: payload.summary.trim(),
          reportIds,
          evidenceIds: [...new Set(payload.evidenceIds || [])],
          defectIds: chosenDefects,
        }
        if (progressStatus) body.repairProgressStatus = progressStatus
        return { body, version: caseCommandVersion(detail.headers?.etag, detail.data.version, payload.version) }
      })
    } catch (error: any) {
      const code = String(error?.response?.data?.code || error?.code || '').toLowerCase()
      if (code === 'repair_progress_scope_unverified') {
        throw Object.assign(new Error(progressStatus === 'ACCEPTED' ? 'Máy chủ chưa xác minh được liên kết phản ánh hoặc nghĩa vụ sửa chữa để công bố mốc Đã nghiệm thu. Chưa gửi thông báo cho người dân.' : 'Phạm vi liên kết phản ánh – khiếm khuyết chưa được xác minh trên máy chủ. Hãy kiểm tra lại danh sách khiếm khuyết của phản ánh.'), { cause: error, code, response: error?.response })
      }
      if (code === 'repair_progress_not_ready') {
        throw Object.assign(new Error('Mốc tiến độ đã chọn chưa khớp trạng thái sửa chữa hiện hành trên máy chủ (mốc Đã nghiệm thu chỉ hợp lệ sau khi toàn bộ nghĩa vụ có xác nhận cuối).'), { cause: error, code, response: error?.response })
      }
      if (code === 'source_not_ready') {
        throw Object.assign(new Error('Nguồn hồ sơ hoặc bằng chứng liên quan chưa sẵn sàng để công bố.'), { cause: error, code, response: error?.response })
      }
      if (code === 'concurrency_conflict') {
        throw Object.assign(new Error('Hồ sơ đã được cập nhật bởi phiên khác. Vui lòng tải lại trước khi công bố.'), { cause: error, code, response: error?.response })
      }
      throw error
    }
    const data = receipt.data
    if (!data?.id || data.caseId !== caseId || data.status !== 'PUBLISHED' || !caseVersionEtag(receipt.etag, data.version)) throw new Error('Receipt công bố sai Case/status/version; giữ identity, chưa xác nhận thành công.')
    const current = await this.getCaseById(caseId)
    assertCaseReadActive(session)
    if (!current) throw new Error('Đã nhận công bố nhưng chưa đọc lại được Case; thử lại để chỉ đọc kết quả.')
    receipt.complete()
    return { ...current, is_published: true, public_notice: receipt.body.summary }
  },

  /**
   * Cập nhật thông tin hồ sơ thẩm định cục bộ & đồng bộ storage
   */
  async updateCase(caseId: string, updates: Partial<TriageCase>): Promise<TriageCase> {
    throw new Error('Không dùng updateCase cục bộ thay triage/conclusion API; chưa ghi thay đổi.')
  },

  /**
   * Liên kết gộp báo trùng (PA04, BR-30, BR-31)
   */
  async linkDuplicateReports(
    masterId: string,
    selectedReports: readonly ReportLinkSelection[],
    auditNotes: string,
    review?: { verify: (cases: InternalCaseDto[]) => Promise<void>; signal: AbortSignal }
  ): Promise<{ success: boolean; master: TriageCase; sourceCaseIds: string[] }> {
    const session = getCaseSessionKey()
    const reason = auditNotes.trim()
    const pending = this.pendingD2(masterId, 'report-links')
    const selection = selectedReports.map(({ caseId, reportId }) => ({ caseId, reportId }))
      .sort((a, b) => a.reportId.localeCompare(b.reportId))
    const intent = pending && !selection.length ? JSON.parse(pending.intent) : { selection, reason }
    const receipt = await caseD2Command(masterId, 'report-links', intent, async () => {
      const secondaryIds = [...new Set(selection.map(report => report.caseId))]
      const reportIds = selection.map(report => report.reportId)
      if (!reportIds.length || new Set(reportIds).size !== reportIds.length || secondaryIds.includes(masterId) || !reason || reason.length > 1000) {
        throw new Error('Chọn phản ánh từ hồ sơ khác và nhập lý do liên kết hợp lệ.')
      }
      const master = await apiClient.get<InternalCaseDto>(`/cases/${masterId}`, review ? {
        headers: { 'X-Case-Review': '1' }, signal: review.signal,
      } : undefined)
      const masterTag = (review && master.headers?.['x-case-origin-etag']) || master.headers?.etag
      const sources = await mapConcurrent(secondaryIds, 4, id => apiClient.get<InternalCaseDto>(`/cases/${id}`, { signal: review?.signal }), review?.signal)
      if (review) {
        await review.verify([master.data, ...sources.map(source => source.data)])
        review.signal.throwIfAborted()
        if (!masterTag || masterTag !== caseVersionEtag(masterTag, master.data.version)) {
          throw new Error('Không xác minh được phiên bản hồ sơ chính. Chưa gửi liên kết.')
        }
      }
      const byCase = new Map(sources.map(response => [response.data.id, response.data]))
      if (master.data.id !== masterId || !master.data.projectId || selection.some(({ caseId, reportId }) => {
        const source = byCase.get(caseId)
        return !source || source.projectId !== master.data.projectId || !source.version || !source.reportIds?.includes(reportId)
      })) throw new Error('Phản ánh không còn thuộc hồ sơ đã chọn, thiếu phiên bản hoặc khác dự án.')
      return {
        body: { reportIds, sourceCaseVersions: Object.fromEntries(sources.map(({ data }) => [data.id, data.version])), reason },
        version: caseCommandVersion(masterTag, master.data.version)
      }
    })
    if (receipt.data?.id !== masterId || !caseVersionEtag(receipt.etag, receipt.data.version)) throw new Error('Receipt liên kết sai Case; giữ identity để đối chiếu.')
    const current = await this.getCaseById(masterId)
    assertCaseReadActive(session)
    if (!current || receipt.body.reportIds.some((id: string) => !current.report_ids?.includes(id))) throw new Error('Chưa GET xác nhận liên kết; thử lại để chỉ đọc kết quả.')
    const reports = await caseReportService.read(masterId)
    assertCaseReadActive(session)
    if (receipt.body.reportIds.some((id: string) => !reports.some(report => report.reportId === id))) {
      throw new Error('Danh sách phản ánh chưa khớp kết quả liên kết. Hãy đối chiếu lại.')
    }
    receipt.complete()
    return { success: true, master: current, sourceCaseIds: Object.keys(receipt.body.sourceCaseVersions) }
  },

  /**
   * API-023: POST /api/v1/cases/{caseId}/report-splits
   * Chỉ huy trưởng (PM) tách báo cáo đã gộp ra khỏi ca chính (Candidate3 Backend)
   * Header bắt buộc: Idempotency-Key, If-Match (Quoted ETag)
   */
  async splitReport(caseId: string, reportId: string, reason = 'Tách báo cáo không trùng lặp'): Promise<{ current: TriageCase; created: TriageCase }> {
    const session = getCaseSessionKey()
    const receipt = await caseD2Command(caseId, 'report-splits', { reportId, reason: reason.trim() }, async () => {
      const current = await apiClient.get<InternalCaseDto>(`/cases/${caseId}`)
      if (!current.data.reportIds?.includes(reportId)) throw new Error('Report không thuộc Case hiện tại; chưa gửi lệnh tách.')
      if (current.data.reportIds.length < 2) throw new Error('Case phải có nhiều Report trước khi tách.')
      if (!reason.trim() || reason.trim().length > 1000) throw new Error('Cần lý do tách từ 1 đến 1.000 ký tự.')
      return { body: { reportIds: [reportId], reason: reason.trim() }, version: caseCommandVersion(current.headers?.etag, current.data.version) }
    })
    if (!receipt.data?.id || receipt.data.id === caseId || !receipt.data.reportIds?.includes(reportId) || !caseVersionEtag(receipt.etag, receipt.data.version)) throw new Error('Receipt tách thiếu Case mới/Report; giữ identity để đối chiếu.')
    const current = await this.getCaseById(caseId)
    const created = await this.getCaseById(receipt.data.id)
    assertCaseReadActive(session)
    if (!current || !created || created.project_id !== current.project_id || current.report_ids?.includes(reportId) || !created.report_ids?.includes(reportId)) throw new Error('Chưa GET xác nhận Case nguồn/Case mới; thử lại để chỉ đọc kết quả.')
    receipt.complete()
    return { current, created }
  },

  async unlinkReport(reportIdentifier: string, masterCaseId?: string): Promise<{ success: boolean }> {
    const reportId = reportIdentifier.replace(/^child-/, '')
    if (!masterCaseId || !/^[0-9a-f-]{36}$/i.test(reportId)) throw new Error('Thiếu Case ID hoặc report ID gốc để tách; không dùng mã hiển thị thay reference.')
    await this.splitReport(masterCaseId, reportId)
    return { success: true }
  },

  /**
   * Đặt lại và làm mới dữ liệu từ CSDL Backend Candidate3 (Không nạp mock data)
   */
  async resetCases(): Promise<TriageCase[]> {
    try {
      localStorage.removeItem(STORAGE_KEYS.TRIAGE_CASES)
    } catch {}
    return this.getCases()
  }
}
