import type { HubProject } from '../../../types/domain'
import type { GeometrySubmission } from '../../../api/services/geometrySubmissionService'
import type { SurveyRecord } from '../../../api/services/surveyPlanningService'
import type { Summary, TimelineItem } from '../../../api/services/projectReportingService'
import type { ProjectClosureView } from '../../../api/services/projectService'
import type { TimelineStageId, TimelineStageViewModel, TimelineStatus, WireState } from './types'

const viDateTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/**
 * Format an ISO timestamp in vi-VN / Asia/Ho_Chi_Minh.
 * Never invents dates or falls back to Date.now().
 */
export function formatViDateTime(value?: string | null): string {
  if (!value) return '—'
  const ts = Date.parse(value)
  if (!Number.isFinite(ts)) return '—'
  const parts = Object.fromEntries(viDateTimeFormatter.formatToParts(ts).map((p) => [p.type, p.value]))
  return `${parts.day}/${parts.month}/${parts.year} · ${parts.hour}:${parts.minute}`
}

/**
 * Format a YYYY-MM-DD date-only field without timezone shift.
 */
export function formatViDateOnly(value?: string | null): string {
  if (!value) return '—'
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (match) return `${match[3]}/${match[2]}/${match[1]}`
  return formatViDateTime(value)
}

export function statusLabelVi(status: TimelineStatus): string {
  switch (status) {
    case 'completed':
      return 'Đã hoàn thành'
    case 'in_progress':
      return 'Đang thực hiện'
    case 'waiting':
      return 'Đang chờ xử lý'
    case 'not_started':
      return 'Chưa thực hiện'
    case 'blocked':
      return 'Bị chặn / Cần xử lý'
    case 'supplement_required':
      return 'Cần bổ sung'
    case 'cancelled':
      return 'Đã hủy'
    case 'rejected':
      return 'Bị từ chối'
    case 'not_applicable':
      return 'Không áp dụng'
    case 'unknown':
    default:
      return 'Chưa xác minh'
  }
}

export function statusCssClass(status: TimelineStatus): string {
  switch (status) {
    case 'completed':
      return 'pt-done'
    case 'in_progress':
    case 'waiting':
      return 'pt-active'
    case 'blocked':
    case 'supplement_required':
    case 'rejected':
      return 'pt-blocked'
    case 'unknown':
      return 'pt-unknown'
    case 'not_started':
    case 'cancelled':
    case 'not_applicable':
    default:
      return 'pt-idle'
  }
}

/**
 * Maps adjacent stage statuses to 2px FlowConnector wire state.
 * Completed -> green flowing; Active/Waiting -> yellow flowing; Blocked/Rejected -> static semantic; Idle/Unknown -> neutral visible.
 */
export function deriveConnectorState(curr: TimelineStatus, next: TimelineStatus): WireState {
  if (next === 'blocked' || next === 'supplement_required' || next === 'rejected') {
    return 'blocked'
  }
  if (curr === 'completed' && next === 'completed') {
    return 'filled'
  }
  if (
    (curr === 'completed' && (next === 'in_progress' || next === 'waiting')) ||
    ((curr === 'in_progress' || curr === 'waiting') && (next === 'in_progress' || next === 'waiting' || next === 'completed'))
  ) {
    return 'moving'
  }
  return 'idle'
}

export function isSurveyPlanComplete(plan: SurveyRecord, tasksForPlan: SurveyRecord[]): boolean {
  if (plan.status === 'COMPLETED') return true
  if (!tasksForPlan.length) return false
  const hasCompleted = tasksForPlan.some((t) => t.status === 'COMPLETED')
  if (!hasCompleted) return false
  return tasksForPlan.every((task) => {
    if (task.status === 'COMPLETED' || task.status === 'CANCELLED') return true
    if (task.status === 'SUPPLEMENT_REQUIRED') {
      const child = tasksForPlan.find(
        (candidate) => candidate.parentTaskId === task.id || (task.supplementTaskId && candidate.id === task.supplementTaskId),
      )
      return !!child && child.status === 'COMPLETED'
    }
    return false
  })
}

export interface TimelineAggregationInput {
  project?: HubProject | null
  projectLoading?: boolean
  projectError?: boolean
  submission?: GeometrySubmission | null
  submissionError?: boolean
  plans?: SurveyRecord[]
  tasks?: SurveyRecord[]
  surveysLoading?: boolean
  surveysError?: boolean
  summary?: Summary | null
  summaryLoading?: boolean
  summaryError?: boolean
  closure?: ProjectClosureView | null
  closureLoading?: boolean
  closureError?: boolean
}

function sumMetricByStatuses(summary: Summary | null | undefined, code: string, statuses?: Set<string>): { total: number; available: boolean } {
  if (!summary) return { total: 0, available: false }
  const rows = summary.metrics.filter((m) => m.code === code)
  if (!rows.length) return { total: 0, available: false }
  const anyAvailable = rows.some((m) => m.availability === 'AVAILABLE' || m.availability === 'PARTIAL')
  if (!anyAvailable) return { total: 0, available: false }
  let total = 0
  for (const row of rows) {
    if (row.value === null || !Number.isFinite(row.value)) continue
    const st = String(row.dimensions?.status || '').toUpperCase()
    if (!statuses || statuses.has(st)) {
      total += row.value
    }
  }
  return { total, available: true }
}

/**
 * Pure, data-aware status aggregation for all 7 stages.
 * No single global currentStep: multiple stages may be active/completed/blocked in parallel.
 */
export function deriveTimelineStages(input: TimelineAggregationInput): TimelineStageViewModel[] {
  const {
    project,
    projectLoading,
    projectError,
    submission,
    submissionError,
    plans,
    tasks,
    surveysLoading,
    surveysError,
    summary,
    summaryLoading,
    summaryError,
    closure,
    closureLoading,
    closureError,
  } = input

  // 01. Bàn giao công trình
  let handoverStatus: TimelineStatus = 'unknown'
  if (project) {
    handoverStatus = 'completed'
  } else if (!projectLoading && projectError) {
    handoverStatus = 'unknown'
  }

  // 02. Xác nhận tim tuyến
  let alignmentStatus: TimelineStatus = 'unknown'
  const effectiveGeoState = submission?.status ?? project?.server_facts?.geometryState ?? null
  if (submissionError || project?.server_facts?.submissionError) {
    alignmentStatus = 'unknown'
  } else if (effectiveGeoState === 'CONFIRMED') {
    alignmentStatus = 'completed'
  } else if (effectiveGeoState === 'SUBMITTED') {
    alignmentStatus = 'waiting'
  } else if (effectiveGeoState === 'REJECTED') {
    alignmentStatus = 'rejected'
  } else if (project && !projectLoading) {
    alignmentStatus = 'not_started'
  }

  // 03. Bay Drone và thu thập dữ liệu
  let droneStatus: TimelineStatus = 'unknown'
  let droneSummary: string | undefined
  if (surveysError) {
    droneStatus = 'unknown'
    droneSummary = 'Chưa xác minh dữ liệu khảo sát'
  } else if (surveysLoading || plans === undefined || tasks === undefined) {
    droneStatus = 'unknown'
  } else if (plans.length === 0 && tasks.length === 0) {
    droneStatus = 'not_started'
    droneSummary = 'Chưa có đợt khảo sát'
  } else {
    const tasksByPlan = new Map<string, SurveyRecord[]>()
    for (const task of tasks) {
      const key = task.planId || '__standalone__'
      const list = tasksByPlan.get(key)
      if (list) list.push(task)
      else tasksByPlan.set(key, [task])
    }
    const activePlans = plans.filter((p) => p.status !== 'CANCELLED')
    const donePlans = activePlans.filter((p) => isSurveyPlanComplete(p, tasksByPlan.get(p.id) ?? [])).length
    const hasSupplement = tasks.some((t) => t.status === 'SUPPLEMENT_REQUIRED')
    const hasActiveTask = tasks.some((t) =>
      ['IN_PROGRESS', 'NEW_ASSIGNED', 'REASSIGNED', 'ACCEPTED', 'SUBMITTED'].includes(t.status),
    )
    const hasActivePlan = activePlans.some((p) => ['PLANNED', 'IN_PROGRESS'].includes(p.status))

    if (activePlans.length > 0) {
      droneSummary = `${donePlans}/${activePlans.length} đợt hoàn tất`
    } else {
      const doneTasks = tasks.filter((t) => t.status === 'COMPLETED').length
      droneSummary = `${doneTasks}/${tasks.length} nhiệm vụ hoàn tất`
    }

    if (hasSupplement) {
      droneStatus = 'supplement_required'
    } else if (activePlans.length > 0 && donePlans === activePlans.length && !hasActiveTask) {
      droneStatus = 'completed'
    } else if (hasActiveTask || hasActivePlan || donePlans > 0) {
      droneStatus = 'in_progress'
    } else if (plans.every((p) => p.status === 'CANCELLED')) {
      droneStatus = 'cancelled'
    } else {
      droneStatus = 'not_started'
    }
  }

  // 04. Phân tích và thẩm định
  let analysisStatus: TimelineStatus = 'unknown'
  if (summaryError) {
    analysisStatus = 'unknown'
  } else if (!summaryLoading && summary) {
    const allCases = sumMetricByStatuses(summary, 'casesByStatus')
    const openCases = sumMetricByStatuses(summary, 'casesByStatus', new Set(['UNASSIGNED', 'OPEN', 'AWAITING_EVIDENCE']))
    const allDefects = sumMetricByStatuses(summary, 'defectsByStatus')
    const pendingDefects = sumMetricByStatuses(summary, 'defectsByStatus', new Set(['DETECTED', 'PENDING_REVIEW', 'NEW', 'OPEN']))
    const submittedTasks = sumMetricByStatuses(summary, 'surveyTasksByStatus', new Set(['SUBMITTED']))

    if (!allCases.available && !allDefects.available) {
      analysisStatus = 'unknown'
    } else if (openCases.total > 0 || pendingDefects.total > 0 || submittedTasks.total > 0) {
      analysisStatus = 'in_progress'
    } else if (allCases.total > 0 || allDefects.total > 0) {
      analysisStatus = 'completed'
    } else {
      analysisStatus = 'not_started'
    }
  }

  // 05. Điều phối và sửa chữa
  let repairStatus: TimelineStatus = 'unknown'
  if (summaryError) {
    repairStatus = 'unknown'
  } else if (!summaryLoading && summary) {
    const allRepairs = sumMetricByStatuses(summary, 'repairItemsByStatus')
    const blockedRepairs = sumMetricByStatuses(
      summary,
      'repairItemsByStatus',
      new Set(['CORRECTIONREQUIRED', 'CORRECTION_REQUIRED', 'REJECTED', 'REVISION_REQUIRED']),
    )
    const activeRepairs = sumMetricByStatuses(
      summary,
      'repairItemsByStatus',
      new Set(['DRAFT', 'PROPOSED', 'APPROVED', 'ASSIGNED', 'INPROGRESS', 'IN_PROGRESS', 'SUBMITTED', 'REVIEWED']),
    )
    const doneRepairs = sumMetricByStatuses(summary, 'repairItemsByStatus', new Set(['CONFIRMED', 'COMPLETED', 'PASSED']))

    if (!allRepairs.available) {
      repairStatus = 'unknown'
    } else if (allRepairs.total === 0) {
      repairStatus = 'not_started'
    } else if (blockedRepairs.total > 0) {
      repairStatus = 'blocked'
    } else if (activeRepairs.total > 0) {
      repairStatus = 'in_progress'
    } else if (doneRepairs.total > 0) {
      repairStatus = 'completed'
    } else {
      repairStatus = 'not_started'
    }
  }

  // 06. Nghiệm thu
  let acceptanceStatus: TimelineStatus = 'unknown'
  if (summaryError) {
    acceptanceStatus = 'unknown'
  } else if (!summaryLoading && summary) {
    const allRepairs = sumMetricByStatuses(summary, 'repairItemsByStatus')
    const pendingAcceptance = sumMetricByStatuses(
      summary,
      'repairItemsByStatus',
      new Set(['SUBMITTED', 'REVIEWED', 'PENDING_INSPECTION']),
    )
    const reworkAcceptance = sumMetricByStatuses(
      summary,
      'repairItemsByStatus',
      new Set(['CORRECTIONREQUIRED', 'CORRECTION_REQUIRED']),
    )
    const confirmedAcceptance = sumMetricByStatuses(summary, 'repairItemsByStatus', new Set(['CONFIRMED', 'COMPLETED', 'PASSED']))

    if (!allRepairs.available) {
      acceptanceStatus = 'unknown'
    } else if (reworkAcceptance.total > 0) {
      acceptanceStatus = 'supplement_required'
    } else if (pendingAcceptance.total > 0) {
      acceptanceStatus = 'waiting'
    } else if (confirmedAcceptance.total > 0 && confirmedAcceptance.total >= allRepairs.total) {
      acceptanceStatus = 'completed'
    } else if (confirmedAcceptance.total > 0) {
      acceptanceStatus = 'in_progress'
    } else {
      acceptanceStatus = 'not_started'
    }
  }

  // 07. Đóng vận hành (Authoritative from Backend only)
  let closureStatus: TimelineStatus = 'unknown'
  if (closureError && !project) {
    closureStatus = 'unknown'
  } else if (!closureLoading) {
    const opClosure = closure?.operationalClosure ?? project?.operationalClosure
    if (opClosure === 'CONFIRMED' || project?.status === 'CLOSED') {
      closureStatus = 'completed'
    } else if (opClosure === 'BASIS_INVALIDATED') {
      closureStatus = 'blocked'
    } else if (closure || project) {
      closureStatus = 'not_started'
    }
  }

  return [
    {
      id: 'handover',
      index: 0,
      numberLabel: '01',
      title: 'Bàn giao công trình',
      icon: 'file',
      status: handoverStatus,
      hasError: projectError,
    },
    {
      id: 'alignment',
      index: 1,
      numberLabel: '02',
      title: 'Xác nhận tim tuyến',
      icon: 'map',
      status: alignmentStatus,
      hasError: submissionError,
    },
    {
      id: 'drone',
      index: 2,
      numberLabel: '03',
      title: 'Bay Drone và thu thập dữ liệu',
      icon: 'drone',
      status: droneStatus,
      summaryLine: droneSummary,
      hasError: surveysError,
    },
    {
      id: 'analysis',
      index: 3,
      numberLabel: '04',
      title: 'Phân tích và thẩm định',
      icon: 'scan',
      status: analysisStatus,
      hasError: summaryError,
    },
    {
      id: 'repair',
      index: 4,
      numberLabel: '05',
      title: 'Điều phối và sửa chữa',
      icon: 'tool',
      status: repairStatus,
      hasError: summaryError,
    },
    {
      id: 'acceptance',
      index: 5,
      numberLabel: '06',
      title: 'Nghiệm thu',
      icon: 'shield',
      status: acceptanceStatus,
      hasError: summaryError,
    },
    {
      id: 'closure',
      index: 6,
      numberLabel: '07',
      title: 'Đóng vận hành',
      icon: 'flag',
      status: closureStatus,
      hasError: closureError,
    },
  ]
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  'FIELD.ASSIGNED': 'Giao nhiệm vụ hiện trường',
  'FIELD.REASSIGNED': 'Giao lại nhiệm vụ hiện trường',
  'FIELD.ACCEPTED': 'Tiếp nhận nhiệm vụ hiện trường',
  'FIELD.REJECTED': 'Từ chối nhiệm vụ hiện trường',
  'FIELD.STARTED': 'Bắt đầu đo đạc',
  'FIELD.SUBMITTED': 'Nộp kết quả đo đạc',
  'FIELD.SUPPLEMENT': 'Yêu cầu bổ sung kết quả đo đạc',
  'FIELD.REVIEWED': 'Đánh giá hồ sơ hiện trường',
  'FIELD.CANCELLED': 'Hủy nhiệm vụ hiện trường',
  'FIELD.IMPACT_CONTINUE': 'Tiếp tục nhiệm vụ bị ảnh hưởng',
  'FIELD.IMPACT_VERIFY': 'Xác minh nhiệm vụ bị ảnh hưởng',
  'REPAIR.PROPOSED': 'Đề xuất hạng mục sửa chữa',
  'REPAIR.APPROVED': 'Phê duyệt hạng mục sửa chữa',
  'REPAIR.ASSIGNED': 'Giao hạng mục sửa chữa',
  'REPAIR.SUBMITTED': 'Nộp kết quả sửa chữa',
  'REPAIR.PM_REVIEWED': 'Chỉ huy trưởng đánh giá hồ sơ sửa chữa',
  'REPAIR.CANCELLED': 'Hủy hạng mục sửa chữa',
  survey_task_created: 'Tạo nhiệm vụ khảo sát',
  survey_task_accept: 'Tiếp nhận nhiệm vụ khảo sát',
  survey_task_cancel: 'Hủy nhiệm vụ khảo sát',
  survey_task_decline: 'Từ chối nhiệm vụ khảo sát',
  survey_task_reassign: 'Điều phối lại nhiệm vụ khảo sát',
  survey_task_supplement: 'Yêu cầu bổ sung khảo sát',
  survey_dataset_submitted: 'Nộp bộ dữ liệu khảo sát',
  dataset_assessment_created: 'Ghi nhận đánh giá bộ dữ liệu',
  'AI_ATTEMPT.Ingested': 'Đã tiếp nhận kết quả AI thực',
  'AI_ATTEMPT.RetryableFailed': 'Lượt AI thực thất bại, có thể chạy lại',
  'AI_ATTEMPT.TerminalFailed': 'Lượt AI thực kết thúc với lỗi',
  'AI_ATTEMPT.Cancelled': 'Đã hủy lượt AI thực',
  processing_job_created: 'Tạo lượt xử lý AI',
  processing_job_retried: 'Chạy lại lượt xử lý AI',
  anh02_ai_mock_admitted: 'Tiếp nhận lượt AI mô phỏng',
  anh02_ai_mock_completed: 'Hoàn thành lượt AI mô phỏng',
  anh02_ai_mock_failed: 'Lượt AI mô phỏng thất bại',
  repair_attempt_intake: 'Tiếp nhận bản nộp sửa chữa',
  repair_attempt_supplement: 'Bổ sung bản nộp sửa chữa',
  repair_attempt_reviewed: 'Đánh giá lần nộp sửa chữa',
  repair_supplement_requested: 'Yêu cầu bổ sung sửa chữa',
  repair_final_confirmed: 'Xác nhận kết quả sửa chữa',
  repair_decision_corrected: 'Hiệu chỉnh quyết định sửa chữa',
  repair_review_requested: 'Yêu cầu đánh giá sửa chữa',
  repair_assessment: 'Đánh giá sửa chữa',
  repair_execution_start: 'Bắt đầu thi công',
  repair_execution_finish: 'Kết thúc thi công',
  baseline_selected: 'Ghi nhận lựa chọn baseline',
}

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? action
}

export function auditActorLabel(item: TimelineItem): string {
  if (item.actorKind === 'SYSTEM') return 'Hệ thống'
  if (item.actorKind === 'UNKNOWN') {
    if (item.actorUnavailableReason === 'ACCOUNT_UNAVAILABLE') return 'Tài khoản không còn khả dụng'
    if (item.actorUnavailableReason === 'ACTOR_NOT_RECORDED') return 'Chưa ghi nhận người thực hiện'
    return 'Chưa xác định'
  }
  return item.actorDisplay?.trim() || 'Chưa ghi nhận người thực hiện'
}

export function mapAuditEventToStage(item: TimelineItem): TimelineStageId {
  const action = item.action || ''
  const srcType = item.source?.type || ''
  if (
    action.startsWith('survey_') ||
    action === 'dataset_assessment_created' ||
    action === 'baseline_selected' ||
    srcType === 'SurveyRequest' ||
    srcType === 'SurveyDataVersion' ||
    srcType === 'DatasetAssessment' ||
    srcType === 'BaselineSelection'
  ) {
    return 'drone'
  }
  if (
    action.startsWith('AI_ATTEMPT') ||
    action.startsWith('processing_job') ||
    action.startsWith('anh02_ai') ||
    srcType === 'ProcessingJob' ||
    srcType === 'AiMockRun' ||
    srcType === 'AiVideoAttemptOutcome'
  ) {
    return 'analysis'
  }
  if (
    action === 'repair_final_confirmed' ||
    action === 'repair_attempt_reviewed' ||
    action === 'repair_decision_corrected' ||
    action === 'repair_review_requested' ||
    action === 'repair_assessment' ||
    action === 'REPAIR.PM_REVIEWED'
  ) {
    return 'acceptance'
  }
  if (
    action.startsWith('FIELD.') ||
    action.startsWith('REPAIR.') ||
    action.startsWith('repair_') ||
    srcType === 'FieldInspectionTask' ||
    srcType === 'RepairItem'
  ) {
    return 'repair'
  }
  return 'handover'
}
