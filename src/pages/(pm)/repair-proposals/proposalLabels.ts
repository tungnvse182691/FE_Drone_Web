import { REPAIR_ITEM_STATE_LABEL } from '../../(sup)/evidence-closeout/acceptanceLabels'

export const proposalModeLabel = (mode: string) =>
  mode === 'Normal' ? 'Thông thường' : mode === 'FastTrack' ? 'Xử lý nhanh' : 'Chưa có nhãn phương thức'

export const proposalStateLabel = (state: string) =>
  REPAIR_ITEM_STATE_LABEL[state] || 'Chưa có nhãn trạng thái'

const repairResults: Record<string, string> = {
  CONFIRMED: 'Đã xác nhận kết quả sửa chữa',
  REPORTED_AWAITING_REVIEW: 'Đã báo cáo sửa chữa, chờ đánh giá',
  UNREPAIRED: 'Chưa sửa chữa',
}
export const proposalResultLabel = (result?: string | null) =>
  repairResults[result?.toUpperCase() ?? ''] ?? 'Chưa xác định kết quả'

export const proposalStatusLabel = (label: string) =>
  label.replace(/^Normal:/, 'Thông thường:').replace(/^Fast Track:/, 'Xử lý nhanh:')
