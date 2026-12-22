import type { RepairExecutionTime } from './acceptanceService'

export type ExecutionMilestoneStatus = 'VERIFIED' | 'CLAIMED_UNVERIFIED' | 'SERVER_ONLY' | 'MISSING'

export interface ResolvedExecutionMilestone {
  /** Timestamp dùng để hiển thị chính (verifiedOriginalAt/attempt time nếu đã xác minh; claimedAt nếu Crew khai báo chưa xác minh). */
  displayAt: string | null
  status: ExecutionMilestoneStatus
  verifiedAt: string | null
  claimedAt: string | null
  serverReceivedAt: string | null
  provenance: string | null
  durableSynced: boolean
}

export interface ResolvedAttemptExecutionTime {
  performed: boolean
  unperformedReason: string | null
  start: ResolvedExecutionMilestone
  finish: ResolvedExecutionMilestone
  hasUnverifiedClaim: boolean
}

export type ExecutionPatternCode =
  | 'ONLINE'
  | 'NORMAL_OFFLINE'
  | 'HYBRID'
  | 'FULL_SIGNED'
  | 'MIXED'
  | 'INCOMPLETE'
  | 'UNKNOWN'

export interface ExecutionPatternInfo {
  code: ExecutionPatternCode
  /** Nhãn tiếng Việt kèm enum để dễ đối chiếu với Mobile khi kiểm thử. */
  label: string
  /** Nhãn ngắn gọn cho thẻ danh sách. */
  shortLabel: string
  /** Có đủ căn cứ phân loại đáng tin cậy từ BE hay không. */
  determinable: boolean
}

export const UNVERIFIED_CLAIM_LABEL = 'Thời gian do đội thi công khai báo, chưa được xác minh.'

export interface AttemptTimeLike {
  id?: string | null
  taskId?: string | null
  performed?: boolean | null
  unperformedReason?: string | null
  startedAt?: string | null
  finishedAt?: string | null
  timeProvenance?: string | null
}

/**
 * Kiểm tra `executionTime` trên item có thuộc đúng `attempt` đang xét hay không.
 * Tuyệt đối không mượn thời gian của attempt hiện tại gán cho attempt cũ khác ID.
 */
export function executionTimeMatchesAttempt(
  attempt: AttemptTimeLike | null | undefined,
  executionTime: RepairExecutionTime | null | undefined,
  isSoleAttemptForTask = false,
): boolean {
  if (!executionTime || !attempt) return false
  const etAttemptId = executionTime.attempt?.attemptId
  if (etAttemptId && attempt.id) {
    return etAttemptId === attempt.id
  }
  if (isSoleAttemptForTask && executionTime.taskId && attempt.taskId) {
    return executionTime.taskId === attempt.taskId
  }
  return false
}

function resolveMilestone(
  attemptTimestamp: string | null | undefined,
  event:
    | {
        claimedAt?: string | null
        serverReceivedAt?: string | null
        verifiedOriginalAt?: string | null
        timeProvenance?: string | null
        sync?: { state: string; durableAcknowledgment: boolean } | null
      }
    | null
    | undefined,
  fallbackProvenance?: string | null,
): ResolvedExecutionMilestone {
  const verifiedAt = attemptTimestamp?.trim() || event?.verifiedOriginalAt?.trim() || null
  const claimedAt = event?.claimedAt?.trim() || null
  const serverReceivedAt = event?.serverReceivedAt?.trim() || null
  const provenance = event?.timeProvenance?.trim() || fallbackProvenance?.trim() || null
  const durableSynced = Boolean(event?.sync?.durableAcknowledgment)

  if (verifiedAt) {
    return {
      displayAt: verifiedAt,
      status: 'VERIFIED',
      verifiedAt,
      claimedAt,
      serverReceivedAt,
      provenance,
      durableSynced,
    }
  }
  if (claimedAt) {
    return {
      displayAt: claimedAt,
      status: 'CLAIMED_UNVERIFIED',
      verifiedAt: null,
      claimedAt,
      serverReceivedAt,
      provenance,
      durableSynced,
    }
  }
  if (serverReceivedAt) {
    return {
      displayAt: null,
      status: 'SERVER_ONLY',
      verifiedAt: null,
      claimedAt: null,
      serverReceivedAt,
      provenance,
      durableSynced,
    }
  }
  return {
    displayAt: null,
    status: 'MISSING',
    verifiedAt: null,
    claimedAt: null,
    serverReceivedAt: null,
    provenance,
    durableSynced,
  }
}

/**
 * Chuẩn hóa thời gian START/FINISH của một lượt thi công theo contract Backend:
 * - Ưu tiên giờ đã xác minh (`attempt.startedAt/finishedAt` hoặc `executionTime.start/finish.verifiedOriginalAt`).
 * - Nếu chưa xác minh nhưng `executionTime` khớp đúng lượt thi công và có `claimedAt`, trả về trạng thái
 *   `CLAIMED_UNVERIFIED` để UI hiển thị kèm cảnh báo chưa xác minh (không nâng thành verified).
 * - Không lấy `serverReceivedAt` thay thế cho giờ thi công thực tế; giữ riêng ở `serverReceivedAt`.
 * - Nếu `attempt.performed === false`, đánh dấu chưa thực hiện thi công, không coi là lỗi thiếu dữ liệu.
 */
export function resolveAttemptExecutionTime(
  attempt: AttemptTimeLike | null | undefined,
  executionTime: RepairExecutionTime | null | undefined,
  isSoleAttemptForTask = false,
): ResolvedAttemptExecutionTime {
  if (attempt && attempt.performed === false) {
    const empty: ResolvedExecutionMilestone = {
      displayAt: null,
      status: 'MISSING',
      verifiedAt: null,
      claimedAt: null,
      serverReceivedAt: null,
      provenance: attempt.timeProvenance ?? null,
      durableSynced: false,
    }
    return {
      performed: false,
      unperformedReason: attempt.unperformedReason?.trim() || null,
      start: empty,
      finish: empty,
      hasUnverifiedClaim: false,
    }
  }

  const matched = executionTimeMatchesAttempt(attempt, executionTime, isSoleAttemptForTask) ? executionTime : null
  const start = resolveMilestone(attempt?.startedAt, matched?.start, attempt?.timeProvenance)
  const finish = resolveMilestone(attempt?.finishedAt, matched?.finish, attempt?.timeProvenance)
  return {
    performed: true,
    unperformedReason: null,
    start,
    finish,
    hasUnverifiedClaim: start.status === 'CLAIMED_UNVERIFIED' || finish.status === 'CLAIMED_UNVERIFIED',
  }
}

/**
 * Phân loại hình thức thực hiện & nguồn thời gian dựa thuần túy trên readback Backend:
 * - Fast Track: đọc `executionTime.fastTrack.timeReconciliation.eventPattern` (ONLINE / FULL_SIGNED / MIXED / INCOMPLETE).
 *   Không suy diễn HYBRID từ `supportedWorkflow === 'HYBRID'` nếu không có nguồn assessment ký offline thực tế.
 * - Normal: tách riêng với Fast Track; chỉ xác định Online vs Offline từ `timeProvenance`, `sync.durableAcknowledgment`
 *   hoặc `normalOfflineReview`.
 */
export function classifyExecutionPattern(
  mode: string | null | undefined,
  executionTime: RepairExecutionTime | null | undefined,
): ExecutionPatternInfo {
  if (!executionTime) {
    return {
      code: 'UNKNOWN',
      label: 'Chưa đủ dữ liệu xác định',
      shortLabel: 'Chưa xác định',
      determinable: false,
    }
  }

  const normalizedMode = String(mode || '').trim()

  if (normalizedMode === 'FastTrack') {
    const pattern = executionTime.fastTrack?.timeReconciliation?.eventPattern?.trim().toUpperCase()
    if (pattern === 'FULL_SIGNED') {
      return {
        code: 'FULL_SIGNED',
        label: 'Ký ngoại tuyến toàn phần (FULL_SIGNED)',
        shortLabel: 'FULL_SIGNED',
        determinable: true,
      }
    }
    if (pattern === 'MIXED') {
      return {
        code: 'MIXED',
        label: 'Kết hợp nguồn thời gian (MIXED)',
        shortLabel: 'MIXED',
        determinable: true,
      }
    }
    if (pattern === 'ONLINE') {
      const ftAny = executionTime.fastTrack as Record<string, unknown> | null | undefined
      const hasSignedAssessment =
        ftAny?.assessmentSource === 'SIGNED_CLAIM' ||
        Boolean(ftAny?.signedAssessmentAdmissionId)
      if (hasSignedAssessment) {
        return {
          code: 'HYBRID',
          label: 'Kết hợp (Hybrid)',
          shortLabel: 'Hybrid',
          determinable: true,
        }
      }
      return {
        code: 'ONLINE',
        label: 'Trực tuyến (Online)',
        shortLabel: 'Online',
        determinable: true,
      }
    }
    if (pattern === 'INCOMPLETE') {
      return {
        code: 'INCOMPLETE',
        label: 'Chưa đủ dữ liệu xác định (INCOMPLETE)',
        shortLabel: 'Chưa đủ dữ liệu',
        determinable: true,
      }
    }

    // Fallback khi BE chưa có timeReconciliation nhưng có dữ liệu start/finish thực tế
    const startSynced = Boolean(executionTime.start?.sync?.durableAcknowledgment)
    const finishSynced = Boolean(executionTime.finish?.sync?.durableAcknowledgment)
    const startOnline = executionTime.start?.timeProvenance === 'VERIFIED_ONLINE' && !startSynced
    const finishOnline = executionTime.finish?.timeProvenance === 'VERIFIED_ONLINE' && !finishSynced

    if (startSynced && finishSynced) {
      return {
        code: 'FULL_SIGNED',
        label: 'Ký ngoại tuyến toàn phần (FULL_SIGNED)',
        shortLabel: 'FULL_SIGNED',
        determinable: true,
      }
    }
    if ((startSynced && finishOnline) || (startOnline && finishSynced)) {
      return {
        code: 'MIXED',
        label: 'Kết hợp nguồn thời gian (MIXED)',
        shortLabel: 'MIXED',
        determinable: true,
      }
    }
    if (startOnline && finishOnline) {
      return {
        code: 'ONLINE',
        label: 'Trực tuyến (Online)',
        shortLabel: 'Online',
        determinable: true,
      }
    }

    return {
      code: 'UNKNOWN',
      label: 'Chưa đủ dữ liệu xác định',
      shortLabel: 'Chưa xác định',
      determinable: false,
    }
  }

  // Normal mode (không áp dụng phân loại Fast Track sang Normal)
  const startSynced = Boolean(executionTime.start?.sync?.durableAcknowledgment)
  const finishSynced = Boolean(executionTime.finish?.sync?.durableAcknowledgment)
  const normalOfflineDecision =
    executionTime.normalOfflineReview?.eligible === true ||
    executionTime.normalOfflineReview?.currentDecision?.basis === 'NORMAL_OFFLINE_EVIDENCE_V1'
  const hasUncertain =
    executionTime.start?.timeProvenance === 'UNCERTAIN' ||
    executionTime.finish?.timeProvenance === 'UNCERTAIN'

  if (startSynced || finishSynced || normalOfflineDecision || hasUncertain) {
    return {
      code: 'NORMAL_OFFLINE',
      label: 'Ngoại tuyến (Offline)',
      shortLabel: 'Offline',
      determinable: true,
    }
  }

  if (
    executionTime.start?.timeProvenance === 'VERIFIED_ONLINE' &&
    executionTime.finish?.timeProvenance === 'VERIFIED_ONLINE'
  ) {
    return {
      code: 'ONLINE',
      label: 'Trực tuyến (Online)',
      shortLabel: 'Online',
      determinable: true,
    }
  }

  return {
    code: 'UNKNOWN',
    label: 'Chưa đủ dữ liệu xác định',
    shortLabel: 'Chưa xác định',
    determinable: false,
  }
}
