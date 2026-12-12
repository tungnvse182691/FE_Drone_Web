import React from 'react'
import {
  SplitSquareVertical,
  AlertTriangle,
  Link2,
  Check,
  Edit2,
  Trash2
} from 'lucide-react'
import { SegmentItem } from './types'
import { formatQuantity } from '../../../utils/formatQuantity'
import { displayRouteDistance } from '../../../utils/projectDistanceDisplay'

export interface SidebarSegmentCardProps {
  segment: SegmentItem
  isSelected: boolean
  onSelect: () => void
  onSnap: () => void
  onEdit: () => void
  onOpenSplit: () => void
  onDelete: () => void
  allowSplit?: boolean
  isReadOnly?: boolean
}

export const SidebarSegmentCard: React.FC<SidebarSegmentCardProps> = ({
  segment,
  isSelected,
  onSelect,
  onSnap,
  onEdit,
  onOpenSplit,
  onDelete,
  allowSplit = false,
  isReadOnly = false
}) => {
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
            <span title={segment.id} className="text-xs font-bold text-[var(--foreground)]">{segment.code}</span>
            <span className="font-mono text-xs font-bold text-[var(--accent-ink)]">
              Km {segment.startKm.toFixed(3)} - Km {segment.endKm.toFixed(3)}
            </span>
          </div>
        </div>

        {segment.hasGap ? (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-amber-50 text-amber-800 border-amber-300 flex items-center gap-1 animate-pulse">
            <AlertTriangle className="w-3 h-3 text-amber-600" />
            {segment.statusText}
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-emerald-50 text-emerald-700 border-emerald-200">
            {segment.statusText}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-slate-500 text-[11px]">
        <span className="bg-slate-100 px-2 py-0.5 rounded-full font-mono font-semibold text-slate-700">
          Dài: {displayRouteDistance(segment.lengthKm)}
        </span>
        <span className="bg-amber-50 text-amber-800 border border-amber-200/80 px-2 py-0.5 rounded-full font-mono font-bold" data-testid="segment-width-badge">
          Rộng:{' '}
          {segment.isVariableWidth
            ? 'Bề rộng thay đổi'
            : Number.isFinite(segment.roadWidthM) && segment.roadWidthM > 0
              ? `${formatQuantity(segment.roadWidthM)} m (±${formatQuantity(segment.roadWidthM / 2)} m)`
              : 'Chưa có dữ liệu'}
        </span>
      </div>

      {/* Cảnh báo khoảng hở & Nút nối tiếp giáp */}
      {segment.hasGap && (
        <div className="flex items-center justify-between p-2 rounded-lg bg-amber-50 border border-amber-200 text-xs mt-1">
          <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-800">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            {segment.gapDistance && segment.gapDistance > 0
              ? `Hở ${segment.gapDistance}m so với đoạn trước`
              : `Chồng lấn ${Math.abs(segment.gapDistance || 0)}m`}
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

      <div className="flex items-center justify-between pt-1 text-slate-500 text-xs border-t border-slate-100 mt-0.5">
        {segment.hasGap ? (
          <span className="flex items-center gap-1 text-[11px] text-amber-700 font-medium">
            <AlertTriangle className="w-3 h-3 text-amber-600" />
            Chưa khép kín
          </span>
        ) : (
          <span className="flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
            <Check className="w-3 h-3 text-emerald-600" />
            Tiếp giáp khép kín
          </span>
        )}
        {(!isReadOnly || allowSplit) && (
          <div className="flex items-center gap-1">
            {!isReadOnly && <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onEdit()
              }}
              className="p-1.5 hover:bg-amber-100/60 rounded-md text-slate-500 hover:text-[#8F7212] transition-colors cursor-pointer"
              title="Chỉnh sửa lý trình & thông số"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onOpenSplit()
              }}
              className="p-1.5 hover:bg-sky-100/60 rounded-md text-slate-500 hover:text-sky-700 transition-colors cursor-pointer"
              title="Tách phân đoạn này tại mốc Km"
            >
              <SplitSquareVertical className="w-3.5 h-3.5" />
            </button>

            {!isReadOnly && <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onDelete()
              }}
              className="p-1.5 hover:bg-rose-100/60 rounded-md text-slate-500 hover:text-rose-700 transition-colors cursor-pointer"
              title="Xóa phân đoạn"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>}
          </div>
        )}
      </div>
    </div>
  )
}
