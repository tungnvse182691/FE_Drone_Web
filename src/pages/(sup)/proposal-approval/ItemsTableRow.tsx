import React from 'react'
import { Check, Clock3, Info, RefreshCw, X, ZoomIn } from 'lucide-react'
import { ActionButton } from '@/components/arc/action-button/action-button'
import { TableCellTitle } from '../../../components/ui/DataTable'
import { Tooltip } from '../../../components/ui/Tooltip'
import { RepairItemDetail } from './types'

export interface ItemsTableRowProps {
  index: number
  item: RepairItemDetail
  isSupervisor: boolean
  onViewPhoto: (item: RepairItemDetail) => void
  onQuickApprove: (itemId: string) => void | Promise<void>
}

export const ItemsTableRow: React.FC<ItemsTableRowProps> = ({
  index,
  item,
  isSupervisor,
  onViewPhoto,
  onQuickApprove,
}) => {
  const isItemApproved = item.status === 'APPROVED'
  const isItemEvidence = item.status === 'REQUEST_EVIDENCE'
  const isItemReconsider = item.status === 'REQUEST_RECONSIDER'
  const isItemRejected = item.status === 'REJECTED'

  return (
    <tr>
      <td className="rg-stt-cell">{index}</td>

      {/* Mã & ảnh */}
      <td className="align-top">
        <div className="flex items-start gap-2.5">
          <Tooltip content="Xem ảnh và thông tin nguồn">
            <button
              type="button"
              onClick={() => onViewPhoto(item)}
              aria-label={`Xem hồ sơ nguồn ${item.item_code}`}
              className="w-10 h-10 rounded-xl overflow-hidden border border-[var(--rg-border)] shrink-0 cursor-pointer relative group/img bg-[var(--rg-surface-subtle)]"
            >
              {item.image_url && (
                <img
                  src={item.image_url}
                  alt=""
                  className="w-full h-full object-cover group-hover/img:scale-105 transition-transform"
                />
              )}
              <div className="absolute inset-0 bg-black/40 opacity-100 flex items-center justify-center transition-opacity text-white">
                <ZoomIn className="w-3.5 h-3.5" />
              </div>
            </button>
          </Tooltip>
          <div className="min-w-0">
            <div className="font-mono font-bold text-[var(--rg-text)] text-xs truncate">
              <span title={item.id}>{item.item_code}</span>
            </div>
            <div className="text-[11px] text-[#f97316] font-mono truncate mt-0.5">
              {item.defect_code}
            </div>
            {item.pilot_name && (
              <div className="text-[10px] text-[var(--rg-text-muted)] truncate mt-0.5">
                {item.pilot_name.replace('Kỹ sư UAV ', '')} ·{' '}
                {item.drone_model?.replace('DJI ', '') || 'M350'}
              </div>
            )}
          </div>
        </div>
      </td>

      {/* Vị trí & Lý trình */}
      <td className="align-top">
        <span className="inline-block bg-[var(--rg-surface-subtle)] px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold text-[#f97316] border border-[var(--rg-border)]">
          {item.chainage}
        </span>
        <span className="block text-[var(--rg-text-muted)] text-[11px] mt-1 leading-snug">
          {item.lane_info}
        </span>
      </td>

      {/* Hư hại & Đo đạc */}
      <td className="align-top">
        <TableCellTitle title={item.defect_title} meta={item.defect_measurements} />
      </td>

      {/* Phương án kỹ thuật */}
      <td className="align-top">
        <div className="text-[var(--rg-text)] font-medium text-xs leading-snug">
          {item.solution_title}
        </div>
        <div className="text-[var(--rg-text-muted)] text-[11px] mt-0.5">{item.solution_standard}</div>
        {isItemEvidence && (
          <div className="text-sky-400 text-[11px] font-medium flex items-center gap-1 mt-1.5 bg-sky-500/12 px-2 py-0.5 rounded border border-sky-500/35">
            <Info className="w-3 h-3 shrink-0" />
            <span>Cần bổ sung minh chứng</span>
          </div>
        )}
        {isItemReconsider && (
          <div className="text-amber-400 text-[11px] font-medium flex items-center gap-1 mt-1.5 bg-amber-500/12 px-2 py-0.5 rounded border border-amber-500/35">
            <RefreshCw className="w-3 h-3 shrink-0" />
            <span>Cần xem lại giải pháp</span>
          </div>
        )}
        {isItemRejected && item.supervisor_notes && (
          <div className="text-rose-400 text-[11px] flex items-start gap-1 mt-1.5 bg-rose-500/12 px-2 py-0.5 rounded border border-rose-500/35">
            <X className="w-3 h-3 shrink-0 mt-0.5" />
            <span>{item.supervisor_notes}</span>
          </div>
        )}
      </td>

      {/* Khối lượng */}
      <td className="align-top text-right whitespace-nowrap">
        <span className="font-mono font-bold text-[var(--rg-text)] text-xs block">
          {item.volume_display}
        </span>
        <span className="text-[11px] text-[var(--rg-text-muted)] block mt-0.5">
          {item.volume_sub}
        </span>
      </td>

      {/* Trạng thái */}
      <td className="align-top text-center whitespace-nowrap">
        {isItemApproved && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 font-semibold text-[11px] border border-emerald-500/35">
            <Check className="w-3 h-3" />
            Đã duyệt
          </span>
        )}
        {isItemEvidence && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-400 font-semibold text-[11px] border border-sky-500/35">
            <Info className="w-3 h-3" />
            Cần minh chứng
          </span>
        )}
        {isItemReconsider && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-400 font-semibold text-[11px] border border-amber-500/35">
            <RefreshCw className="w-3 h-3" />
            Cần khắc phục
          </span>
        )}
        {isItemRejected && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-400 font-semibold text-[11px] border border-rose-500/35">
            <X className="w-3 h-3" />
            Đã hủy
          </span>
        )}
        {item.status === 'NOT_APPLICABLE' && <span>{item.status_label}</span>}
        {item.status === 'PENDING' && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--rg-surface-subtle)] text-[var(--rg-text-secondary)] font-semibold text-[11px] border border-[var(--rg-border)]">
            <Clock3 className="w-3 h-3" />
            Chờ duyệt
          </span>
        )}
      </td>

      {/* Thao tác */}
      <td className="align-top text-center whitespace-nowrap">
        {isSupervisor && (item.status === 'PENDING' || item.approvalReadback) ? (
          <ActionButton
            label={item.approvalReadback ? "Đối chiếu quyết định đã gửi" : "Duyệt"}
            pendingLabel={item.approvalReadback ? "Đang đối chiếu" : "Đang duyệt"}
            successLabel="Đã duyệt"
            onAction={async () => { await onQuickApprove(item.id) }}
          />
        ) : <span>{item.status_label}</span>}
      </td>

      {/* Tổ thi công */}
      <td className="align-top">
        {item.assigned_crew || '—'}
      </td>
    </tr>
  )
}
