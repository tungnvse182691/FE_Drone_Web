import { REPAIR_ITEM_STATE_LABEL } from '../../(sup)/evidence-closeout/acceptanceLabels'

export const proposalModeLabel = (mode: string) =>
  mode === 'Normal' ? 'Thông thường' : mode === 'FastTrack' ? 'Xử lý nhanh' : 'Chưa có nhãn phương thức'

export const proposalStateLabel = (state: string) =>
  REPAIR_ITEM_STATE_LABEL[state] || 'Chưa có nhãn trạng thái'

export const proposalStatusLabel = (label: string) =>
  label.replace(/^Normal:/, 'Thông thường:').replace(/^Fast Track:/, 'Xử lý nhanh:')
