import { displayStatus } from './alignmentLabels'
import { formatQuantity } from '../../../utils/formatQuantity'
import { displayRouteDistance } from '../../../utils/projectDistanceDisplay'
import React, { useState } from 'react'
import {
  SplitSquareVertical,
  Sparkles,
  GitBranch,
  Plus,
  Trash2,
  Upload,
  Lock
} from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { RgSelect } from '../../../components/ui/FormControls'
import { SegmentItem, BranchItem } from './types'
import { SidebarSegmentCard } from './SidebarSegmentCard'

export interface SidebarSegmentsTabProps {
  routeLabel?: string
  draftContentSaved?: boolean
  segmentPlanning?: boolean
  segmentSetStatus?: string
  segments: SegmentItem[]
  selectedSegmentId: string | null
  onSelectSegment: (seg: SegmentItem) => void
  splitDistance: number
  onSetSplitDistance: (val: number) => void
  splitSortOrder: 'asc' | 'desc'
  onSetSplitSortOrder: (val: 'asc' | 'desc') => void
  onApplyAutoSplit: () => void
  onOpenAddSegmentModal: () => void
  onSelectAllRoute: () => void
  currentCoords?: [number, number][]
  currentKmPoints: number[]
  importedLengthKm: number
  slabLengthM: number | string
  onOpenSplitModal: (seg: SegmentItem) => void
  onEditSegment: (seg: SegmentItem) => void
  onDeleteSegment: (id: string) => void
  onSnapSegment: (id: string) => void
  // Quản lý Tuyến nhánh
  branches?: BranchItem[]
  selectedTargetType?: 'MAINLINE' | string
  onSelectTargetType?: (type: 'MAINLINE' | string) => void
  onOpenAddBranchModal?: () => void
  onDeleteBranch?: (branchId: string) => void
  onClearAllSegments?: () => void
  onClearMainline?: () => void
  onOpenImportModal?: () => void
  mainlineLengthKm?: number
  alignmentStatus?: 'DRAFT' | 'PENDING_APPROVAL' | 'SUBMITTED' | 'REJECTED' | 'CONFIRMED'
  isSupervisor?: boolean
}

export const SidebarSegmentsTab: React.FC<SidebarSegmentsTabProps> = ({
  segments,
  routeLabel,
  draftContentSaved = false,
  segmentPlanning = false, segmentSetStatus,
  selectedSegmentId,
  onSelectSegment,
  splitDistance,
  onSetSplitDistance,
  splitSortOrder,
  onSetSplitSortOrder,
  onApplyAutoSplit,
  onOpenAddSegmentModal,
  onSelectAllRoute,
  currentCoords = [],
  currentKmPoints,
  importedLengthKm,
  slabLengthM,
  onOpenSplitModal,
  onEditSegment,
  onDeleteSegment,
  onSnapSegment,
  branches = [],
  selectedTargetType = 'MAINLINE',
  onSelectTargetType,
  onOpenAddBranchModal,
  onDeleteBranch,
  onClearAllSegments,
  onClearMainline,
  onOpenImportModal,
  mainlineLengthKm,
  alignmentStatus = 'DRAFT',
  isSupervisor = false
}) => {
  const isAllSelected = selectedSegmentId === 'ALL'
  const isMain = selectedTargetType === 'MAINLINE'
  const totalLen = segments.reduce((sum, s) => sum + (s.lengthKm || 0), 0) || (importedLengthKm || 0.0)
  const displayMainlineKm = mainlineLengthKm || importedLengthKm || 0.0
  const mainlineLenText = displayRouteDistance(displayMainlineKm)

  const isConfirmed = alignmentStatus === 'CONFIRMED'
  const isPending = alignmentStatus === 'PENDING_APPROVAL'
  const isLocked = isConfirmed || isPending || alignmentStatus === 'SUBMITTED'
  const canEdit = !isLocked && !isSupervisor && ['DRAFT','REJECTED'].includes(alignmentStatus)
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null)

  return (
    <>
      {/* KHỐI THIẾT LẬP GỌN (Gộp Đối tượng Tuyến + Chia đoạn theo cự ly Km thành 1 thẻ liền mạch có divider) */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/75 divide-y divide-[var(--border-subtle)]">
        {/* Phần 1: Đối tượng Tuyến */}
        <div className="px-3 py-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--foreground)] flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" />
              <span>Đối tượng Tuyến</span>
            </span>
            <div className="flex items-center gap-1.5">
              {canEdit && selectedTargetType !== 'MAINLINE' && onDeleteBranch && (
                <button
                  type="button"
                  onClick={() => {
                    const br = branches.find((b) => b.id === selectedTargetType)
                    setConfirmState({
                      title: 'Xóa tuyến nhánh',
                      message: `Bạn có chắc muốn xóa tuyến nhánh [${br?.name || ''}] để nhập lại không?`,
                      onConfirm: () => onDeleteBranch(selectedTargetType),
                    })
                  }}
                  className="text-[11px] font-bold text-rose-600 hover:text-rose-800 flex items-center gap-1 bg-rose-500/10 hover:bg-rose-500/20 px-2 py-0.5 rounded-md border border-rose-500/30 transition-colors cursor-pointer"
                  title="Xóa tuyến nhánh này nếu nhập sai muốn nhập lại"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Xóa nhánh này</span>
                </button>
              )}
              {canEdit && selectedTargetType === 'MAINLINE' && onClearMainline && currentCoords.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmState({
                      title: 'Xóa toàn bộ tim tuyến chính',
                      message: 'Bạn có chắc chắn muốn xóa toàn bộ tim tuyến trục chính và các mốc lý trình của dự án này không? Bản đồ sẽ trở về trạng thái trống để bạn nhập hoặc vẽ lại từ đầu.',
                      onConfirm: () => onClearMainline(),
                    })
                  }}
                  className="text-[11px] font-bold text-rose-600 hover:text-rose-800 flex items-center gap-1 bg-rose-500/10 hover:bg-rose-500/20 px-2 py-0.5 rounded-md border border-rose-500/30 transition-colors cursor-pointer"
                  title="Xóa toàn bộ tim tuyến chính để nhập hoặc vẽ lại từ đầu"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Xóa tuyến chính</span>
                </button>
              )}
              {canEdit && onOpenAddBranchModal && (
                <button
                  type="button"
                  onClick={onOpenAddBranchModal}
                  className="text-[11px] font-bold text-[var(--accent-ink)] hover:underline flex items-center gap-1 bg-[var(--accent-subtle)] px-2 py-0.5 rounded-md border border-[var(--accent-border)] transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Tạo tuyến nhánh</span>
                </button>
              )}
            </div>
          </div>

          {!isMain && (
            <p
              role="note"
              data-testid="branch-local-preview-note"
              className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] leading-snug text-amber-800 dark:text-amber-300"
            >
              Nhánh hiện chỉ xem trước cục bộ, chưa lưu máy chủ. Lưu/trình/xác nhận nhánh cần form native với tuyến cha hiện hành, hệ tuyến và CRS phù hợp; Web chưa hỗ trợ form này.
            </p>
          )}

          <RgSelect
            hideLabel
            label="Đối tượng tuyến"
            value={selectedTargetType}
            onValueChange={(val) => onSelectTargetType?.(val)}
            options={[
              {
                value: 'MAINLINE',
                label: `${routeLabel || 'Trục chính'} ${currentCoords.length === 0 ? '(Chưa có tim tuyến)' : `(${mainlineLenText})`}`,
              },
              ...branches.map((b) => ({
                value: b.id,
                label: `${b.name} (${displayRouteDistance(b.lengthKm)} · rẽ tại ${b.branchStationText})`,
              })),
            ]}
          />
        </div>

        {/* Phần 2: Chia đoạn theo cự ly Km */}
        <div className="px-3 py-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--foreground)] flex items-center gap-1.5">
              <SplitSquareVertical className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" />
              <span>Chia đoạn theo cự ly Km</span>
            </span>
            <span className="text-[11px] font-mono text-[var(--text-muted)] font-semibold whitespace-nowrap">
              Dài: {displayRouteDistance(importedLengthKm)}
            </span>
          </div>

          {isLocked && !segmentPlanning ? (
            <div className="px-2.5 py-1.5 bg-emerald-500/10 border border-emerald-500/30 rounded-lg flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
              <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                {isConfirmed
                  ? 'Hình học tuyến đã được xác nhận.'
                  : 'Hồ sơ tim tuyến đang chờ Giám sát xác nhận.'}
              </span>
            </div>
          ) : isSupervisor ? (
            <div className="px-2.5 py-1.5 bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg flex items-center gap-2 text-xs text-[var(--text-secondary)] font-medium">
              <Lock className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
              <span>
                {currentCoords.length === 0
                  ? 'Chế độ Giám sát: Đang chờ Chỉ huy trưởng PM nạp tệp tim tuyến và chia phân đoạn.'
                  : 'Chế độ Giám sát: Hồ sơ tim tuyến đang ở bản nháp do PM quản lý. Giám sát sẽ thẩm duyệt khi PM gửi trình duyệt.'}
              </span>
            </div>
          ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div className="relative flex items-center">
                <input
                  type="number"
                  step="0.05"
                  min="0.01"
                  max="50"
                  value={Number.isFinite(splitDistance) ? splitDistance : ''}
                  onChange={(e) => onSetSplitDistance(parseFloat(e.target.value))}
                  className="w-full h-8.5 pl-3 pr-14 bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg font-mono text-xs font-bold text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  placeholder="Nhập km..."
                />
                <span className="absolute right-2.5 text-[11px] text-[var(--text-muted)] font-medium pointer-events-none">
                  km/đoạn
                </span>
              </div>

              <select
                value={splitSortOrder}
                onChange={(e) => onSetSplitSortOrder(e.target.value as any)}
                className="h-8.5 px-2 bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg text-xs font-medium text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] cursor-pointer"
              >
                <option value="asc">Km tăng dần</option>
                <option value="desc">Km giảm dần</option>
              </select>
            </div>

            {/* Nút chọn nhanh cự ly mẫu */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="text-[10px] text-[var(--text-muted)] font-semibold shrink-0">Mẫu:</span>
              {[0.2, 0.25, 0.5, 1.0, 2.5, 5.0].map((kmVal) => (
                <button
                  key={kmVal}
                  type="button"
                  onClick={() => {
                    onSetSplitDistance(kmVal)
                    setTimeout(() => onApplyAutoSplit(), 50)
                  }}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-all cursor-pointer shrink-0 border ${
                    splitDistance === kmVal
                      ? '[background:var(--cta-bg)] text-[var(--cta-fg)] border-transparent shadow-2xs'
                      : 'bg-[var(--surface-raised)] border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--accent)]'
                  }`}
                >
                  {displayRouteDistance(kmVal)}
                </button>
              ))}
            </div>

            {/* Chỉ giữ nút Áp dụng chia đoạn */}
            <div>
              <button
                type="button"
                onClick={onApplyAutoSplit}
                className="w-full h-8.5 rounded-lg [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] text-xs font-bold transition-colors shadow-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-98"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Áp dụng chia đoạn tự động</span>
              </button>
            </div>
          </>
          )}
        </div>
      </div>

      {/* DANH SÁCH PHÂN ĐOẠN (Cuộn trực tiếp theo vùng cuộn duy nhất của AlignmentSidebar) */}
      <div className="flex flex-col gap-2">
        {/* CARD TOÀN TUYẾN (DÀNH CHO CẢ TUYẾN CHÍNH LẪN TUYẾN NHÁNH) */}
        {(() => {
          const isMain = selectedTargetType === 'MAINLINE'
          const curBranch = !isMain ? branches.find((b) => b.id === selectedTargetType) : null
          const hasCoords = isMain ? currentCoords.length > 0 || segments.length > 0 || importedLengthKm > 0 : true
          const title = isMain
            ? hasCoords
              ? `Toàn tuyến chính: ${routeLabel || 'Chưa có tên tuyến'} (${mainlineLenText})`
              : `Toàn tuyến chính (Chưa có tim tuyến)`
            : `Toàn tuyến nhánh: ${curBranch?.name || 'Tuyến nhánh'}`
          const subTitle = isMain
            ? !hasCoords
              ? `Chưa có dữ liệu tim đường • Bấm "Nhập Tuyến / Tọa độ" để nạp`
              : segmentSetStatus
              ? segmentSetStatus === 'PREVIEW' ? 'Chưa lưu bản xem trước phân đoạn' : isConfirmed ? '' : `Bộ phân đoạn ${displayStatus(segmentSetStatus)}`
              : isConfirmed
              ? 'Hình học đã xác nhận • Các khoảng bề rộng chỉ là dữ liệu kỹ thuật'
              : alignmentStatus === 'SUBMITTED'
              ? 'Hồ sơ đã trình • Nội dung chỉ đọc; chờ Giám sát xác nhận'
              : draftContentSaved
              ? 'Tọa độ và thông số đã lưu; chưa được Giám sát xác nhận'
              : segments.length > 0
              ? `Bản chỉnh ${segments.length} phân đoạn • Chờ xác minh máy chủ`
              : `Chưa phân đoạn • Vui lòng chọn cự ly và bấm "Áp dụng chia đoạn tự động"`
            : `Tổng chiều dài ${displayRouteDistance(curBranch?.lengthKm ?? NaN)} • ${formatQuantity(segments.length)} phân đoạn • Rẽ tại ${curBranch?.branchStationText || ''}`

          return (
            <div
              onClick={onSelectAllRoute}
              className={`p-3 rounded-xl border transition-all cursor-pointer flex flex-col gap-1.5 ${
                isAllSelected
                  ? 'bg-[var(--selected-bg)] border-[var(--accent-border)] shadow-xs ring-1 ring-[var(--accent-border)]'
                  : 'bg-[var(--surface-raised)] border-[var(--border)] hover:border-[var(--accent-border)]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-3.5 h-3.5 rounded-full shrink-0 ${
                      isMain ? (hasCoords ? 'bg-[var(--accent)]' : 'bg-[var(--text-muted)]') : 'bg-[var(--accent-strong)]'
                    }`}
                  />
                  <span className="font-bold text-xs text-[var(--foreground)] truncate">
                    {title}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {isMain && !hasCoords ? (
                    <span className="inline-flex items-center h-5 text-[10px] font-bold px-2 rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 leading-none">
                      CHƯA CÓ TIM TUYẾN
                    </span>
                  ) : isMain && isConfirmed ? (
                    <span className="inline-flex items-center h-5 text-[10px] font-bold px-2 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 leading-none">
                      {segmentSetStatus ? `Bộ phân đoạn ${displayStatus(segmentSetStatus)}` : 'HÌNH HỌC ĐÃ XÁC NHẬN'}
                    </span>
                  ) : segments.length > 0 ? (
                    <span className="inline-flex items-center h-5 text-[10px] font-bold px-2 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 leading-none">
                      {alignmentStatus === 'SUBMITTED' ? 'HỒ SƠ ĐÃ TRÌNH' : draftContentSaved ? 'BẢN NHÁP ĐÃ LƯU' : 'BẢN CHỈNH'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center h-5 text-[10px] font-bold px-2 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 leading-none">
                      CHƯA CHIA ĐOẠN
                    </span>
                  )}
                  {!isMain && curBranch && onDeleteBranch && canEdit && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setConfirmState({
                          title: 'Xóa tuyến nhánh',
                          message: `Bạn có chắc muốn xóa tuyến nhánh [${curBranch.name}] để nhập lại không?`,
                          onConfirm: () => onDeleteBranch(curBranch.id),
                        })
                      }}
                      className="p-1 hover:bg-rose-100/80 rounded-md text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                      title="Xóa tuyến nhánh này nếu nhập sai muốn nhập lại"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {subTitle && <div className="text-[11px] text-[var(--text-secondary)] leading-relaxed">{subTitle}</div>}

              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                <span className="truncate">Nhấn để chọn toàn bộ tuyến trên bản đồ</span>
                <span className="font-mono font-bold text-[var(--accent-ink)] whitespace-nowrap shrink-0">
                  {isAllSelected ? '● Đang chọn toàn tuyến' : 'Xem toàn tuyến'}
                </span>
              </div>
            </div>
          )
        })()}

        {/* TIÊU ĐỀ PHÂN ĐOẠN CHI TIẾT */}
        <div className="flex items-center justify-between px-1 pt-1 pb-0.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
          <span>Phân đoạn chi tiết ({segments.length})</span>
          {canEdit && segments.length > 0 && onClearAllSegments ? (
            <button
              type="button"
              onClick={() => {
                setConfirmState({
                  title: 'Xóa toàn bộ phân đoạn',
                  message: 'Bạn có chắc muốn xóa toàn bộ phân đoạn để thiết lập lại từ đầu không?',
                  onConfirm: () => onClearAllSegments(),
                })
              }}
              className="text-[10px] lowercase text-rose-500 hover:text-rose-700 font-semibold cursor-pointer hover:underline"
            >
              Xóa tất cả
            </button>
          ) : (
            <span className="text-[10px] lowercase text-slate-400 font-normal">
              {segments.length > 0 ? (segmentPlanning ? 'Chỉnh mốc phân đoạn; hình học đã khóa' : isLocked ? 'Chỉ đọc' : 'Bấm chọn để xem từng đoạn') : 'Trống'}
            </span>
          )}
        </div>

        {/* DANH SÁCH CÁC PHÂN ĐOẠN CON BÊN DƯỚI */}
        {isMain && currentCoords.length === 0 ? (
          <div className="p-4 rounded-xl border border-dashed border-amber-300 bg-amber-50/50 text-center flex flex-col items-center gap-2 my-2">
            <span className="text-xs font-bold text-amber-900">
              Dự án mới chưa có tim tuyến &amp; phân đoạn
            </span>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {isSupervisor
                ? 'Dự án này chưa được PM nạp dữ liệu tim tuyến. Khi PM nạp tọa độ và bấm "Trình duyệt tim tuyến", hồ sơ sẽ xuất hiện để Giám sát thẩm duyệt.'
                : 'Dự án này chưa được thiết lập tim tuyến đường. Bạn có thể bấm nút "Nhập Tuyến / Tọa độ" để tải lên tệp KML / GeoJSON / CSV hoặc dán chuỗi tọa độ.'}
            </p>
            {!isSupervisor && onOpenImportModal && (
              <button
                type="button"
                onClick={onOpenImportModal}
                className="mt-1 px-3 py-1.5 [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Nhập Tuyến / Tọa độ ngay</span>
              </button>
            )}
          </div>
        ) : segments.length === 0 ? (
          <div className="p-4 rounded-xl border border-dashed border-amber-300 bg-amber-50/50 text-center flex flex-col items-center gap-2 my-2">
            <span className="text-xs font-bold text-amber-900">
              Tuyến đường chưa có phân đoạn nào
            </span>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Dự án mới cần được thiết lập phân đoạn. Vui lòng chọn cự ly (ví dụ: 1km, 2.5km, 5km) ở trên và bấm <strong className="text-amber-800">"Áp dụng chia đoạn tự động"</strong> để hệ thống tự động sinh các phân đoạn phủ kín chiều dài tuyến ({mainlineLenText}).
            </p>
          </div>
        ) : (
          segments.map((seg) => (
            <SidebarSegmentCard
              key={seg.id}
              segment={seg}
              isSelected={selectedSegmentId === seg.id}
              onSelect={() => onSelectSegment(seg)}
              onSnap={() => onSnapSegment(seg.id)}
              onEdit={() => onEditSegment(seg)}
              onOpenSplit={() => onOpenSplitModal(seg)}
              onDelete={() => onDeleteSegment(seg.id)}
              allowSplit={segmentPlanning}
              isReadOnly={isLocked || isSupervisor}
            />
          ))
        )}
      </div>

      <AppDialog
        open={Boolean(confirmState)}
        onOpenChange={(open) => { if (!open) setConfirmState(null) }}
        title={confirmState?.title || 'Xác nhận thao tác'}
        size="sm"
        footer={
          <>
            <ArcButton type="button" variant="secondary" size="sm" onClick={() => setConfirmState(null)}>
              Hủy bỏ
            </ArcButton>
            <ArcButton
              type="button"
              size="sm"
              onClick={() => {
                const action = confirmState?.onConfirm
                setConfirmState(null)
                action?.()
              }}
            >
              Xác nhận xóa
            </ArcButton>
          </>
        }
      >
        <p className="text-sm text-[var(--rg-text-secondary)] leading-relaxed">{confirmState?.message}</p>
      </AppDialog>
    </>
  )
}
