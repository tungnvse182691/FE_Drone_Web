import { apiClient } from '../client'
import { TriageCase } from '../../types/domain'
import { surveyService } from './surveyService'
import { repairService } from './repairService'
import { triageService } from './triageService'
import { hasCitizenIntake } from '../../utils/citizenIntake'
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
  remainingTime: string
  appointedRole: string
  /** ETag/version của clock, cần cho If-Match khi gia hạn. */
  version: string
}

export interface DashboardRepairRow {
  id: string
  code: string
  name: string
  status: string
  defect_count: number
  item_count: number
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
  version?: string | null
  appointedRole?: string | null
}
interface ClockPageDto { items?: ClockViewDto[] | null; continuation?: unknown }

const errorText = (e: unknown): string => {
  const anyErr = e as { response?: { status?: number; data?: { detail?: string; title?: string } }; message?: string }
  const status = anyErr?.response?.status
  const detail = anyErr?.response?.data?.detail || anyErr?.response?.data?.title || anyErr?.message || 'Lỗi không xác định'
  return status ? `HTTP ${status}: ${detail}` : detail
}

const humanizeKind = (kind: string): string => kind.replace(/([a-z])([A-Z])/g, '$1 $2')

const formatRemaining = (dueAt: string): string => {
  const diff = new Date(dueAt).getTime() - Date.now()
  const abs = Math.abs(diff)
  const h = Math.floor(abs / 3_600_000)
  const m = Math.floor((abs % 3_600_000) / 60_000)
  const text = h > 0 ? `${h} giờ ${m} phút` : `${m} phút`
  return diff <= 0 ? `Quá hạn ${text}` : `Còn ${text}`
}

export const dashboardService = {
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
      readSurveySection(() => surveyService.getSurveys(undefined, sourceProjects)),
      readSurveySection(() => surveyService.getAllProjectAiDetections(undefined, sourceProjects)),
      triageService.getCases(),
      (async () => {
        if (projectsError) throw new Error(projectsError)
        const lists = await Promise.all(projectIds.map((id) => repairService.fetchPackagesFromApi(id)))
        return lists.flat()
      })(),
      (async () => {
        if (projectsError) throw new Error(projectsError)
        let truncated = false
        const lists = await Promise.all(
          projectIds.map(async (id) => {
            const res = await apiClient.get<ClockPageDto>(`/projects/${id}/clocks`, { params: { limit: 100 } })
            if (res.data?.continuation) truncated = true
            return res.data?.items || []
          })
        )
        return { items: lists.flat(), truncated }
      })(),
    ])

    if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên đọc tổng quan đã thay đổi.')
    const surveysCount = surveysR.status === 'fulfilled' ? surveysR.value.length : 0
    if (surveysR.status === 'rejected') errors.surveys = errorText(surveysR.reason)

    const pendingAIDefectsCount = detectionsR.status === 'fulfilled'
      ? detectionsR.value.filter((d) => d.status === 'PENDING').length : 0
    if (detectionsR.status === 'rejected') errors.defects = errorText(detectionsR.reason)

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
    if (packagesR.status === 'rejected') errors.repairBatches = errorText(packagesR.reason)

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
      errors.clocks = errorText(clocksR.reason)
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
