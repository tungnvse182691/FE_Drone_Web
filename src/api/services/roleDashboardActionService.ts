import { apiClient } from '../client'
import { mapConcurrent } from '../../utils/mapConcurrent'
import { repairWorkflowService } from './repairWorkflowService'
import { workflowCollection } from './workflowCollection'
import { fieldObservationService, type FieldObservationListItemDto } from './fieldObservationService'
import type { FieldTaskDetail } from './fieldTaskReadService'

export interface DashboardProjectRef {
  id: string
  code: string
  name: string
}

export interface PmRepairProgress {
  waitingAssign: number
  inProgress: number
  waitingAcceptance: number
  confirmed: number
}

export interface PmPendingMeasureItem {
  taskId: string
  taskCode: string
  projectId: string
  projectName: string
  dueAt?: string | null
}

export interface PmPendingRepairReviewItem {
  itemId: string
  packageId: string
  projectId: string
  projectName: string
  mode: string
  state: string
}

export interface PmPendingObservationItem {
  id: string
  projectId: string
  projectName: string
  defectTypeCode?: string | null
  severity?: number | null
  createdAt?: string | null
}

export interface PmWorkQueueData {
  activeTasksCount: number | null
  repairProgress: PmRepairProgress | null
  pendingMeasureReviews: PmPendingMeasureItem[]
  pendingRepairReviews: PmPendingRepairReviewItem[]
  pendingObservations: PmPendingObservationItem[]
  errors: {
    tasks?: string
    repairs?: string
    observations?: string
  }
}

export interface SupActionItem {
  itemId: string
  packageId: string
  projectId: string
  projectCode: string
  projectName: string
  state: string
}

export interface SupOverdueClockItem {
  id: string
  projectId: string
  projectCode: string
  projectName: string
  kind: 'SupervisorInitialApproval' | 'SupervisorFinalConfirmation'
  targetId: string
  currentDueAt: string
}

export interface SupWorkQueueData {
  pendingNormalApprovals: SupActionItem[]
  pendingNormalAcceptances: SupActionItem[]
  overdueSupClocks: SupOverdueClockItem[]
  errors: {
    repairs?: string
    clocks?: string
  }
}

const ACTIVE_TASK_STATUSES = new Set(['NEWASSIGNED', 'ACCEPTED', 'INPROGRESS', 'SUPPLEMENTREQUIRED'])
const WAITING_ASSIGN_STATES = new Set(['AwaitingApproval', 'ReadyToAssign'])
const IN_PROGRESS_STATES = new Set(['Assigned', 'InProgress', 'CorrectionRequired'])
const WAITING_ACCEPTANCE_STATES = new Set(['Submitted', 'Reviewed'])

export function normalizeTaskStatus(status?: string | null): string {
  return String(status || '').replace(/[\s_-]+/g, '').toUpperCase()
}

export function classifyRepairProgressItem(state?: string | null): keyof PmRepairProgress | null {
  if (!state || state === 'Cancelled') return null
  if (WAITING_ASSIGN_STATES.has(state)) return 'waitingAssign'
  if (IN_PROGRESS_STATES.has(state)) return 'inProgress'
  if (WAITING_ACCEPTANCE_STATES.has(state)) return 'waitingAcceptance'
  if (state === 'Confirmed') return 'confirmed'
  return null
}

export function isSupPendingNormalApproval(item: { mode?: string | null; state?: string | null }): boolean {
  return item.mode === 'Normal' && item.state === 'AwaitingApproval'
}

export function isSupPendingNormalAcceptance(item: { mode?: string | null; state?: string | null }): boolean {
  return item.mode === 'Normal' && item.state === 'Reviewed'
}

export function isActiveSupOverdueClock(clock: {
  kind?: string | null
  overdue?: boolean | null
  completedAt?: string | null
}): boolean {
  if (clock.completedAt) return false
  if (!clock.overdue) return false
  return clock.kind === 'SupervisorInitialApproval' || clock.kind === 'SupervisorFinalConfirmation'
}

async function readAllPendingObservations(
  projectId: string,
  signal?: AbortSignal,
): Promise<FieldObservationListItemDto[]> {
  const rows: FieldObservationListItemDto[] = []
  const seen = new Set<string>()
  let afterId: string | null = null
  for (let page = 0; page < 20; page++) {
    const res = await fieldObservationService.list(projectId, { state: 'PENDING_PM', limit: 50, afterId }, signal)
    for (const item of res.items) {
      if (!seen.has(item.id)) {
        seen.add(item.id)
        rows.push(item)
      }
    }
    if (!res.nextAfterId || seen.has(res.nextAfterId)) break
    afterId = res.nextAfterId
  }
  return rows
}

export const roleDashboardActionService = {
  async loadPmWorkQueue(projects: DashboardProjectRef[], signal?: AbortSignal): Promise<PmWorkQueueData> {
    if (!projects.length) {
      return {
        activeTasksCount: 0,
        repairProgress: { waitingAssign: 0, inProgress: 0, waitingAcceptance: 0, confirmed: 0 },
        pendingMeasureReviews: [],
        pendingRepairReviews: [],
        pendingObservations: [],
        errors: {},
      }
    }

    const errors: PmWorkQueueData['errors'] = {}

    // 1. Field tasks (paginated, deduplicated by taskId)
    let activeTasksCount: number | null = 0
    const pendingMeasureReviews: PmPendingMeasureItem[] = []
    const seenTaskIds = new Set<string>()
    try {
      await mapConcurrent(
        projects,
        4,
        async (proj) => {
          const tasks = await workflowCollection<FieldTaskDetail>(
            `/projects/${proj.id}/field-inspection-tasks`,
            proj.id,
            signal,
          )
          for (const task of tasks) {
            if (seenTaskIds.has(task.id)) continue
            seenTaskIds.add(task.id)
            const norm = normalizeTaskStatus(task.status)
            if (ACTIVE_TASK_STATUSES.has(norm)) {
              activeTasksCount = (activeTasksCount ?? 0) + 1
            }
            const isMeasureOnly = !task.mode || task.mode === 'MEASURE_ONLY'
            if (isMeasureOnly && norm === 'SUBMITTED') {
              pendingMeasureReviews.push({
                taskId: task.id,
                taskCode: task.taskCode || `FIELD-${task.id.slice(0, 8).toUpperCase()}`,
                projectId: proj.id,
                projectName: proj.name,
                dueAt: task.dueAt,
              })
            }
          }
        },
        signal,
      )
    } catch (e) {
      if (signal?.aborted) throw e
      activeTasksCount = null
      errors.tasks = 'Không tải được danh sách nhiệm vụ hiện trường.'
    }

    // 2. Repair items (paginated, deduplicated by itemId, excluding Cancelled)
    let repairProgress: PmRepairProgress | null = {
      waitingAssign: 0,
      inProgress: 0,
      waitingAcceptance: 0,
      confirmed: 0,
    }
    const pendingRepairReviews: PmPendingRepairReviewItem[] = []
    const seenItemIds = new Set<string>()
    try {
      await mapConcurrent(
        projects,
        4,
        async (proj) => {
          const packages = await repairWorkflowService.packages(proj.id, signal)
          await mapConcurrent(
            packages,
            4,
            async (pkg) => {
              const items = await repairWorkflowService.items(proj.id, pkg.id, signal)
              for (const item of items) {
                if (seenItemIds.has(item.id)) continue
                seenItemIds.add(item.id)
                const bucket = classifyRepairProgressItem(item.state)
                if (bucket && repairProgress) {
                  repairProgress[bucket] += 1
                }
                if (item.state === 'Submitted') {
                  pendingRepairReviews.push({
                    itemId: item.id,
                    packageId: pkg.id,
                    projectId: proj.id,
                    projectName: proj.name,
                    mode: item.mode,
                    state: item.state,
                  })
                }
              }
            },
            signal,
          )
        },
        signal,
      )
    } catch (e) {
      if (signal?.aborted) throw e
      repairProgress = null
      errors.repairs = 'Không tải được tiến độ hạng mục sửa chữa.'
    }

    // 3. Field Observations PENDING_PM (paginated, deduplicated)
    const pendingObservations: PmPendingObservationItem[] = []
    const seenObsIds = new Set<string>()
    try {
      await mapConcurrent(
        projects,
        4,
        async (proj) => {
          const rows = await readAllPendingObservations(proj.id, signal)
          for (const obs of rows) {
            if (seenObsIds.has(obs.id)) continue
            seenObsIds.add(obs.id)
            pendingObservations.push({
              id: obs.id,
              projectId: proj.id,
              projectName: proj.name,
              defectTypeCode: obs.defectTypeCode,
              severity: obs.severity,
              createdAt: obs.createdAt,
            })
          }
        },
        signal,
      )
    } catch (e) {
      if (signal?.aborted) throw e
      errors.observations = 'Không tải được lỗi phát sinh hiện trường chờ xem xét.'
    }

    return {
      activeTasksCount,
      repairProgress,
      pendingMeasureReviews,
      pendingRepairReviews,
      pendingObservations,
      errors,
    }
  },

  async loadSupWorkQueue(projects: DashboardProjectRef[], signal?: AbortSignal): Promise<SupWorkQueueData> {
    if (!projects.length) {
      return {
        pendingNormalApprovals: [],
        pendingNormalAcceptances: [],
        overdueSupClocks: [],
        errors: {},
      }
    }

    const errors: SupWorkQueueData['errors'] = {}
    const pendingNormalApprovals: SupActionItem[] = []
    const pendingNormalAcceptances: SupActionItem[] = []
    const seenItemIds = new Set<string>()

    try {
      await mapConcurrent(
        projects,
        4,
        async (proj) => {
          const packages = await repairWorkflowService.packages(proj.id, signal)
          await mapConcurrent(
            packages,
            4,
            async (pkg) => {
              const items = await repairWorkflowService.items(proj.id, pkg.id, signal)
              for (const item of items) {
                if (seenItemIds.has(item.id)) continue
                seenItemIds.add(item.id)
                if (isSupPendingNormalApproval(item)) {
                  pendingNormalApprovals.push({
                    itemId: item.id,
                    packageId: pkg.id,
                    projectId: proj.id,
                    projectCode: proj.code,
                    projectName: proj.name,
                    state: item.state,
                  })
                } else if (isSupPendingNormalAcceptance(item)) {
                  pendingNormalAcceptances.push({
                    itemId: item.id,
                    packageId: pkg.id,
                    projectId: proj.id,
                    projectCode: proj.code,
                    projectName: proj.name,
                    state: item.state,
                  })
                }
              }
            },
            signal,
          )
        },
        signal,
      )
    } catch (e) {
      if (signal?.aborted) throw e
      errors.repairs = 'Không tải được danh sách hồ sơ Normal chờ Giám sát xử lý.'
    }

    const overdueSupClocks: SupOverdueClockItem[] = []
    const seenClockIds = new Set<string>()
    try {
      await mapConcurrent(
        projects,
        4,
        async (proj) => {
          const res = await apiClient.get<{
            items?: Array<{
              id: string
              projectId: string
              kind?: string | null
              targetId: string
              currentDueAt: string
              overdue: boolean
              completedAt?: string | null
            }> | null
          }>(`/projects/${proj.id}/clocks`, { params: { limit: 100 }, signal })
          for (const clock of res.data?.items || []) {
            if (seenClockIds.has(clock.id)) continue
            if (!isActiveSupOverdueClock(clock)) continue
            seenClockIds.add(clock.id)
            overdueSupClocks.push({
              id: clock.id,
              projectId: proj.id,
              projectCode: proj.code,
              projectName: proj.name,
              kind: clock.kind as 'SupervisorInitialApproval' | 'SupervisorFinalConfirmation',
              targetId: clock.targetId,
              currentDueAt: clock.currentDueAt,
            })
          }
        },
        signal,
      )
    } catch (e) {
      if (signal?.aborted) throw e
      errors.clocks = 'Không tải được danh sách công việc quá hạn thuộc trách nhiệm Giám sát.'
    }

    return {
      pendingNormalApprovals,
      pendingNormalAcceptances,
      overdueSupClocks,
      errors,
    }
  },
}
