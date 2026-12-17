import type { OperationsPriorityItem, OperationsProjectTotals, OperationsScheduleItem, Pm12Page } from '../../../api/pm12'

export type DashboardItem = OperationsPriorityItem | OperationsScheduleItem
const isScheduleItem = (item: DashboardItem): item is OperationsScheduleItem => !('overdue' in item)
export type OfficeRole = 'pm' | 'sup'
export type CalendarMode = 'week' | 'month'

export function isCrewWork(item: DashboardItem) {
  return item.sourceKind === 'CREW_TASK' || item.sourceKind === 'CREW_RESULT'
}

export const sourceNames: Record<string, string> = {
  CREW_TASK: 'Nhiệm vụ hiện trường',
  DRONE_MISSION: 'Chuyến bay',
  DEADLINE_CLOCK: 'Đồng hồ thời hạn',
  REPAIR_PACKAGE: 'Gói sửa chữa',
  CREW_RESULT: 'Kết quả hiện trường',
}

export const kindNames: Record<string, string> = {
  ...sourceNames,
  SURVEY: 'Khảo sát',
  MEASURE: 'Đo đạc',
  FIELD: 'Xác minh hiện trường',
  NORMAL: 'Sửa chữa theo kế hoạch',
  FAST_TRACK: 'Sửa nhanh',
  FAST_TRACK_ONLY: 'Chỉ sửa nhanh',
  OBSERVATION: 'Kết quả đo đạc',
  VERIFICATION: 'Kết quả xác minh',
}

export const stateNames: Record<string, string> = {
  DRAFT: 'Bản nháp',
  OPEN: 'Đang mở',
  OFFERED: 'Chờ nhận',
  AWAITING_REPLACEMENT: 'Chờ giao lại',
  ACCEPTED: 'Đã tiếp nhận',
  SUBMITTED: 'Đã nộp',
  RETURNED: 'Cần chỉnh sửa',
  APPROVED: 'Đã duyệt',
  DISPATCHED: 'Đã giao thi công',
  PENDING_PM: 'Chờ hậu kiểm',
}

export const officeTimeZone = 'Asia/Ho_Chi_Minh'
const officeDay = new Intl.DateTimeFormat('sv-SE', { timeZone: officeTimeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
const dayKey = (date: Date) => date.toISOString().slice(0, 10)
const midnight = (day: string) => new Date(day + 'T00:00:00Z')
const validIsoDay = /^\d{4}-\d{2}-\d{2}$/
const resourceId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export function itemDay(value?: string | null) {
  return value && Number.isFinite(Date.parse(value)) ? officeDay.format(new Date(value)) : undefined
}

export function calendarDay(value: string | null, now = new Date()) {
  if (value && validIsoDay.test(value) && value >= '1901-01-01' && value <= '9998-12-31' &&
      Number.isFinite(Date.parse(value)) && dayKey(midnight(value)) === value) return value
  return officeDay.format(now)
}

export function shiftDay(day: string, amount: number) {
  const date = midnight(day)
  date.setUTCDate(date.getUTCDate() + amount)
  return dayKey(date)
}

export function calendarPeriod(day: string, mode: CalendarMode) {
  const monthStart = day.slice(0, 7) + '-01'
  const start = mode === 'week' ? day : monthStart
  const first = shiftDay(start, -(midnight(start).getUTCDay() + 6) % 7)
  const monthEnd = shiftPeriod(monthStart, 'month', 1)
  const last = mode === 'week' ? shiftDay(first, 6) : shiftDay(monthEnd, -1)
  const end = shiftDay(last, 7 - ((midnight(last).getUTCDay() + 6) % 7))
  const days: string[] = []
  for (let current = first; current < end; current = shiftDay(current, 1)) days.push(current)
  return { days, from: first + 'T00:00:00+07:00', to: end + 'T00:00:00+07:00' }
}

export function shiftPeriod(day: string, mode: CalendarMode, amount: number) {
  if (mode === 'week') return shiftDay(day, amount * 7)
  const date = midnight(day)
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + amount)
  return dayKey(date)
}

export function uniqueRows<T extends DashboardItem>(pages?: readonly Pm12Page<T>[]): T[] {
  const rows = new Map<string, T>()
  for (const page of pages ?? []) {
    for (const item of page.items ?? []) {
      if (!item || !item.id || !item.projectId) continue
      const key = JSON.stringify([item.projectId, item.sourceKind, item.id])
      if (!rows.has(key)) rows.set(key, item)
    }
  }
  return [...rows.values()]
}

export function scheduleRows(role: OfficeRole, pages: readonly Pm12Page<OperationsScheduleItem>[] | undefined,
  projectIds: readonly string[]) {
  const scope = new Set(projectIds.map(id => id.toLowerCase()))
  return uniqueRows(pages).filter(item =>
    (scope.size === 0 || scope.has(item.projectId!.toLowerCase())) &&
    (item.sourceKind !== 'DRONE_MISSION' || (role === 'pm' && ['OFFERED', 'ACCEPTED'].includes(item.state ?? ''))))
}

export function routeWarranties(project: OperationsProjectTotals, roadSectionIds?: readonly string[] | null) {
  const sectionOrder = roadSectionIds && new Map(roadSectionIds.map((id, index) => [id.toLowerCase(), index + 1]))
  return (project.warranties ?? []).flatMap(warranty => {
    if (!warranty?.warrantyId) return []
    const section = warranty.roadSectionId && sectionOrder?.get(warranty.roadSectionId.toLowerCase())
    if (sectionOrder && warranty.scope !== 'PROJECT' && !(warranty.scope === 'ROAD_SECTION' && section)) return []
    return [{ warranty, section: section || undefined }]
  })
}

export function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function displayCode(value?: string | null) {
  return value && /^[A-HJ-NP-Z2-9]{5}$/.test(value) ? value : undefined
}

export function scheduleCode(item: DashboardItem) {
  return displayCode(item.sourceKind === 'DRONE_MISSION' && isScheduleItem(item) ? item.missionCode
    : item.sourceKind === 'CREW_TASK' ? item.taskCode : undefined)
}

export function nextOperationsCursor(
  lastPage: { nextCursor?: string | null },
  _pages: unknown[],
  _lastCursor: string | undefined,
  usedCursors: (string | undefined)[],
) {
  const cursor = lastPage.nextCursor
  return cursor && !usedCursors.includes(cursor) ? cursor : undefined
}

export const officePath = (role: OfficeRole, section: string, params: URLSearchParams) =>
  '/' + role + '/' + section + (params.size ? '?' + params.toString() : '')

export function missionResources(item: DashboardItem) {
  return item.sourceKind === 'DRONE_MISSION' && isScheduleItem(item) ? item : undefined
}

export function workDestination(role: OfficeRole, item: DashboardItem) {
  const { projectId, targetId, sourceKind, state, kind } = item
  if (!projectId) return undefined
  const params = new URLSearchParams({ projectId })
  switch (sourceKind) {
    case 'DRONE_MISSION': {
      const missionId = (isScheduleItem(item) && item.missionId) || targetId
      if (role !== 'pm' || !missionId) return undefined
      params.set('mode', 'b6')
      return officePath(role, 'drone-mission/' + encodeURIComponent(missionId), params)
    }
    case 'CREW_TASK':
      if (!targetId || !resourceId.test(targetId) || !resourceId.test(projectId)) return undefined
      params.set('crewTaskId', targetId)
      return officePath(role, 'field-tasks', params)
    case 'CREW_RESULT':
      // The result detail also needs a task ID, which the priority DTO does not identify.
      if (role !== 'pm') return undefined
      params.set('view', 'results')
      return officePath(role, 'fast-track', params)
    case 'REPAIR_PACKAGE':
      if (!targetId) return undefined
      if (role === 'pm') {
        params.set('repairPackageId', targetId)
        return officePath(role, 'proposals', params)
      }
      params.set('source', 'r4')
      return officePath(role, (state === 'SUBMITTED' && kind !== 'FAST_TRACK_ONLY' ? 'proposals/' : 'acceptance/') + encodeURIComponent(targetId), params)
    default:
      return undefined
  }
}

export function matchesPriority(item: OperationsPriorityItem, filter: string) {
  if (filter === 'overdue') return item.overdue === true
  if (filter === 'all') return true
  return item.sourceKind === filter
}
