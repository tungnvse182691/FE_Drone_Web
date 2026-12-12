import React from 'react'
import {
  AlertTriangle,
  Link2,
  Edit2,
  Trash2
} from 'lucide-react'
import { SegmentItem } from './types'
import { formatQuantity } from '../../../utils/formatQuantity'
import { displayRouteDistance } from '../../../utils/projectDistanceDisplay'
import { stationKmLabel } from '../../../utils/proposalMapChainage'
import { segmentWidthRanges } from './segmentWidthDisplay'

export interface SidebarSegmentCardProps {
  segment: SegmentItem
  isSelected: boolean
  onSelect: () => void
  onSnap: () => void
  onEdit: () => void
  onDelete: () => void
  isReadOnly?: boolean
  widthProfile?: Parameters<typeof segmentWidthRanges>[1]
}

export const SidebarSegmentCard: React.FC<SidebarSegmentCardProps> = ({
  segment,
  isSelected,
  onSelect,
  onSnap,
  onEdit,
  onDelete,
  isReadOnly = false,
  widthProfile
}) => {
  const ranges = segmentWidthRanges(segment, widthProfile)
  const widths = ranges.map(range => range.width)
  const min = Math.min(...widths)
  const max = Math.max(...widths)
  const width = widths.length ? `${formatQuantity(min)}${min === max ? '' : ` – ${formatQuantity(max)}`} m` : 'Chưa có dữ liệu'
  return (
    <div
      onClick={onSelect}
      className={`p-3 rounded-xl border transition-all flex flex-col gap-2 cursor-pointer ${
        isSelected
          ? 'bg-[var(--selected-bg)] border-[var(--accent-border)] ring-2 ring-[var(--accent-border)] shadow-xs'
          : segment.hasGap
          ? 'bg-[var(--accent-subtle)] border-[var(--accent-border)]'
          : 'bg-[var(--surface-raised)] border-[var(--border)] hover:border-[var(--border-strong)]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            style={{ backgroundColor: segment.color }}
            className="w-3.5 h-3.5 rounded-full shrink-0 shadow-2xs border border-[var(--surface-raised)]"
          />
          <div className="flex flex-col">
            <span className="text-sm font-bold text-[var(--foreground)]">{segment.code}</span>
            <span className="tabular-nums text-xs font-medium text-[var(--accent-ink)]">
              {stationKmLabel(Math.round(segment.startKm * 1000))} – {stationKmLabel(Math.round(segment.endKm * 1000))}
            </span>
          </div>
        </div>

      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
        <span>Chiều dài: <strong>{displayRouteDistance(segment.lengthKm)}</strong></span>
        <span data-testid="segment-width-badge">Bề rộng: <strong>{width}</strong></span>
      </div>
      {/* Cảnh báo khoảng hở & Nút nối tiếp giáp */}
      {segment.hasGap && (
        <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-xs mt-1">
          <span className="flex items-center gap-1 text-xs font-semibold text-[var(--accent-ink)]">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            {segment.gapDistance && segment.gapDistance > 0
              ? `Hở ${formatQuantity(segment.gapDistance)} m so với đoạn trước`
              : `Chồng lấn ${formatQuantity(Math.abs(segment.gapDistance || 0))} m`}
          </span>
          {!isReadOnly && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onSnap()
              }}
              className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-[10px] font-bold shadow-2xs cursor-pointer flex items-center gap-1 transition-all active:scale-95"
              title="Khép kín khoảng hở với phân đoạn liền trước"
            >
              <Link2 className="w-3 h-3" />
              <span>Nối tiếp giáp</span>
            </button>
          )}
        </div>
      )}

      {!isReadOnly && (
        <div className="flex justify-end border-t border-[var(--border-subtle)] pt-1">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onEdit()
              }}
              className="p-1.5 hover:bg-[var(--surface-muted)] rounded-md text-[var(--text-secondary)] hover:text-[var(--accent-ink)] transition-colors cursor-pointer"
              title="Chỉnh sửa lý trình & thông số"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onDelete()
              }}
              className="p-1.5 hover:bg-[var(--surface-muted)] rounded-md text-[var(--text-secondary)] hover:text-[var(--danger)] transition-colors cursor-pointer"
              title="Xóa phân đoạn"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
