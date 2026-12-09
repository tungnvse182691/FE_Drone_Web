import { apiClient } from '../client'
import { TriageCase } from '../../types/domain'
import { surveyService } from './surveyService'
import { repairService } from './repairService'
import { triageService } from './triageService'
import { hasCitizenIntake } from '../../utils/citizenIntake'
import { mapConcurrent } from '../../utils/mapConcurrent'
import { useAuthStore } from '../../store/authStore'
import { projectService, type HubProject } from './projectService'

export interface H6ClockItem {
  id: string
  projectId: string
  /** Giá trị `kind` nguyên bản của BE (DeadlineClockKind, PascalCase), ví dụ `SupervisorInitialApproval`. */
  kind: string
  /** BE không có tiêu đề: tách từ `kind` thành các từ, không dịch/không đặt nhãn mới. */
  title: string
  /** BE không có mã đối tượng: rút gọn từ `targetId`. */
  targetCode: string
  /** BE không cung cấp route đích: để rỗng, widget ẩn nút điều hướng. */
  targetPath: string
  currentDueAt: string
  overdue: boolean
  completedAt?: string | null
  remainingTime: string
  appointedRole: string
  /** ETag/version của clock, cần cho If-Match khi gia hạn. */
  version: string
}

export interface DashboardRepairRow {
  id: string
  projectId?: string
  code: string
  name: string
  status: string
  defect_count: number
  item_count?: number | null
}

export interface PMDashboardAiSummary {
  mockPendingCount: number
  includesRealAi: false
  status: 'PARTIAL' | 'MISSING'
}

export interface PMDashboardStats {
  surveysCount: number
  pendingAIDefectsCount: number
  citizenCasesCount: number
  runningBatchesCount: number
  overdueClocksCount: number
}

export type PMDashboardSection = 'surveys' | 'defects' | 'citizenCases' | 'repairBatches' | 'clocks'

export interface PMDashboardData {
  stats: PMDashboardStats
  citizenCases: TriageCase[]
  repairBatches: DashboardRepairRow[]
  clocks: H6ClockItem[]
  /** Lỗi theo từng phần (API lỗi thì báo lỗi, không fallback mock). */
  errors: Partial<Record<PMDashboardSection, string>>
  /** true nếu BE còn trang tiếp theo mà dashboard chưa nạp hết. */
  clocksTruncated: boolean
}

interface ClockViewDto {
  id: string
  projectId: string
  kind?: string | null
  targetId: string
  currentDueAt: string
  overdue: boolean
  completedAt?: string | null
  version?: string | null
  appointedRole?: string | null
}
interface ClockPageDto { items?: ClockViewDto[] | null; continuation?: unknown }

const errorText = (e: unknown): string => {
  console.error('Lỗi khi tải tổng quan dự án', e)
  return 'Vui lòng thử lại.'
}

const CLOCK_KIND_LABELS: Record<string, string> = {
  FinishedDataSync: 'Hoàn tất đồng bộ dữ liệu',
  ProjectManagerReview: 'Chỉ huy trưởng thẩm định',
  SupervisorInitialApproval: 'Giám sát phê duyệt ban đầu',
  SupervisorFinalConfirmation: 'Giám sát xác nhận nghiệm thu cuối',
  FieldInspectionSubmission: 'Nộp kết quả đo đạc hiện trường',
  CrewExecution: 'Thi công sửa chữa',
  FastTrackExecution: 'Thi công xử lý nhanh',
  NormalExecution: 'Thi công sửa chữa thông thường',
  PmProposalPreparation: 'Lập đề xuất sửa chữa',
  CorrectionResubmission: 'Nộp bổ sung kết quả',
  NormalRepairApproval: 'Phê duyệt gói sửa chữa',
  FastTrackConfirmation: 'Xác nhận điều phối nhanh',
  SURVEY_VERIFICATION: 'Thẩm định đợt bay',
  FIELD_INSPECTION: 'Đo đạc hiện trường',
  CONSTRUCTION_DECLARATION: 'Khai báo hoàn công',
}

const APPOINTED_ROLE_LABELS: Record<string, string> = {
  PM: 'Chỉ huy trưởng (PM)',
  PROJECT_MANAGER: 'Chỉ huy trưởng (PM)',
  SUPERVISOR: 'Kỹ sư Giám sát',
  OPERATOR: 'Phi công Drone',
  DRONE_OPERATOR: 'Phi công Drone',
  CREW: 'Đội thi công',
  REPAIR_CREW: 'Đội thi công',
  REPORTER: 'Người phản ánh',
}

const humanizeKind = (kind: string): string => {
  const trimmed = kind.trim()
  if (!trimmed) return 'Nhiệm vụ nghiệp vụ'
  return CLOCK_KIND_LABELS[trimmed] ?? trimmed.replace(/([a-z])([A-Z])/g, '$1 $2')
}

const formatAppointedRole = (role?: string | null): string => {
  const trimmed = (role || '').trim()
  if (!trimmed) return ''
  return APPOINTED_ROLE_LABELS[trimmed.toUpperCase()] ?? trimmed
}

const formatRemaining = (dueAt: string): string => {
  const diff = new Date(dueAt).getTime() - Date.now()
  const abs = Math.abs(diff)
  const h = Math.floor(abs / 3_600_000)
  const m = Math.floor((abs % 3_600_000) / 60_000)
  const text = h > 0 ? `${h} giờ ${m} phút` : `${m} phút`
  return diff <= 0 ? `Quá hạn ${text}` : `Còn ${text}`
}

const mapClockItem = (c: ClockViewDto): H6ClockItem => ({
  id: c.id,
  projectId: c.projectId,
  kind: c.kind || '',
  title: humanizeKind(c.kind || ''),
  targetCode: `#${c.targetId.slice(0, 8)}`,
  targetPath: '',
  currentDueAt: c.currentDueAt,
  overdue: c.overdue,
  completedAt: c.completedAt ?? null,
  remainingTime: formatRemaining(c.currentDueAt),
  appointedRole: formatAppointedRole(c.appointedRole),
  version: c.version || '',
})

const mapRepairRow = (p: {
  id: string
  route_id?: string
  code: string
  title: string
  status: string
  defect_count: number
  total_items?: number | null
}): DashboardRepairRow => ({
  id: p.id,
  projectId: p.route_id,
  code: p.code,
  name: p.title,
  status: p.status,
  defect_count: p.defect_count,
  item_count: p.total_items ?? null,
})

export const dashboardService = {
  /** Independent section fetchers for progressive PM Dashboard rendering. */
  async getPMCitizenCases(authEpoch: number, sourceProjects?: HubProject[], signal?: AbortSignal): Promise<TriageCase[]> {
    const cases = await triageService.getCases(undefined, signal, sourceProjects)
    if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên đọc tổng quan đã thay đổi.')
    return cases.filter(hasCitizenIntake)
  },

  async getPMSurveysCount(sourceProjects: HubProject[], authEpoch: number, signal?: AbortSignal): Promise<number> {
    if (!sourceProjects.length) return 0
    const counts = await mapConcurrent(sourceProjects, 4, async (project) =>
      (await surveyService.readSurveyPage(`/projects/${project.id}/survey-plans`, signal)).length, signal)
    if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên đọc tổng quan đã thay đổi.')
    return counts.reduce((total, count) => total + count, 0)
  },

  async getPMPendingAIDefectsCount(sourceProjects: HubProject[], authEpoch: number, signal?: AbortSignal): Promise<number> {
    if (!sourceProjects.length) return 0
    const count = await surveyService.countPendingAiDetections(sourceProjects, signal)
    if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên đọc tổng quan đã thay đổi.')
    return count
  },

  /**
   * BE chưa có endpoint tổng hợp AI REAL pending detections; không fan-out hàng trăm candidate facts trên Dashboard.
   * Phân biệt rõ: PARTIAL (có số đếm AI mô phỏng nhưng chưa gồm AI thực) vs MISSING (0 AI mô phỏng, chưa có tổng AI thực).
   */
  async getPMPendingAIDefectsSummary(
    sourceProjects: HubProject[],
    authEpoch: number,
    signal?: AbortSignal,
  ): Promise<PMDashboardAiSummary> {
    const mockPendingCount = await this.getPMPendingAIDefectsCount(sourceProjects, authEpoch, signal)
    return {
      mockPendingCount,
      includesRealAi: false,
      status: mockPendingCount > 0 ? 'PARTIAL' : 'MISSING',
    }
  },

  async getPMRepairBatches(sourceProjects: HubProject[], authEpoch: number, signal?: AbortSignal): Promise<DashboardRepairRow[]> {
    if (!sourceProjects.length) return []
    const lists = await mapConcurrent(sourceProjects, 4, (project) =>
      repairService.fetchPackagesFromApi(project.id, signal), signal)
    if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên đọc tổng quan đã thay đổi.')
    return lists.flat().map(mapRepairRow)
  },

  async getPMClocks(
    sourceProjects: HubProject[],
    authEpoch: number,
    signal?: AbortSignal,
  ): Promise<{ clocks: H6ClockItem[]; clocksTruncated: boolean }> {
    if (!sourceProjects.length) return { clocks: [], clocksTruncated: false }
    let clocksTruncated = false
    const lists = await mapConcurrent(sourceProjects, 4, async (project) => {
      const res = await apiClient.get<ClockPageDto>(`/projects/${project.id}/clocks`, { params: { limit: 100 }, signal })
      if (res.data?.continuation) clocksTruncated = true
      return res.data?.items || []
    }, signal)
    if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên đọc tổng quan đã thay đổi.')
    return { clocks: lists.flat().filter((c) => !c.completedAt).map(mapClockItem), clocksTruncated }
  },

  /**
   * Dashboard PM: 100% dữ liệu từ BE qua các service đã gắn API.
   * BE không có endpoint tổng hợp /dashboard/pm nên gom theo từng dự án của tài khoản.
   * Mỗi phần tải độc lập; lỗi của phần nào hiển thị lỗi ở phần đó, không dùng dữ liệu giả.
   */
  async getPMDashboard(): Promise<PMDashboardData> {
    const authEpoch = useAuthStore.getState().authEpoch
    const errors: PMDashboardData['errors'] = {}
    let sourceProjects: HubProject[] = []
    let projectIds: string[] = []
    let projectsError: string | null = null
    try {
      sourceProjects = await projectService.fetchProjectCatalog()
      projectIds = sourceProjects.map(project => project.id)
    } catch (e) {
      projectsError = errorText(e)
    }

    if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên đọc tổng quan đã thay đổi.')
    const readSurveySection = <T>(read: () => Promise<T>): Promise<T> =>
      projectsError ? Promise.reject(new Error(projectsError)) : read()
    const [surveysR, detectionsR, casesR, packagesR, clocksR] = await Promise.allSettled([
      readSurveySection(() => mapConcurrent(projectIds, 4, async projectId =>
        (await surveyService.readSurveyPage(`/projects/${projectId}/survey-plans`)).length)),
      readSurveySection(() => surveyService.getAllProjectAiDetections(undefined, sourceProjects)),
      triageService.getCases(undefined, undefined, projectsError ? undefined : sourceProjects),
      readSurveySection(() => mapConcurrent(projectIds, 4, (id) => repairService.fetchPackagesFromApi(id)).then((lists) => lists.flat())),
      readSurveySection(async () => {
        let truncated = false
        const lists = await mapConcurrent(projectIds, 4, async (id) => {
          const res = await apiClient.get<ClockPageDto>(`/projects/${id}/clocks`, { params: { limit: 100 } })
          if (res.data?.continuation) truncated = true
          return res.data?.items || []
        })
        return { items: lists.flat(), truncated }
      }),
    ])

    if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên đọc tổng quan đã thay đổi.')
    const surveysCount = surveysR.status === 'fulfilled' ? surveysR.value.reduce((total, count) => total + count, 0) : 0
    if (surveysR.status === 'rejected') errors.surveys = projectsError ?? errorText(surveysR.reason)

    const pendingAIDefectsCount = detectionsR.status === 'fulfilled'
      ? detectionsR.value.filter((d) => d.status === 'PENDING').length : 0
    if (detectionsR.status === 'rejected') errors.defects = projectsError ?? errorText(detectionsR.reason)

    const citizenCases = casesR.status === 'fulfilled' ? casesR.value.filter(hasCitizenIntake) : []
    if (casesR.status === 'rejected') errors.citizenCases = errorText(casesR.reason)

    const repairBatches: DashboardRepairRow[] =
      packagesR.status === 'fulfilled'
        ? packagesR.value.map((p) => ({
            id: p.id,
            code: p.code,
            name: p.title,
            status: p.status,
            defect_count: p.defect_count,
            item_count: p.total_items,
          }))
        : []
    if (packagesR.status === 'rejected') errors.repairBatches = projectsError ?? errorText(packagesR.reason)

    let clocks: H6ClockItem[] = []
    let clocksTruncated = false
    if (clocksR.status === 'fulfilled') {
      clocksTruncated = clocksR.value.truncated
      clocks = clocksR.value.items.map((c) => ({
        id: c.id,
        projectId: c.projectId,
        kind: c.kind || '',
        title: humanizeKind(c.kind || ''),
        targetCode: `#${c.targetId.slice(0, 8)}`,
        targetPath: '',
        currentDueAt: c.currentDueAt,
        overdue: c.overdue,
        remainingTime: formatRemaining(c.currentDueAt),
        appointedRole: c.appointedRole || '',
        version: c.version || '',
      }))
    } else {
      errors.clocks = projectsError ?? errorText(clocksR.reason)
    }

    return {
      stats: {
        surveysCount,
        pendingAIDefectsCount,
        citizenCasesCount: citizenCases.length,
        runningBatchesCount: repairBatches.length,
        overdueClocksCount: clocks.filter((c) => c.overdue).length,
      },
      citizenCases,
      repairBatches,
      clocks,
      errors,
      clocksTruncated,
    }
  },

  /** Gia hạn clock: POST /projects/{projectId}/clocks/{clockId}/extensions (If-Match = version, Idempotency-Key). */
  async extendClock(clock: H6ClockItem, extraHours: number, reason: string): Promise<void> {
    if (!clock.version) throw new Error('Clock không có version (ETag) để gửi If-Match.')
    const newDueAt = new Date(new Date(clock.currentDueAt).getTime() + extraHours * 3_600_000).toISOString()
    await apiClient.post(
      `/projects/${clock.projectId}/clocks/${clock.id}/extensions`,
      { newDueAt, reason },
      { headers: { 'If-Match': clock.version.startsWith('"') ? clock.version : `"${clock.version}"`, 'Idempotency-Key': crypto.randomUUID() } }
    )
  },
}
