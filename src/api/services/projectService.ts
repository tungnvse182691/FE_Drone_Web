import { catalogDay } from './projectCatalog'
import { readPm12, type Pm12Input } from '../pm12'
import type { QueryClient } from '@tanstack/react-query'
import type { ProjectOverviewDto } from './projectQueries'
import { readProjectServerFacts, readProjectWorkPackage, type ProjectServerFacts } from './projectServerFacts'
import { mapConcurrent } from '../../utils/mapConcurrent'
import { validWarrantyDates } from '../../utils/projectWarranty'
import { personnelService } from './personnelService'
import { apiClient } from '../client'
import { verifiedVersionEtag } from '../versionEtag'
import { STORAGE_KEYS } from './storageHelper'
import { HubProject } from '../../types/domain'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { userDirectory } from './userDirectory'
import { handoverUploadService, validateHandoverFile } from './handoverUploadService'
import type { LifecycleView } from './lifecycleRenewService'

export type { HubProject }

// Không còn dữ liệu dự án mẫu trong FE: toàn bộ lấy từ API BE
export const INITIAL_HUB_PROJECTS: HubProject[] = []

export interface ProjectCreatePayload {
  engineeringUtmSrid?: number | null
  code: string
  name: string
  primaryPmId: string
  handoverDate: string
  warrantyEndDate: string
  /** Biên bản bàn giao (PDF) — BẮT BUỘC; được tải lên staging trước khi tạo dự án. */
  handoverFile?: File | null
  onStep?: (label: string) => void
  region?: string
}



// Mapper chuẩn hóa từ Backend Candidate3 DTO sang HubProject Domain Model
interface UserLookupInfo {
  userId: string
  displayName: string
  email: string
  role: string
}

async function getUsersLookup(): Promise<Map<string, UserLookupInfo>> {
  const map = new Map<string, UserLookupInfo>()
  // Chỉ gọi /api/v1/users nếu người dùng hiện tại là SUPERVISOR (PM gọi sẽ bị 403)
  const currentUser = useAuthStore.getState().user
  if (currentUser?.role === RoleCode.SUPERVISOR) {
    const users = await personnelService.fetchStaffDirectory()
    const entries = users.map(u => ({ id: u.userId, displayName: u.displayName || '', email: u.email || '', role: u.role || '' }))
    entries.forEach(u => map.set(u.id.toLowerCase(), { userId: u.id, displayName: u.displayName, email: u.email, role: u.role }))
    userDirectory.registerUsers(entries)
  }
  return map
}

async function readProjectCatalog(signal?: AbortSignal): Promise<any[]> {
  const state = useAuthStore.getState()
  const rows: any[] = []
  const cursors = new Set<string>()
  let cursor: string | undefined
  let day: string | undefined
  let restarted = false
  while (true) {
    signal?.throwIfAborted()
    const { data } = await apiClient.get('/projects', { params: { cursor }, signal })
    signal?.throwIfAborted()
    const now = useAuthStore.getState()
    if (now.authEpoch !== state.authEpoch || now.user?.id !== state.user?.id) throw new Error('Phiên đọc dự án đã thay đổi.')
    if (!Array.isArray(data?.items)) throw new Error('Danh sách dự án trả sai contract.')
    const currentDay = catalogDay(data.asOf)
    if (day && currentDay && day !== currentDay) {
      if (restarted) throw new Error('Ngày hiệu lực thay đổi khi tải danh mục. Vui lòng thử lại.')
      restarted = true
      cursor = undefined
      day = undefined
      rows.length = 0
      cursors.clear()
      continue
    }
    day ??= currentDay
    rows.push(...data.items)
    cursor = data.nextCursor || undefined
    if (cursor && cursors.has(cursor)) throw new Error('Cursor dự án bị lặp.')
    if (cursor) cursors.add(cursor)
    if (!cursor) break
  }
  return rows
}

const projectCatalogReads = new Map<string, Promise<HubProject[]>>()
const projectDetailReads = new Map<string, Promise<HubProject | undefined>>()
const projectSession = () => {
  const { authEpoch, user } = useAuthStore.getState()
  return JSON.stringify([authEpoch, user?.id, user?.role])
}

const projectDescriptions = new Map<string, Promise<string>>()
function readProjectDescription(projectId: string, epoch: number): Promise<string> {
  const actor = useAuthStore.getState().user?.id
  const key = `${epoch}:${actor}:${projectId.toLowerCase()}`
  const existing = projectDescriptions.get(key)
  if (existing) return existing
  const current = () => {
    if (useAuthStore.getState().authEpoch !== epoch || useAuthStore.getState().user?.id !== actor) throw new Error('Phiên đã thay đổi; bỏ địa bàn dự án cũ.')
  }
  const request = (async () => {
    current()
    const data = await readProjectWorkPackage(projectId)
    current()
    if (typeof data?.projectId !== 'string' || data.projectId.toLowerCase() !== projectId.toLowerCase() ||
        !Object.prototype.hasOwnProperty.call(data, 'description') || data.description !== null && typeof data.description !== 'string') {
      throw new Error('Không xác minh được địa bàn từ đúng hồ sơ dự án.')
    }
    return data.description?.trim() || ''
  })()
  projectDescriptions.set(key, request)
  void request.finally(() => { if (projectDescriptions.get(key) === request) projectDescriptions.delete(key) }).catch(() => {})
  return request
}

export function mapBackendProjectToHub(
  item: any,
  usersMap?: Map<string, UserLookupInfo>,
  statsMap?: Map<string, { openDefects: number; repairPackages: number }>
): HubProject {
  const statusStr = (item.status || 'UNKNOWN').toUpperCase()
  let status: HubProject['status'] = 'UNKNOWN'
  let statusLabel = item.status || 'Chưa cập nhật'
  let statusColor = '#D97706'

  if (statusStr === 'CLOSED') {
    status = 'CLOSED'
    statusLabel = 'Đã đóng hồ sơ'
    statusColor = '#475569'
  } else if (statusStr === 'PLANNING') {
    statusLabel = 'Đang lập kế hoạch'
  } else if (statusStr === 'ACTIVE') {
    status = 'ACTIVE'; statusLabel = 'Đang hoạt động'; statusColor = '#1B5E20'
  } else if (statusStr === 'RESTRICTED' || statusStr === 'SUSPENDED') {
    status = 'RESTRICTED'
    statusLabel = 'Tạm dừng vận hành'
    statusColor = '#D97706'
  }

  const projId = item.projectId || item.id || ''
  const projCode = item.projectCode || item.code || ''

  const pmUserId = item.primaryProjectManagerUserId ? String(item.primaryProjectManagerUserId).toLowerCase() : ''
  let pmName = item.primaryProjectManagerName || ''
  let pmEmail = ''

  if (usersMap && pmUserId) {
    const match = usersMap.get(pmUserId)
    if (match) { pmName = match.displayName || pmName; pmEmail = match.email || '' }
  }

  if (!pmName) {
    pmName = pmUserId ? 'Chưa cập nhật' : 'Chưa cập nhật'
  }


  // Tính toán thời gian bảo hành thực tế dựa trên handoverDate và warrantyEndDate
  const now = new Date()
  const handoverStr = item.handoverDate || ''
  const warrantyEndStr = item.warrantyEndDate || ''

  const warrantyDataMissing = !validWarrantyDates(handoverStr, warrantyEndStr)
  const handover = handoverStr ? new Date(handoverStr) : now
  const warrantyEnd = warrantyEndStr ? new Date(warrantyEndStr) : now

  // Số ngày còn lại đến hết hạn bảo hành
  const diffTimeToEnd = warrantyEnd.getTime() - now.getTime()
  let daysRemaining = Math.max(0, Math.ceil(diffTimeToEnd / (1000 * 60 * 60 * 24)))

  // % thời gian đã trôi qua kể từ ngày bàn giao đến ngày hết hạn
  const totalDuration = warrantyEnd.getTime() - handover.getTime()
  const passedDuration = now.getTime() - handover.getTime()
  let warrantyPassedPercent = 0
  if (totalDuration > 0) {
    warrantyPassedPercent = Math.min(100, Math.max(0, Math.round((passedDuration / totalDuration) * 100)))
  }

  if (warrantyDataMissing) {
    warrantyPassedPercent = Number.NaN
    daysRemaining = Number.NaN
  } else if (totalDuration === 0 && passedDuration >= 0) {
    warrantyPassedPercent = 100
  }
  const region = item.region || item.location || item.description || ''
  const location_detail = item.locationDetail || item.location_detail || ''

  const project: HubProject = {
    id: projId,
    code: item.projectCode || item.code || 'Chưa cập nhật',
    name: item.name || 'Chưa cập nhật',
    region,
    location_detail,
    start_km: undefined,
    end_km: undefined,
    stationing_text: 'Chưa thiết lập tim tuyến',
    status,
    status_label: statusLabel,
    status_color: statusColor,
    pm_name: pmName,
    pm_email: pmEmail,
    pm_user_id: item.primaryProjectManagerUserId,
    pm_role_badge: pmUserId ? 'PM Chính' : '',
    warranty_data_missing: warrantyDataMissing,
    warranty_passed_percent: warrantyPassedPercent,
    days_remaining: daysRemaining,
    length_km: undefined,
    open_defects: statsMap && projId && statsMap.get(projId.toLowerCase()) ? statsMap.get(projId.toLowerCase())!.openDefects : Number.NaN,
    repair_packages: statsMap && projId && statsMap.get(projId.toLowerCase()) ? statsMap.get(projId.toLowerCase())!.repairPackages : Number.NaN,
    image_url: '',
    is_assigned: !!pmUserId,
    is_restricted_for_pm: false,
    kml_status: 'Chưa có tim tuyến',
    handover_date: item.handoverDate,
    warranty_end_date: item.warrantyEndDate,
    handover_file_ids: item.handoverFileIds || []
  }

  return project
}

// Bộ nhớ đệm danh sách dự án đọc từ BE (không có dữ liệu khởi tạo cứng)
let projectStore: HubProject[] = []

useAuthStore.subscribe((state, previous) => {
  if (state.authEpoch !== previous.authEpoch) {
    projectStore = []
    sessionStorage.removeItem('roadguard_project_store')
    localStorage.removeItem(STORAGE_KEYS.PROJECTS)
  }
})

// Persist only command identity/body/receipt, scoped by the authoritative actor.
// No token/CSRF/cookie is stored. Full reload must not mint another unknown command.
let projectCreateCommand: { epoch: unknown; fingerprint: string; key: string; body: any; busy: boolean; receipt?: any; staged?: { fileId: string; etag: string }; fileKey?: string } | null = null
const projectJournalKey = (actor: string) => `rg_pending_project_create_${actor}`
function saveProjectCommand(actor: string, command: typeof projectCreateCommand): void {
  if (command) sessionStorage.setItem(projectJournalKey(actor), JSON.stringify({ fingerprint: command.fingerprint, key: command.key, body: command.body, receipt: command.receipt, staged: command.staged, fileKey: command.fileKey }))
  else sessionStorage.removeItem(projectJournalKey(actor))
}
useAuthStore.subscribe((state, previous) => {
  if (state.authEpoch !== previous.authEpoch || state.user?.id !== previous.user?.id) projectCreateCommand = null
})

export interface ProjectClosureView extends LifecycleView {
  operationalClosureEligibility: string
  obligationInventory: string
  missingReasons: string[]
  outstandingMandatoryObligationIds: string[]
  warrantyRecorded: boolean
  acceptsNewReports: boolean
}
interface ProjectClosureCommand {
  key: string
  body: { reason: string; evidenceFileIds: string[] }
  version: string
  fingerprint: string
  receipt?: ProjectClosureView
}
const closureWrites = new Set<string>()
const closureJournalKey = (actorId: string, projectId: string) => `rg_project_closure_${actorId}_${projectId}`
const closureRejections = ['concurrency_conflict', 'obligation_inventory_incomplete', 'mandatory_obligations_unresolved'] as const

export const PROJECT_CLOSURE_REASON_MAX_LENGTH = 2000
export const PROJECT_CLOSURE_READ_ERROR = 'Chưa tải được thông tin hồ sơ. Vui lòng thử lại.'

export function projectClosureReasonError(reason: string): string | undefined {
  if (!reason.trim()) return 'Vui lòng nhập lý do đóng vận hành.'
  if (reason.length > PROJECT_CLOSURE_REASON_MAX_LENGTH) return 'Lý do đóng vận hành không được vượt quá 2000 ký tự.'
}

function readClosureCommand(storageKey: string): ProjectClosureCommand | null {
  const saved = sessionStorage.getItem(storageKey)
  if (!saved) return null
  const command: ProjectClosureCommand = JSON.parse(saved)
  if (!command?.key || typeof command.body?.reason !== 'string' || !Array.isArray(command.body.evidenceFileIds) ||
      !/^"[0-9a-f]{64}"$/.test(command.version) ||
      command.fingerprint !== JSON.stringify({ body: command.body, version: command.version })) {
    throw new Error('Không đọc được yêu cầu đóng vận hành đang chờ đối chiếu.')
  }
  return command
}

export function projectClosureRejection(error: unknown) {
  const response = (error as { response?: { status?: number; data?: { code?: string } } } | null)?.response
  if (response?.status === 409) return closureRejections.find(code => code === response.data?.code)
}

// Gộp các lần gọi fetchProjects đồng thời (StrictMode, nhiều component cùng mount) thành 1 lượt đọc N+1; xóa khi đã ghi dự án để không trả danh sách cũ.
let projectsInFlight: { epoch: unknown; promise: Promise<HubProject[]> } | null = null

export const projectService = {
  pendingProjectCreate() {
    const state = useAuthStore.getState()
    if (!projectCreateCommand && state.user?.id) {
      const saved = sessionStorage.getItem(projectJournalKey(state.user.id))
      if (saved) {
        const journal = JSON.parse(saved)
        if (!journal.key || !journal.body || journal.fingerprint !== JSON.stringify({ body: (({ handoverFileIds, ...rest }: any) => rest)(journal.body), fileKey: journal.fileKey || '' })) throw new Error('Bản ghi yêu cầu tạo dự án không hợp lệ; cần đối chiếu trước khi tạo mới.')
        projectCreateCommand = { ...journal, epoch: state.authEpoch, busy: false }
      }
    }
    return projectCreateCommand ? { body: { ...projectCreateCommand.body }, busy: projectCreateCommand.busy, hasReceipt: !!projectCreateCommand.receipt } : null
  },
  /**
   * API-049: GET /projects
   * Lấy danh sách dự án thật từ Backend Candidate3 Docker theo phân quyền (PM / Supervisor)
   */
  fetchProjects(): Promise<HubProject[]> {
    const epoch = useAuthStore.getState().authEpoch
    if (projectsInFlight && projectsInFlight.epoch === epoch) return projectsInFlight.promise
    const promise: Promise<HubProject[]> = projectService.fetchProjectsUncached().finally(() => { if (projectsInFlight?.promise === promise) projectsInFlight = null })
    projectsInFlight = { epoch, promise }
    return promise
  },
  fetchProjectCatalog(signal?: AbortSignal): Promise<HubProject[]> {
    const read = () => readProjectCatalog(signal).then(rows => rows.map(item => mapBackendProjectToHub(item)))
    if (signal) return read()
    const scope = projectSession()
    const held = projectCatalogReads.get(scope)
    if (held) return held
    const request = read().finally(() => projectCatalogReads.delete(scope))
    projectCatalogReads.set(scope, request)
    return request
  },
  async fetchProjectsUncached(projectKey?: string, signal?: AbortSignal, source?: {
    catalog: readonly HubProject[]
    overviews: Record<string, ProjectOverviewDto>
    client: QueryClient
    queryKey: readonly unknown[]
  }): Promise<HubProject[]> {
    const scope = projectSession()
    const assertCurrent = () => {
      signal?.throwIfAborted()
      if (projectSession() !== scope) throw new Error('Phiên đã thay đổi; bỏ danh sách dự án cũ.')
    }
    {
      try {
        const catalog: readonly any[] = source ? source.catalog : await readProjectCatalog(signal)
        assertCurrent()
        const rawItems = projectKey === undefined ? catalog : catalog.filter(item =>
          (item.projectId || item.id) === projectKey || (item.projectCode || item.code) === projectKey)
        if (!rawItems.length && projectKey !== undefined) return []
        let directoryError = ''
        // Independent resources survive an abandoned list observer once started; identity
        // changes clear the scoped QueryClient and cancel these reads.
        const users = (source
          ? source.client.fetchQuery({ queryKey: [...source.queryKey, 'directory'], queryFn: getUsersLookup, staleTime: 60_000 })
          : getUsersLookup()).catch(() => {
          directoryError = 'Chưa tải được thông tin danh bạ nhân sự.'
          return new Map<string, UserLookupInfo>()
        })

        const currentUser = useAuthStore.getState().user
        const isPM = currentUser?.role === RoleCode.PROJECT_MANAGER
        const statsErrors = new Map<string, string>()
        const descriptions = new Map<string, string>()
        const descriptionErrors = new Map<string, string>()
        const serverFacts = new Map<string, ProjectServerFacts>()
        const factErrors = new Map<string, string>()
        // BE bản mới: GET /projects/overviews gộp địa bàn (locality), số lỗi mở (OpenDefectMetric), chiều dài, bảo hành cho nhiều dự án.
        const overviews = new Map<string, any>(Object.entries(source?.overviews ?? {}).map(([id, value]) => [id.toLowerCase(), value]))
        const allIds = [...new Set(rawItems.map(item => String(item.projectId || item.id)))]
        for (let i = 0; !source && i < allIds.length; i += 100) {
          assertCurrent()
          try {
            const { data } = await apiClient.get('/projects/overviews', { params: { ids: allIds.slice(i, i + 100) }, paramsSerializer: { indexes: null }, signal })
            if (Array.isArray(data)) for (const o of data) if (o?.projectId) overviews.set(String(o.projectId).toLowerCase(), o)
          } catch (e: any) { console.warn('Không đọc được /projects/overviews:', e?.response?.status, e?.response?.data?.code) }
        }
        const factsRead = mapConcurrent(allIds, 4, async id => {
          assertCurrent()
          try {
            const facts = source
              ? await source.client.fetchQuery({
                  queryKey: [...source.queryKey, 'facts', id],
                  queryFn: ({ signal: resourceSignal }) => readProjectServerFacts(id, resourceSignal),
                  staleTime: 60_000,
                })
              : await readProjectServerFacts(id, signal)
            assertCurrent()
            serverFacts.set(id.toLowerCase(), facts)
            const locality = overviews.get(id.toLowerCase())?.locality
            descriptions.set(id.toLowerCase(), typeof locality === 'string' && locality.trim() ? locality.trim() : facts.description)
            if (facts.descriptionError) descriptionErrors.set(id.toLowerCase(), facts.descriptionError)
          } catch (error: any) {
            const message = `Chưa tải được địa bàn/hồ sơ server: ${error?.response?.status || ''} ${error?.response?.data?.code || error.message}`
            factErrors.set(id.toLowerCase(), message); descriptionErrors.set(id.toLowerCase(), message)
          }
        })
        const statsMap = new Map<string, { openDefects: number; repairPackages: number }>()
        // The list statistics and project facts both depend on the catalog and overview.
        const statsRead = mapConcurrent(rawItems, 4, async item => {
            assertCurrent()
            const pId = item.projectId || item.id
            if (!pId) return
            const metric = overviews.get(String(pId).toLowerCase())?.openDefects
            const available = metric?.availability === 'AVAILABLE' && Number.isFinite(metric.value)
            const readStats = async (resourceSignal?: AbortSignal) => {
            const [defects, packages] = await Promise.allSettled([
              available ? null : apiClient.get<any>(`/projects/${pId}/${isPM ? 'defects' : 'defect-statistics'}`, { signal: resourceSignal }),
              apiClient.get<any>(`/projects/${pId}/repair-packages`, { signal: resourceSignal })
            ])
            resourceSignal?.throwIfAborted()
            let openDefects = Number.NaN
            let repairPackages = Number.NaN
            const errors: string[] = []
            if (available) openDefects = metric.value
            else if (defects.status === 'fulfilled' && defects.value) {
              const page = defects.value.data
              if (isPM && Array.isArray(page?.items) && !page.nextCursor) {
                openDefects = page.items.filter((d: any) => !['RESOLVED', 'CLOSED', 'PASSED'].includes((d.status || d.verificationStatus || '').toUpperCase())).length
              } else if (!isPM && typeof page?.statistics?.openDefectsCount === 'number') {
                openDefects = page.statistics.openDefectsCount
              }
            }
            // Giám sát: BE defect-statistics không có "số lỗi mở" (chỉ projectDistinctDefects…) nên để trống, không coi là lỗi tải.
            const supStatsOk = !isPM && defects.status === 'fulfilled' && !!defects.value?.data?.statistics
            if (!Number.isFinite(openDefects) && !supStatsOk) errors.push('Chưa tải đầy đủ số lỗi mở.')
            if (packages.status === 'fulfilled' && Array.isArray(packages.value.data?.items) && !packages.value.data.nextCursor) {
              repairPackages = packages.value.data.items.length
            }
            if (!Number.isFinite(repairPackages)) errors.push('Chưa tải đầy đủ số gói sửa.')
            return { openDefects, repairPackages, errors }
            }
            const stats = source
              ? await source.client.fetchQuery({
                  queryKey: [...source.queryKey, 'stats', pId, available, metric?.value ?? null],
                  queryFn: ({ signal: resourceSignal }) => readStats(resourceSignal),
                  staleTime: 60_000,
                })
              : await readStats(signal)
            assertCurrent()
            statsMap.set(pId.toLowerCase(), { openDefects: stats.openDefects, repairPackages: stats.repairPackages })
            if (stats.errors.length) statsErrors.set(pId.toLowerCase(), stats.errors.join(' '))
        })

        await Promise.all([factsRead, statsRead])
        const usersMap = await users
        const mapped = rawItems.map((item) => {
          const id = (item.projectId || item.id).toLowerCase()
          const stats = statsMap.get(id)
          const base = source ? item as HubProject : mapBackendProjectToHub(item, usersMap, statsMap)
          const userLookup = base.pm_user_id ? usersMap.get(base.pm_user_id.toLowerCase()) : undefined
          const project = source ? {
            ...base, pm_email: userLookup?.email || base.pm_email,
            open_defects: stats?.openDefects ?? Number.NaN,
            repair_packages: stats?.repairPackages ?? Number.NaN,
          } : base
          const facts = serverFacts.get(id), readError = factErrors.get(id)
          return { ...project, engineering_utm_srid: overviews.get(id)?.engineeringUtmSrid ?? null, server_data_loaded: true, server_facts: facts,
            region: descriptionErrors.has(id) ? 'Chưa tải được địa bàn' : descriptions.get(id)!, location_detail: '',
            length_km: facts?.lengthKm, stationing_text: readError ? 'Không tải được dữ liệu tim tuyến' : facts!.stationing,
            kml_status: readError ? 'Không tải được dữ liệu tim tuyến' : facts!.geometryLabel,
            geometry_read_error: readError || facts?.geometryError || facts?.submissionError,
            warranty_read_error: readError || facts?.warrantyError, warranty_message: facts?.warrantyMessage,
            handover_date: facts?.handoverDate, warranty_start_date: facts?.warrantyStartDate, warranty_end_date: facts?.warrantyEndDate,
            warranty_data_missing: !facts?.warrantyStartDate || !facts?.warrantyEndDate,
            warranty_passed_percent: facts?.warrantyPercent ?? Number.NaN, days_remaining: facts?.daysRemaining ?? Number.NaN,
            is_assigned: !facts?.primaryError && !!facts?.primary,
            pm_name: facts?.primaryError ? 'Không tải được PM chính' : facts?.primary?.displayName || (facts?.primary ? 'Chưa có tên PM chính' : 'Chưa phân công PM chính'),
            pm_user_id: facts?.primary?.userId, pm_role_badge: facts?.primary ? 'PM Chính' : '',
            stats_error: [directoryError, statsErrors.get(id), descriptionErrors.get(id), facts?.primaryError].filter(Boolean).join('; ') }
        })
        assertCurrent()
        if (projectKey === undefined) projectStore = mapped
        return mapped
      } catch (err: any) {
        if (signal?.aborted || err?.response?.status === 401 || err?.response?.status === 403 || err?.response?.status === 404) throw err
        const detailMsg =
          err?.response?.data?.detail ||
          err?.response?.data?.title ||
          err?.message ||
          'Lỗi kết nối tới máy chủ khi tải danh sách dự án.'
        console.error('❌ [CANDIDATE3 BE] Lỗi tải /projects từ Backend:', detailMsg, err?.response?.data)
        // Ném lỗi trực tiếp để UI hiển thị thông báo lỗi, dứt khoát không nuốt lỗi hay fallback về mock
        throw new Error(detailMsg)
      }
    }

  },

  /**
   * Accessor đồng bộ lấy danh sách dự án kèm thông tin tim tuyến
   */
  getProjects(): HubProject[] {
    return JSON.parse(JSON.stringify(projectStore))
  },

  /**
   * GET /projects/:id hoặc lấy chi tiết kèm thành viên / lifecycle
   */
  fetchProjectById(id: string, signal?: AbortSignal): Promise<HubProject | undefined> {
    if (signal) return this.fetchProjectsUncached(id, signal).then(rows => rows[0])
    const scope = JSON.stringify([projectSession(), id])
    const held = projectDetailReads.get(scope)
    if (held) return held
    const request = this.fetchProjectsUncached(id).then(rows => rows[0]).finally(() => projectDetailReads.delete(scope))
    projectDetailReads.set(scope, request)
    return request
  },

  async searchProjectCatalog(
    filters: Pick<Pm12Input<'ReadProjects'>, 'search' | 'status'>,
    signal?: AbortSignal,
  ): Promise<HubProject[]> {
    const rows: HubProject[] = []
    const ids = new Set<string>()
    const cursors = new Set<string>()
    let cursor: string | undefined
    let day: string | undefined
    let restarted = false
    while (true) {
      const page = await readPm12('ReadProjects', { ...filters, sort: 'name', limit: 100, cursor }, signal)
      const currentDay = catalogDay(page.asOf)
      if (day && currentDay && day !== currentDay) {
        if (restarted) throw new Error('Ngày hiệu lực thay đổi khi tải danh mục. Vui lòng thử lại.')
        restarted = true
        cursor = undefined
        day = undefined
        rows.length = 0
        cursors.clear()
        ids.clear()
        continue
      }
      day ??= currentDay
      for (const item of page.items ?? []) {
        const id = item.projectId?.toLowerCase()
        if (!id || ids.has(id)) throw new Error('Danh mục dự án thiếu hoặc trùng định danh.')
        ids.add(id)
        rows.push(mapBackendProjectToHub(item))
      }
      cursor = page.nextCursor ?? undefined
      if (cursor && cursors.has(cursor)) throw new Error('Cursor dự án bị lặp.')
      if (cursor) cursors.add(cursor)
      if (!cursor) break
    }
    return rows
  },

  async readAddedProjectMember(projectId: string, userId: string, role?: 'CREW' | 'OPERATOR') {
    const page = await readPm12('ListOperationsProjectMembers', { projectId, role, search: userId })
    return page.items?.find(item => item.userId === userId && !!item.membershipId && item.status === 'ACTIVE' &&
      (role ? item.role === role : item.role === 'CREW' || item.role === 'OPERATOR'))
  },

  /**
   * API-112: Lấy danh sách thành viên dự án (GET /projects/{projectId}/members)
   */
  async fetchProjectMembers(projectId: string, includeHistory = false, signal?: AbortSignal): Promise<any[]> {
    const epoch = useAuthStore.getState().authEpoch
    const items: any[] = []
    const cursors = new Set<string>()
    let cursor: string | undefined
    do {
      const res = await apiClient.get(`/projects/${projectId}/members`, { params: { limit: 100, includeHistory: includeHistory && useAuthStore.getState().user?.role === RoleCode.SUPERVISOR, cursor }, signal })
      if (useAuthStore.getState().authEpoch !== epoch) throw new Error('Phiên đã thay đổi; bỏ dữ liệu thành viên cũ.')
      if (!Array.isArray(res.data?.items)) throw new Error('Danh sách thành viên trả sai contract.')
      items.push(...res.data.items)
      cursor = res.data.nextCursor || undefined
      if (cursor && cursors.has(cursor)) throw new Error('Cursor thành viên bị lặp.')
      if (cursor) cursors.add(cursor)
    } while (cursor)
    return items
  },

  /** GET /projects/{p}/member-contacts — liên hệ HIỆN HÀNH (email, SĐT, đơn vị) của thành viên còn hiệu lực; PM/Sup; null = chưa nhập. */
  async fetchMemberContacts(projectId: string, signal?: AbortSignal): Promise<Array<{ membershipId: string; userId: string; displayName?: string | null; role?: string | null; email?: string | null; phoneNumber?: string | null; phoneNumberConfirmed?: boolean; organization?: string | null }>> {
    const epoch = useAuthStore.getState().authEpoch
    const items: any[] = []
    const seen = new Set<string>()
    let cursor: string | undefined
    do {
      const res = await apiClient.get(`/projects/${projectId}/member-contacts`, { params: { limit: 100, cursor }, signal })
      if (useAuthStore.getState().authEpoch !== epoch) throw new Error('Phiên đã thay đổi; bỏ danh bạ liên hệ cũ.')
      if (!Array.isArray(res.data?.items)) throw new Error('Danh bạ liên hệ dự án trả sai contract.')
      items.push(...res.data.items)
      cursor = res.data.nextCursor || undefined
      if (cursor && seen.has(cursor)) throw new Error('Cursor danh bạ liên hệ bị lặp.')
      if (cursor) seen.add(cursor)
    } while (cursor)
    return items
  },



  /**
   * API-050: POST /projects (Chỉ Supervisor có quyền - FR-04, BR-01, DA01)
   * Header: Idempotency-Key
   */
  async createProject(payload: ProjectCreatePayload, replay = false): Promise<HubProject> {
    {
      this.pendingProjectCreate()
      const epoch = useAuthStore.getState().authEpoch
      const actor = useAuthStore.getState().user?.id
      if (!actor) throw new Error('Chưa xác định được phiên tạo dự án.')
      if (useAuthStore.getState().user?.role !== RoleCode.SUPERVISOR) throw new Error('Chỉ Giám sát được tạo dự án.')
      const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
      if (!payload.code.trim() || payload.code.trim().length > 50 || !payload.name.trim() || payload.name.trim().length > 255 ||
          !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(payload.primaryPmId) ||
          !validDate(payload.handoverDate) || !validDate(payload.warrantyEndDate) || payload.warrantyEndDate < payload.handoverDate) {
        throw new Error('Kiểm tra mã/tên dự án, PM và ngày bảo hành không trước ngày bàn giao.')
      }
      if ((!replay || !projectCreateCommand) && ![32648, 32649].includes(payload.engineeringUtmSrid!)) throw new Error('engineeringUtmSrid: bắt buộc chọn CRS kỹ thuật theo hồ sơ tọa độ (EPSG:32648 hoặc EPSG:32649).')
      const body = { ...(payload.engineeringUtmSrid != null ? { engineeringUtmSrid: payload.engineeringUtmSrid } : {}), name: payload.name.trim(), code: payload.code.trim().toUpperCase(), description: payload.region?.trim() || '',
        primaryPmId: payload.primaryPmId, handoverDate: payload.handoverDate, warrantyEndDate: payload.warrantyEndDate }
      const handoverFile = payload.handoverFile
      const fileKey = handoverFile ? `${handoverFile.name}|${handoverFile.size}|${handoverFile.lastModified}` : ''
      if (!projectCreateCommand) { const problem = validateHandoverFile(handoverFile); if (problem) throw new Error(problem) }
      const fingerprint = JSON.stringify({ body, fileKey })
      if (projectCreateCommand && (projectCreateCommand.busy || !replay || fingerprint !== projectCreateCommand.fingerprint)) {
        throw new Error('Yêu cầu trước chưa rõ kết quả. Chỉ gửi lại cùng nội dung và khóa đã giữ; không tạo ý định mới.')
      }
      let staged = projectCreateCommand?.staged
      if (!projectCreateCommand) staged = await handoverUploadService.stage(handoverFile!, payload.onStep)
      if (useAuthStore.getState().authEpoch !== epoch) throw new Error('Phiên đã thay đổi; bỏ kết quả tạo dự án cũ.')
      const command = projectCreateCommand || { epoch, fingerprint, key: crypto.randomUUID(), body: { ...body, handoverFileIds: [staged!.fileId] }, staged, fileKey, busy: false }
      projectCreateCommand = command
      command.busy = true
      const current = () => useAuthStore.getState().authEpoch === epoch && useAuthStore.getState().user?.id === actor
      try {
        saveProjectCommand(actor, command)
        if (!command.receipt) {
          const response = await apiClient.post('/projects', command.body, { headers: { 'Idempotency-Key': command.key, 'If-Match': command.staged!.etag } })
          if (!current()) throw new Error('Phiên đã thay đổi; bỏ kết quả tạo dự án cũ.')
          if (response.status !== 201 || !(response.data.projectId || response.data.id)) throw new Error('Phản hồi tạo dự án không đúng contract201; cần đối chiếu kết quả.')
          command.receipt = response.data
          projectsInFlight = null
          saveProjectCommand(actor, command)
        }
        const createdId = command.receipt.projectId || command.receipt.id
        let cursor: string | undefined
        const seen = new Set<string>()
        let readBack: any
        do {
          const response = await apiClient.get('/projects', { params: { cursor } })
          if (!current()) throw new Error('Phiên đã thay đổi; bỏ kết quả dự án cũ.')
          if (!Array.isArray(response.data?.items)) throw new Error('Danh sách đọc lại dự án trả sai contract.')
          readBack = response.data.items.find((item: any) => (item.projectId || item.id) === createdId)
          cursor = response.data.nextCursor || undefined
          if (cursor && seen.has(cursor)) throw new Error('Cursor dự án bị lặp khi đọc lại kết quả.')
          if (cursor) seen.add(cursor)
        } while (!readBack && cursor)
        if (!readBack) throw new Error('Đã nhận201 nhưng chưa đọc lại được dự án từ danh sách server. Hãy đối chiếu cùng yêu cầu.')
        if (command.body.engineeringUtmSrid != null) {
          const context = (await apiClient.get(`/projects/${createdId}/work-package`)).data
          if (!current()) throw new Error('Phiên đã thay đổi; bỏ context dự án cũ.')
          if (context?.projectId !== createdId || context.engineeringUtmSrid !== command.body.engineeringUtmSrid) throw new Error('Đã tạo dự án nhưng CRS GET chưa khớp lựa chọn. Chỉ đọc lại kết quả, không tạo lại.')
        }
        const description = await readProjectDescription(createdId, epoch)
        if (!current()) throw new Error('Phiên đã thay đổi; bỏ kết quả dự án cũ.')
        const createdHub = { ...mapBackendProjectToHub(readBack), region: description, location_detail: '' }
        // BE chỉ trả PM chính trong danh sách khi membership đã hiệu lực (ValidFrom = ngày bàn giao). Ngày bàn giao ở tương lai => PM null là bình thường;
        // khi đó đối chiếu PM bằng receipt 201 (BE trả lại primaryProjectManagerUserId đã lưu).
        const pmNotEffectiveYet = !createdHub.pm_user_id && command.body.handoverDate > new Date().toISOString().slice(0, 10) &&
          String(command.receipt.primaryProjectManagerUserId || command.receipt.primaryPmId || '').toLowerCase() === command.body.primaryPmId.toLowerCase()
        if (!pmNotEffectiveYet && createdHub.pm_user_id?.toLowerCase() !== command.body.primaryPmId.toLowerCase()) throw new Error('Đã tạo dự án nhưng phân công PM đọc lại chưa khớp. Chỉ đọc lại kết quả, không tạo mới.')
        if (projectCreateCommand === command) { projectCreateCommand = null; saveProjectCommand(actor, null) }
        return createdHub
      } catch (err: any) {
        console.error('❌ [CANDIDATE3 BE] Lỗi tạo dự án:', err?.response?.data || err?.message)

        const status = err?.response?.status
        const data = err?.response?.data
        const code = data?.code
        if (current() && projectCreateCommand === command && !command.receipt && status >= 400 && status < 500 && code !== 'duplicate_request') { projectCreateCommand = null; saveProjectCommand(actor, null) }
        const detail = data?.detail
        const errors = data?.errors
        const inputCode = payload.code?.trim().toUpperCase() || ''

        let friendlyMessage = ''

        // 1. Xử lý lỗi 409 Conflict (Trùng mã dự án hoặc trùng yêu cầu)
        if (code === 'project_code_conflict') {
          friendlyMessage = `Mã dự án "${inputCode}" đã tồn tại trong cơ sở dữ liệu! Vui lòng chọn một mã dự án khác chưa từng sử dụng.`
        } else if (code === 'duplicate_request') {
          friendlyMessage = 'Yêu cầu trùng lặp (duplicate_request). Hãy đối chiếu kết quả trước khi gửi lệnh mới.'
        }
        // 2. Xử lý lỗi 400 Bad Request (Sai định dạng dữ liệu)
        else if (status === 400 || code === 'validation_error') {
          if (errors && typeof errors === 'object') {
            const errorList: string[] = []
            for (const [field, messages] of Object.entries(errors)) {
              const msgArr = Array.isArray(messages) ? messages : [messages]
              const fieldLower = field.toLowerCase()
              let fieldNameVi = field
              if (fieldLower.includes('code')) fieldNameVi = 'Mã dự án'
              else if (fieldLower.includes('name')) fieldNameVi = 'Tên dự án'
              else if (fieldLower.includes('pm') || fieldLower.includes('primarypmid')) fieldNameVi = 'Chỉ huy trưởng (PM)'
              else if (fieldLower.includes('handoverdate')) fieldNameVi = 'Ngày bàn giao'
              else if (fieldLower.includes('warrantyenddate')) fieldNameVi = 'Ngày hết hạn bảo hành'

              errorList.push(`${fieldNameVi}: ${msgArr.join(', ')}`)
            }
            if (errorList.length > 0) {
              friendlyMessage = `Dữ liệu không hợp lệ: ${errorList.join('; ')}`
            }
          }
          if (!friendlyMessage) {
            if (detail && detail.toLowerCase().includes('code')) {
              friendlyMessage = `Mã dự án "${inputCode}" không đúng định dạng quy định (tối đa 50 ký tự, in hoa, số và gạch ngang).`
            } else {
              friendlyMessage = detail || 'Thông tin dự án nhập vào không đúng định dạng hoặc thiếu trường bắt buộc.'
            }
          }
        }
        // 3a. Biên bản bàn giao bắt buộc (BE bản mới)
        else if (status === 428 || code === 'handover_required') {
          friendlyMessage = 'Thiếu biên bản bàn giao hoặc ETag của phiên tải (handover_required). Chọn lại tệp PDF và gửi lại.'
        } else if (code === 'handover_file_not_ready') {
          friendlyMessage = 'Biên bản bàn giao chưa xác minh xong, đã lỗi hoặc đã hết hạn (handover_file_not_ready). Chọn lại tệp PDF.'
        }
        // 3. Xử lý lỗi 404 Not Found (Không tìm thấy PM hoặc tệp bàn giao)
        else if (status === 404) {
          if (code === 'project_primary_pm_not_found') {
            friendlyMessage = 'Không tìm thấy tài khoản Chỉ huy trưởng (PM) được chỉ định trong CSDL.'
          } else if (code === 'project_handover_file_not_found') {
            friendlyMessage = 'Tệp biên bản bàn giao không hợp lệ: sai chủ sở hữu, sai loại tệp, sai phạm vi hoặc đã được dùng cho dự án khác. Chọn lại tệp PDF.'
          } else {
            friendlyMessage = detail || 'Không tìm thấy tài nguyên yêu cầu trên Backend.'
          }
        }
        // 4. Xử lý lỗi 403 Forbidden (Không có quyền)
        else if (code === 'csrf_failed') {
          friendlyMessage = 'CSRF không hợp lệ. Hãy kiểm tra lại phiên Web trước khi tạo dự án.'
        } else if (status === 403 || code === 'access_forbidden') {
          friendlyMessage = 'Bạn không có quyền khởi tạo dự án. Chức năng này chỉ dành cho tài khoản Giám sát (Supervisor).'
        }
        // 5. Xử lý lỗi 401 Unauthorized
        else if (status === 401 || code === 'auth_unauthorized') {
          friendlyMessage = 'Phiên làm việc đã hết hạn. Vui lòng tải lại trang hoặc đăng nhập lại.'
        }
        // 6. Các lỗi còn lại
        else {
          friendlyMessage = detail || data?.title || err?.message || 'Không thể tạo dự án mới trên Backend.'
        }

        if (command.receipt) friendlyMessage = `Dự án đã được tạo; chưa đọc lại đầy đủ kết quả. Không tạo lại. ${friendlyMessage}`
        throw Object.assign(new Error(friendlyMessage), { response: err?.response, cause: err, code, input: payload })
      } finally {
        command.busy = false
      }
    }
  },

  /**
   * API-109/110: Đọc vòng đời và ghi nhận đóng vận hành (Supervisor).
   * Endpoint chuẩn: POST /api/v1/projects/{projectId}/lifecycle/operational-closures
   * Payload: LD06LifecycleInputDto { reason, evidenceFileIds }
   * Header: Idempotency-Key, If-Match
   */
  async readProjectClosure(projectId: string, signal?: AbortSignal): Promise<{ data: ProjectClosureView; etag: string }> {
    const { data, headers } = await apiClient.get<ProjectClosureView>(`/projects/${projectId}/lifecycle`, { signal, headers: { 'Cache-Control': 'no-cache' } })
    const etag = verifiedVersionEtag(headers?.etag, data?.version)
    if (data?.projectId !== projectId || !etag || !/^"[0-9a-f]{64}"$/.test(etag)) {
      throw new Error(PROJECT_CLOSURE_READ_ERROR)
    }
    if (typeof data.operationalClosure !== 'string' || typeof data.operationalClosureEligibility !== 'string' ||
        typeof data.obligationInventory !== 'string' || typeof data.warrantyRecorded !== 'boolean' ||
        typeof data.acceptsNewReports !== 'boolean' || !Array.isArray(data.history) ||
        !Array.isArray(data.missingReasons) || !data.missingReasons.every(reason => typeof reason === 'string' && reason) ||
        !Array.isArray(data.outstandingMandatoryObligationIds) ||
        !data.outstandingMandatoryObligationIds.every(id => typeof id === 'string' && id)) {
      throw new Error('Hồ sơ vòng đời dự án thiếu thông tin cần thiết.')
    }
    return { data, etag }
  },

  pendingProjectClosure(projectId: string) {
    const actor = useAuthStore.getState().user
    if (actor?.role !== RoleCode.SUPERVISOR) return null
    const command = readClosureCommand(closureJournalKey(actor.id, projectId))
    return command ? { reason: command.body.reason, hasReceipt: !!command.receipt } : null
  },

  async closeProject(projectId: string, payload?: { reason: string; version: string }): Promise<ProjectClosureView> {
    const state = useAuthStore.getState(), actor = state.user, epoch = state.authEpoch
    if (actor?.role !== RoleCode.SUPERVISOR) throw new Error('Chỉ Giám sát được đóng vận hành dự án.')
    const key = closureJournalKey(actor.id, projectId)
    let command = readClosureCommand(key)
    if (payload) {
      const reasonError = projectClosureReasonError(payload.reason)
      if (reasonError) throw new Error(reasonError)
      if (!/^"[0-9a-f]{64}"$/.test(payload.version)) throw new Error(PROJECT_CLOSURE_READ_ERROR)
      const body = { reason: payload.reason.trim(), evidenceFileIds: [] }
      const fingerprint = JSON.stringify({ body, version: payload.version })
      if (command && command.fingerprint !== fingerprint) throw new Error('Yêu cầu đóng trước chưa được đối chiếu. Không đổi nội dung hoặc phiên bản để gửi lại.')
      command ??= { key: crypto.randomUUID(), body, version: payload.version, fingerprint }
    }
    if (!command) throw new Error('Không có yêu cầu đóng vận hành đang chờ đối chiếu.')
    if (closureWrites.has(key)) throw new Error('Đang gửi yêu cầu đóng dự án.')
    const current = () => { if (useAuthStore.getState().authEpoch !== epoch || useAuthStore.getState().user?.id !== actor.id) throw new Error('Phiên đã thay đổi; bỏ kết quả cũ.') }
    closureWrites.add(key)
    try {
      current(); sessionStorage.setItem(key, JSON.stringify(command))
      if (!command.receipt) {
        let response
        try {
          response = await apiClient.post<ProjectClosureView>(`/projects/${projectId}/lifecycle/operational-closures`, command.body, {
            headers: { 'Idempotency-Key': command.key, 'If-Match': command.version }, transformRequest: [(data: unknown) => { current(); return JSON.stringify(data) }]
          })
        } catch (error) {
          current()
          if (projectClosureRejection(error)) sessionStorage.removeItem(key)
          throw error
        }
        if (response.data?.projectId !== projectId || !/^[0-9a-f]{64}$/.test(response.data.version)) {
          throw new Error('Chưa xác nhận được biên nhận đóng vận hành.')
        }
        current(); command.receipt = response.data; sessionStorage.setItem(key, JSON.stringify(command))
      }
      const fresh = await this.readProjectClosure(projectId)
      current()
      if (fresh.data.operationalClosure !== 'CONFIRMED') throw new Error('Chưa xác nhận được kết quả đóng vận hành từ máy chủ. Vui lòng đối chiếu lại.')
      sessionStorage.removeItem(key)
      return fresh.data
    } finally { closureWrites.delete(key) }
  }
}
