import { apiClient } from '../client'
import { surveyService } from './surveyService'
import { surveyPlanningService } from './surveyPlanningService'
import { repairService } from './repairService'
import { triageService } from './triageService'
import { hasCitizenIntake } from '../../utils/citizenIntake'
import { mapConcurrent } from '../../utils/mapConcurrent'
import { useAuthStore } from '../../store/authStore'
import { projectService } from './projectService'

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

const humanizeKind = (kind: string): string => kind.replace(/([a-z])([A-Z])/g, '$1 $2')

const formatRemaining = (dueAt: string): string => {
  const diff = new Date(dueAt).getTime() - Date.now()
  const abs = Math.abs(diff)
  const h = Math.floor(abs / 3_600_000)
  const m = Math.floor((abs % 3_600_000) / 60_000)
  const text = h > 0 ? `${h} giờ ${m} phút` : `${m} phút`
  return diff <= 0 ? `Quá hạn ${text}` : `Còn ${text}`
}

async function readProjectSection<T>(read: (projects: Awaited<ReturnType<typeof projectService.fetchProjectCatalog>>) => Promise<T>, signal?: AbortSignal) {
  const { authEpoch } = useAuthStore.getState()
  const validateSession = () => {
    signal?.throwIfAborted()
    if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên đọc tổng quan đã thay đổi.')
  }
  const projects = await projectService.fetchProjectCatalog(signal)
  validateSession()
  const result = await read(projects)
  validateSession()
  return result
}

export const dashboardService = {
  getPendingAIDefectCount(signal?: AbortSignal) {
    return readProjectSection(async projects => {
      const detections = await surveyService.getAllProjectAiDetections(undefined, projects, signal)
      return detections.filter(detection => detection.status === 'PENDING').length
    }, signal)
  },

  getSurveyPlanCount(signal?: AbortSignal) {
    return readProjectSection(async projects => {
      const counts = await mapConcurrent(projects, 3, async project =>
        (await surveyPlanningService.readRecords(project.id, 'PLAN', signal)).length, signal)
      return counts.reduce((total, count) => total + count, 0)
    }, signal)
  },

  getCitizenCases(signal?: AbortSignal) {
    return readProjectSection(async projects =>
      (await triageService.getCases(undefined, signal, projects, false)).filter(hasCitizenIntake), signal)
  },

  getRepairBatches(signal?: AbortSignal) {
    return readProjectSection(async projects => {
      const lists = await mapConcurrent(projects, 3, project => repairService.fetchPackagesFromApi(project.id, signal), signal)
      return lists.flat().map((pkg): DashboardRepairRow => ({
        id: pkg.id,
        code: pkg.code,
        name: pkg.title,
        status: pkg.status,
        defect_count: pkg.defect_count,
        item_count: pkg.total_items,
      }))
    }, signal)
  },

  getClocks(signal?: AbortSignal) {
    return readProjectSection(async projects => {
      const pages = await mapConcurrent(projects, 3, async project => {
        const response = await apiClient.get<ClockPageDto>('/projects/' + project.id + '/clocks', { params: { limit: 100 }, signal })
        return response.data
      }, signal)
      const items = pages.flatMap(page => page?.items || []).map((clock): H6ClockItem => ({
        id: clock.id,
        projectId: clock.projectId,
        kind: clock.kind || '',
        title: humanizeKind(clock.kind || ''),
        targetCode: '#' + clock.targetId.slice(0, 8),
        targetPath: '',
        currentDueAt: clock.currentDueAt,
        overdue: clock.overdue,
        remainingTime: formatRemaining(clock.currentDueAt),
        appointedRole: clock.appointedRole || '',
        version: clock.version || '',
      }))
      return { items, truncated: pages.some(page => !!page?.continuation) }
    }, signal)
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
