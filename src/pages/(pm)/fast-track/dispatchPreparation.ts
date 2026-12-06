import { fastTrackService } from '../../../api/services/fastTrackService'
import type { DefectItem } from './types'

export function dispatchPreparation(item: DefectItem) {
  if (!item.defectId || item.itemId) return { reason: 'Chưa có hồ sơ khiếm khuyết phù hợp để lập phương án.' }
  try {
    const pending = fastTrackService.pendingPreparation(item.projectId, item.defectId)
    if (pending.pipeline || pending.held) return { label: 'Tiếp tục phương án xử lý nhanh', pending }
  } catch {
    return { reason: 'Không đọc được lệnh lập phương án đang lưu.' }
  }
  if (!item.repairProfiles || item.repairProfilesIncomplete) return { reason: 'Chưa đọc đủ hồ sơ sửa chữa.' }
  return {
    label: 'Lập phương án FastTrack',
    reason: item.repairProfiles.length
      ? 'Đã có hồ sơ sửa chữa. Kiểm tra gói và phạm vi hiện có trước khi lập phương án.'
      : undefined,
  }
}
