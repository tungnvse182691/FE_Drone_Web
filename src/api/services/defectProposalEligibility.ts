import type { DefectRepairProfile } from './repairWorkflowService'

const ALLOWED_DEFECT_STATUSES = new Set(['OPEN', 'VERIFIED'])

const CLOSED_DEFECT_STATUSES = new Set(['CLOSED', 'RESOLVED', 'REJECTED', 'COMPLETED'])

const BLOCKING_ITEM_STATES = new Set([
  'AwaitingApproval',
  'ReadyToAssign',
  'Assigned',
  'InProgress',
  'Submitted',
  'Reviewed',
  'CorrectionRequired',
  'Confirmed',
])

export type DefectProposalEligibility =
  | { eligible: true; reason: 'NO_PACKAGE' | 'ONLY_CANCELLED_HISTORY' }
  | {
      eligible: false
      reason: 'PROFILES_UNAVAILABLE' | 'DEFECT_NOT_OPEN' | 'ACTIVE_OR_CONFIRMED_REPAIR'
      blockingProfiles: DefectRepairProfile[]
      blockingItems: DefectRepairProfile['items']
    }

export type FastTrackListClassification =
  | 'ACTIVE_FAST_TRACK'
  | 'ELIGIBLE_FOR_NEW_PLAN'
  | 'KEEP_UNVERIFIED'
  | 'EXCLUDE_NORMAL_ONLY'
  | 'EXCLUDE_CLOSED'

/**
 * Xác định một khiếm khuyết có được phép xuất hiện trong danh sách chọn tạo gói sửa chữa mới hay không.
 * Dùng chung cho cả Gói sửa chữa Normal và Điều phối nhanh Fast Track.
 *
 * Căn cứ Backend (`RepairWorkflowRepository.Producing.cs` → `FreshAnchor`):
 * - Chỉ khiếm khuyết có trạng thái `OPEN` hoặc `VERIFIED` mới được phép tạo gói sửa chữa mới
 *   (`defect.Status is not (DefectStatus.Open or DefectStatus.Verified)` → 409 `repair_anchor_not_ready`).
 * - Nếu chưa đọc được `defectProfiles` (`loading` hoặc `error`) → fail-safe (`eligible: false`).
 * - Nhận diện cả hồ sơ `Normal` lẫn `FastTrack` (không chỉ lọc theo mode của màn hiện tại).
 * - Gói cũ chỉ gồm các hạng mục đã `Cancelled` KHÔNG chặn lập gói mới hợp lệ.
 * - Nhiệm vụ đo đạc `MEASURE_ONLY` không tạo `RepairPackage`, nên khiếm khuyết chỉ có đo đạc vẫn hợp lệ.
 */
export function evaluateDefectForNewPackage(
  defectStatus: string | undefined | null,
  profiles: DefectRepairProfile[] | undefined,
  profilesStatus: 'loading' | 'ready' | 'error',
): DefectProposalEligibility {
  if (profilesStatus !== 'ready' || !profiles) {
    return { eligible: false, reason: 'PROFILES_UNAVAILABLE', blockingProfiles: [], blockingItems: [] }
  }
  const normalizedStatus = String(defectStatus || '').toUpperCase()
  if (!ALLOWED_DEFECT_STATUSES.has(normalizedStatus)) {
    return { eligible: false, reason: 'DEFECT_NOT_OPEN', blockingProfiles: [], blockingItems: [] }
  }
  if (profiles.length === 0) {
    return { eligible: true, reason: 'NO_PACKAGE' }
  }

  const blockingProfiles: DefectRepairProfile[] = []
  const blockingItems: DefectRepairProfile['items'] = []
  for (const profile of profiles) {
    const activeItems = profile.items.filter((it) => BLOCKING_ITEM_STATES.has(it.state))
    const pendingEmptyPackage = profile.items.length === 0 && profile.allMandatoryResolved === false
    if (activeItems.length > 0 || pendingEmptyPackage) {
      blockingProfiles.push(profile)
      blockingItems.push(...activeItems)
    }
  }

  if (blockingProfiles.length > 0) {
    return { eligible: false, reason: 'ACTIVE_OR_CONFIRMED_REPAIR', blockingProfiles, blockingItems }
  }
  return { eligible: true, reason: 'ONLY_CANCELLED_HISTORY' }
}

/**
 * Phân loại bản ghi trong danh sách quản lý Điều phối nhanh (PM & SUP).
 * Phân biệt rõ điều kiện xuất hiện trong danh sách quản lý Fast Track với điều kiện lập gói mới:
 * - Hạng mục Fast Track hiện hành (`itemId` tồn tại, chưa hủy) luôn được giữ lại để phân công/theo dõi
 *   (kể cả khi khiếm khuyết từng có lịch sử Normal), trừ khi khiếm khuyết đã đóng và hạng mục đã Confirmed.
 * - Khiếm khuyết chưa có hạng mục Fast Track nhưng đang có gói Normal hiệu lực → LOẠI khỏi danh sách Fast Track.
 * - Khiếm khuyết đã đóng (`CLOSED`/`RESOLVED`/`REJECTED`) → LOẠI khỏi danh sách công việc hiện hành.
 * - Khiếm khuyết chưa có gói, chỉ có đo đạc `MEASURE_ONLY`, hoặc chỉ có gói đã `Cancelled` (và đang `OPEN`/`VERIFIED`) → GIỮ để lập phương án sửa nhanh.
 */
export function classifyDefectForFastTrackList(input: {
  itemId?: string | null
  status?: string | null
  defectStatus?: string | null
  repairProfiles?: DefectRepairProfile[]
  repairProfilesIncomplete?: boolean
}): FastTrackListClassification {
  const defectStatusUpper = String(input.defectStatus || '').toUpperCase()
  const rowStatusUpper = String(input.status || '').toUpperCase()

  if (input.itemId) {
    if (rowStatusUpper === 'CANCELLED') {
      return 'EXCLUDE_CLOSED'
    }
    if (CLOSED_DEFECT_STATUSES.has(defectStatusUpper) && rowStatusUpper === 'CONFIRMED') {
      return 'EXCLUDE_CLOSED'
    }
    return 'ACTIVE_FAST_TRACK'
  }

  if (!input.repairProfiles || input.repairProfilesIncomplete) {
    return 'KEEP_UNVERIFIED'
  }

  const effectiveDefectStatus = defectStatusUpper || rowStatusUpper
  if (CLOSED_DEFECT_STATUSES.has(effectiveDefectStatus)) {
    return 'EXCLUDE_CLOSED'
  }

  // Kiểm tra hồ sơ sửa chữa hiện có (bao gồm trường hợp SUP không đọc được defectStatus)
  let hasActiveNormal = false
  let hasActiveFastTrack = false
  let hasPendingEmptyPackage = false
  for (const profile of input.repairProfiles) {
    const activeItems = profile.items.filter((it) => BLOCKING_ITEM_STATES.has(it.state))
    for (const it of activeItems) {
      if (it.mode === 'FastTrack') hasActiveFastTrack = true
      else hasActiveNormal = true
    }
    if (profile.items.length === 0 && profile.allMandatoryResolved === false) {
      hasPendingEmptyPackage = true
    }
  }

  if ((hasActiveNormal || hasPendingEmptyPackage) && !hasActiveFastTrack) {
    return 'EXCLUDE_NORMAL_ONLY'
  }

  if (effectiveDefectStatus && !ALLOWED_DEFECT_STATUSES.has(effectiveDefectStatus)) {
    return 'EXCLUDE_CLOSED'
  }

  // SUP không có defectStatus và gói chỉ còn hạng mục Cancelled (không có hạng mục FT hiện hành) → không hiển thị tạo mới
  if (!effectiveDefectStatus && !hasActiveFastTrack) {
    return 'EXCLUDE_CLOSED'
  }

  return 'ELIGIBLE_FOR_NEW_PLAN'
}

export function isFastTrackListIncluded(classification: FastTrackListClassification): boolean {
  return classification === 'ACTIVE_FAST_TRACK' || classification === 'ELIGIBLE_FOR_NEW_PLAN' || classification === 'KEEP_UNVERIFIED'
}
