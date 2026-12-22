import { fastTrackService } from '../../../api/services/fastTrackService'
import { evaluateDefectForNewPackage } from '../../../api/services/defectProposalEligibility'
import type { DefectItem } from './types'

export function dispatchPreparation(item: DefectItem) {
  if (!item.defectId || item.itemId) return { reason: 'Chưa có hồ sơ khiếm khuyết phù hợp để lập phương án.' }
  try {
    const pending = fastTrackService.pendingPreparation(item.projectId, item.defectId)
    if (pending.pipeline || pending.held) return { label: 'Tiếp tục phương án xử lý nhanh', pending }
  } catch {
    return { reason: 'Không đọc được lệnh lập phương án đang lưu.' }
  }
  const profilesStatus = !item.repairProfiles || item.repairProfilesIncomplete ? 'error' : 'ready'
  const verdict = evaluateDefectForNewPackage(
    item.defectStatus || item.status,
    item.repairProfiles,
    profilesStatus,
  )
  if (!verdict.eligible) {
    if (verdict.reason === 'ACTIVE_OR_CONFIRMED_REPAIR') {
      return { reason: 'Khiếm khuyết đã có hồ sơ sửa chữa hiện hành; tiếp tục xử lý tại gói sửa chữa tương ứng.' }
    }
    if (verdict.reason === 'DEFECT_NOT_OPEN') {
      return { reason: 'Khiếm khuyết không còn mở để lập phương án sửa chữa mới.' }
    }
    return { reason: 'Chưa đọc đủ hồ sơ sửa chữa.' }
  }
  return {
    label: 'Lập phương án sửa nhanh',
  }
}
