import type { DefectRepairProfile } from './repairWorkflowService'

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

/**
 * Xác định một khiếm khuyết có được phép xuất hiện trong danh sách chọn tạo gói sửa chữa mới hay không.
 * Dùng chung cho cả Gói sửa chữa Normal và Điều phối nhanh Fast Track.
 *
 * Nguyên tắc:
 * - Nếu chưa đọc được `defectProfiles` (`loading` hoặc `error`) → không mặc định coi là chưa có gói (`eligible: false`).
 * - Chỉ khiếm khuyết đang `OPEN` mới được chọn lập gói mới.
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
  if (String(defectStatus || '').toUpperCase() !== 'OPEN') {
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
