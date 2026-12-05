import { formatDefectTypeLabel, surveyService } from '../../../api/services'
import { detectionLocation } from './detectionLocation'
import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Icon } from '../../../components/ui/Icon'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { AIDetectionItem } from './types'
import type { DroneGps } from './droneTelemetry'
import { DetectionFrame } from './DetectionFrame'
import { DetectionFrameDialog } from './DetectionFrameDialog'

export interface MissionTriageListProps {
  playbackDetectionId?: string | null
  prioritySelectedItem?: AIDetectionItem | null
  listComplete?: boolean
  isLoadingDetections?: boolean
  loadingNextBatch?: boolean
  statisticsComplete?: boolean
  candidateLoadingId?: string
  onVisibleDetection?: (id: string) => void
  loadedCount?: number
  surveyRange?: string
  detections: AIDetectionItem[]
  selectedDetectionId: string
  onSelectDetection: (item: AIDetectionItem) => void
  onApproveDetection?: (
    id: string,
    reason?: string,
    customTypeCode?: 'POTHOLE' | 'CRACK',
    customSeverityLevel?: string
  ) => void
  onRejectDetection?: (id: string, reason?: string) => void
  onRetryDetection?: (item: AIDetectionItem) => void
  statusFilter: 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'
  setStatusFilter: (f: 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED') => void
  totalCount: number
  approvedCount: number
  rejectedCount: number
  pendingCount: number
  reviewedCount: number
  reviewProgressPercent: number
  showToast: (msg: string) => void
  isBaselineLocked?: boolean
  droneGps?: (item: AIDetectionItem) => DroneGps
  onRetryGps: () => void
  detectionScope: string
}

export const MissionTriageList: React.FC<MissionTriageListProps> = ({
  playbackDetectionId,
  detections,
  prioritySelectedItem,
  listComplete = true, isLoadingDetections = false, loadingNextBatch = false,
  statisticsComplete = true, candidateLoadingId, onVisibleDetection,
  loadedCount = detections.length,
  selectedDetectionId,
  onSelectDetection,
  onRetryDetection,
  statusFilter,
  setStatusFilter,
  totalCount,
  approvedCount,
  rejectedCount,
  pendingCount,
  reviewedCount,
  reviewProgressPercent,
  showToast: _showToast,
  surveyRange,
  isBaselineLocked = false,
  droneGps, onRetryGps, detectionScope,
}) => {
  const railRef = React.useRef<HTMLDivElement>(null)
  const visibleHandler = React.useRef(onVisibleDetection)
  visibleHandler.current = onVisibleDetection
  const { user } = useAuthStore()
  const [opened, setOpened] = React.useState<{ scope: string; id: string } | null>(null)
  const popupItem = opened?.scope === detectionScope && droneGps
    ? detections.find(item => item.id === opened.id) : undefined
  const location = useLocation()
  const basePath = user?.role === RoleCode.SUPERVISOR ? '/sup' : '/pm'

  // Ngữ cảnh run/dataset giữ trên URL: sang màn chi tiết và quay lại đều mang theo, kèm detectionId đang xem.
  const datasetParam = new URLSearchParams(location.search).get('dataset') || ''
  const backParams = (item: AIDetectionItem) => {
    const p = new URLSearchParams(location.search)
    if (item.runId) p.set('run', item.runId)
    p.set('det', item.id)
    return p.toString()
  }

  const pinnedSelection = prioritySelectedItem && !detections.some(item => item.id === prioritySelectedItem.id) ? prioritySelectedItem : null

  const filteredDetections = detections.filter((d) => {
    if (statusFilter === 'PENDING') return d.status === 'PENDING'
    if (statusFilter === 'APPROVED') return d.status === 'APPROVED'
    if (statusFilter === 'REJECTED') return d.status === 'REJECTED'
    return true
  })

  const visibleIds = filteredDetections.map(item => item.id).join('|')
  React.useEffect(() => {
    const root = railRef.current
    if (!root || !visibleHandler.current) return
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const id = (entry.target as HTMLElement).dataset.detectionId
          if (id) visibleHandler.current?.(id)
        }
      }
    }, { root, threshold: 0.01 })
    root.querySelectorAll('[data-detection-id]').forEach(card => observer.observe(card))
    return () => observer.disconnect()
  }, [visibleIds, detectionScope])

  return (
    <section className="lg:col-span-4 lg:order-1 bg-[var(--surface-raised)] border border-[var(--border)] rounded-xl shadow-2xs p-4 flex flex-col gap-3 min-w-0">
      {/* Header & Filter Chips */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon name="auto_awesome" size={18} className="text-[var(--accent-ink)]" />
            <h3 className="font-bold text-sm text-[var(--foreground)]">Danh sách phát hiện AI</h3>
          </div>
          <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-[var(--surface-muted)] text-[var(--foreground)] font-semibold border border-[var(--border)]">
            {Number.isFinite(totalCount) ? totalCount : 'Chưa xác định tổng'} mục / {surveyRange || 'Toàn tuyến'}
          </span>
        </div>

        {/* Filter buttons */}
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              statusFilter === 'ALL'
                ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] shadow-2xs'
                : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]'
            }`}
          >
            Tất cả ({Number.isFinite(totalCount) ? totalCount : 'Chưa xác định tổng'})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('PENDING')}
            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              statusFilter === 'PENDING'
                ? 'bg-amber-500 text-white shadow-2xs'
                : 'bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
            }`}
          >
            Chờ duyệt ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('APPROVED')}
            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              statusFilter === 'APPROVED'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
            }`}
          >
            Hợp lệ ({approvedCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('REJECTED')}
            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              statusFilter === 'REJECTED'
                ? 'bg-slate-600 text-white shadow-2xs'
                : 'bg-[var(--surface-muted)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]'
            }`}
          >
            Báo sai ({rejectedCount})
          </button>
        </div>
      </div>

      <div role="status" className="text-[11px] text-[var(--text-secondary)]">
        {isLoadingDetections ? 'Đang tải nhóm phát hiện đầu tiên…' : `Đã tải ${loadedCount} phát hiện${listComplete ? ' · Danh sách đã đầy đủ.' : ' · Danh sách chưa đầy đủ.'}`}
        {loadingNextBatch && ' Đang tải nhóm tiếp theo…'}
        {!statisticsComplete && ' Thống kê và bộ lọc trạng thái chỉ gồm chi tiết đã xác minh; kết quả chưa đầy đủ.'}
      </div>
      {pinnedSelection && <aside aria-label="Phát hiện đang chọn" className="rounded-xl border border-[var(--accent)] bg-amber-500/10 p-3 text-xs space-y-2 text-[var(--foreground)]">
        <p className="font-semibold">Phát hiện đang chọn · chưa tới trang danh sách</p>
        <p><strong>{pinnedSelection.code}</strong> · {pinnedSelection.type} · {pinnedSelection.confidence}%</p>
        {pinnedSelection.detailState === 'ready' ? <Link
          to={`${basePath}/defects/${pinnedSelection.id}/verify-a?project=${encodeURIComponent(pinnedSelection.projectId || '')}${pinnedSelection.runId ? `&run=${encodeURIComponent(pinnedSelection.runId)}` : ''}${pinnedSelection.workId ? `&work=${encodeURIComponent(pinnedSelection.workId)}` : ''}${pinnedSelection.jobId ? `&job=${encodeURIComponent(pinnedSelection.jobId)}` : ''}${datasetParam ? `&dataset=${encodeURIComponent(datasetParam)}` : ''}`}
          state={{ from: `${location.pathname}?${backParams(pinnedSelection)}` }}
          className="font-semibold underline">Xem chi tiết phát hiện đang chọn</Link>
          : <p role="status">{pinnedSelection.detailState === 'error' ? (pinnedSelection.stateError || 'Không tải được chi tiết phát hiện.') : 'Đang tải chi tiết phát hiện…'}</p>}
      </aside>}
      {/* Detections Card Stack */}
      <div ref={railRef} className="flex flex-col gap-2.5 max-h-[640px] overflow-y-auto pr-1">
        {filteredDetections.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border)] rounded-xl">
            {isLoadingDetections ? 'Đang tải phát hiện…' : !statisticsComplete ? 'Chưa có phát hiện đã xác minh trong bộ lọc này; dữ liệu chưa đầy đủ.' : 'Không có bản ghi phát hiện AI nào trong trạng thái này.'}
          </div>
        ) : (
          filteredDetections.map((item) => {
            const isSelected = item.id === selectedDetectionId || item.code === selectedDetectionId
            const isApproved = item.status === 'APPROVED'
            const isRejected = item.status === 'REJECTED'
            const isPending = item.status === 'PENDING'
            const detailReady = !item.detailState || item.detailState === 'ready'
            const viTypeLabel = item.type || 'Chưa có loại khiếm khuyết'
            const severityLabel =
              item.severityLevel || 'Chưa xác định mức độ'
            const gps = detailReady ? droneGps?.(item) : undefined

            return (
              <div
                key={item.id}
                data-detection-id={item.id}
                data-playing-detection={playbackDetectionId === item.id || undefined}
                onClick={() => onSelectDetection(item)}
                className={`rounded-xl border transition-all flex flex-col relative cursor-pointer ${playbackDetectionId === item.id ? 'outline outline-2 outline-[var(--accent)]' : ''} ${
                  isSelected
                    ? 'bg-amber-500/12 border-[var(--accent)] ring-2 ring-[var(--accent)]/40 shadow-xs p-3.5 gap-2.5'
                    : isApproved
                    ? 'bg-emerald-500/8 border-emerald-500/25 hover:border-emerald-500/40 hover:bg-emerald-500/12 p-3 gap-1.5'
                    : isRejected
                    ? 'bg-[var(--surface-subtle)] border-[var(--border)] opacity-80 hover:opacity-100 p-3 gap-1.5'
                    : 'bg-[var(--surface-raised)] border-[var(--border)] hover:border-[var(--accent-border)] hover:bg-[var(--hover-bg)] shadow-2xs p-3 gap-1.5'
                }`}
              >
                {/* Left accent color bar */}
                <div
                  style={{
                    backgroundColor:
                      item.decisionKind === 'LINK_EXISTING'
                        ? '#D97706'
                        : isApproved
                        ? '#10B981'
                        : isRejected
                        ? '#94A3B8'
                        : item.confidence >= 90
                        ? '#EF4444'
                        : '#F59E0B'
                  }}
                  className="absolute left-0 top-0 bottom-0 w-1.5 rounded-l-xl"
                ></div>

                {/* TẦNG 1: HEADER THẺ */}
                <div className="flex items-center justify-between gap-2 pl-2">
                  <div className="flex items-center flex-wrap gap-1.5">
                    <span className="font-mono text-xs font-bold text-[var(--foreground)] tracking-tight">
                      {item.code}
                    </span>
                    {detectionLocation(item) && <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-[var(--surface-muted)] text-[var(--foreground)] font-semibold border border-[var(--border)]">
                      {detectionLocation(item)}
                    </span>}
                    {detailReady && <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        severityLabel.includes('Khẩn cấp')
                          ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25'
                          : severityLabel.includes('Nghiêm trọng')
                          ? 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/25'
                          : severityLabel.includes('Nhẹ')
                          ? 'bg-[var(--surface-muted)] text-[var(--text-secondary)] border-[var(--border)]'
                          : 'bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-500/25'
                      }`}
                    >
                      Mức độ: {severityLabel}
                    </span>}
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 flex items-center gap-1 ${
                      item.decisionKind === 'LINK_EXISTING'
                        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                        : isApproved
                        ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25'
                        : isRejected
                        ? 'bg-[var(--surface-muted)] text-[var(--text-secondary)] border border-[var(--border)]'
                        : item.confidence >= 90
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/25'
                        : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/25'
                    }`}
                  >
                    {item.decisionKind === 'LINK_EXISTING' ? (
                      <>
                        <Icon name="link" size={12} className="text-amber-600 dark:text-amber-400" />
                        <span>Đã gom lỗi cũ</span>
                      </>
                    ) : isApproved ? (
                      <>
                        <Icon name="check_circle" size={12} className="text-emerald-600 dark:text-emerald-400" />
                        <span>Đã xác minh</span>
                      </>
                    ) : isRejected ? (
                      <>
                        <Icon name="cancel" size={12} className="text-[var(--text-muted)]" />
                        <span>Báo sai AI</span>
                      </>
                    ) : (
                      <>
                        <Icon name="pending" size={12} />
                        <span>{isPending ? 'Chưa xác nhận' : 'Chưa đối chiếu'}</span>
                      </>
                    )}
                  </span>
                </div>

                <p className="pl-2 text-xs font-semibold text-[var(--foreground)]">AI nhận diện · {viTypeLabel} · {item.confidence}%</p>
                {item.reviewedTypeCode && <p className="pl-2 text-xs text-[var(--text-secondary)]">
                  {item.decisionKind === 'LINK_EXISTING' ? 'Loại khiếm khuyết liên kết' : 'PM phân loại'} · {formatDefectTypeLabel(item.reviewedTypeCode)}
                </p>}
                {item.decisionKind === 'REJECT' && item.decisionReason && <p className="pl-2 text-xs break-words">Lý do: {item.decisionReason}</p>}

                {!detailReady && <div role={item.detailState === 'error' ? 'alert' : 'status'} className="pl-2 text-xs text-[var(--text-secondary)]">
                  {item.detailState === 'error' ? (item.stateError || 'Không tải được chi tiết phát hiện.') : candidateLoadingId === item.id || item.detailState === 'loading' ? 'Đang tải chi tiết phát hiện…' : 'Chưa đọc chi tiết và trạng thái thẩm định.'}
                  {item.detailState === 'error' && onRetryDetection && <button type="button" className="ml-2 underline" onClick={event => { event.stopPropagation(); onRetryDetection(item) }}>Thử lại chi tiết</button>}
                </div>}
                {item.decisionRestricted && (
                  <div role="status" data-testid="ai-decision-restricted-row" className="pl-2">
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-2 text-[11px] text-[var(--text-secondary)] break-words">
                      <p className="font-semibold">Đã có quyết định của PM — nội dung quyết định không thuộc phạm vi Giám sát được đọc.</p>
                    </div>
                  </div>
                )}
                {((detailReady && item.stateUnknown) || !!item.projectId && surveyService.hasPendingCandidate(item.projectId, item.id)) && (
                  <div role="alert" data-testid="ai-detection-state-unknown" className="pl-2">
                    <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-[11px] text-rose-700 dark:text-rose-300 break-words">
                      <p className="font-semibold">Cần đối soát trạng thái thẩm định.</p>
                      {onRetryDetection && (
                        <button type="button" onClick={(e) => { e.stopPropagation(); onRetryDetection(item) }} className="mt-1 underline font-semibold cursor-pointer">Đối soát phát hiện</button>
                      )}
                    </div>
                  </div>
                )}

                {/* TẦNG 2: MÔ TẢ KỸ THUẬT */}
                {gps && <div className="flex flex-wrap items-start gap-2 pl-2 text-xs">
                  <button type="button" aria-label={`Mở ảnh phát hiện ${item.code}`} className="block max-w-full cursor-zoom-in text-left"
                    onClick={event => { event.stopPropagation(); setOpened({ scope: detectionScope, id: item.id }) }}>
                    <DetectionFrame key={`${item.frameFileId}:${item.frameFileVersion}`} item={item} thumbnail />
                  </button>
                  <div className="min-w-32 flex-1 space-y-1 break-words">
                    <p><strong>GPS drone</strong> · {gps.text}</p>
                    {gps.retry && isSelected && <button type="button" className="underline"
                      onClick={event => { event.stopPropagation(); onRetryGps() }}>Tải lại GPS</button>}
                  </div>
                </div>}
                <div className="pl-2">
                  <p
                    className={`text-xs font-normal leading-relaxed break-words ${
                      isRejected ? 'text-[var(--text-muted)] line-through' : 'text-[var(--foreground)]'
                    }`}
                  >
                    {item.description}
                  </p>
                </div>

                {/* KHI THẺ ĐƯỢC CHỌN: Hiển thị thông số nhận diện AI từ CSDL & Nút dẫn sang màn Thẩm định chi tiết */}
                {isSelected && detailReady ? (
                  <>
                    <div className="pl-2 animate-in fade-in duration-200">
                      <div className="p-2.5 bg-[var(--surface-raised)] rounded-lg border border-[var(--border)] text-[11px] text-[var(--text-secondary)] shadow-2xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--foreground)] font-semibold">
                            Thông số nhận diện AI
                          </span>
                          <span className="font-mono text-[10px] font-semibold text-[var(--foreground)] bg-[var(--surface-muted)] px-2 py-0.5 rounded border border-[var(--border)]">
                            Độ tin cậy: {item.confidence}%
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 pt-0.5 text-[11px]">
                          <div className="flex items-center justify-between bg-[var(--surface-subtle)] p-1.5 rounded">
                            <span className="text-[var(--text-muted)]">Loại khiếm khuyết:</span>
                            <strong className="text-[var(--foreground)]">{viTypeLabel}</strong>
                          </div>
                          <div className="flex items-center justify-between bg-[var(--surface-subtle)] p-1.5 rounded">
                            <span className="text-[var(--text-muted)]">Mức độ PM:</span>
                            <strong className="text-[var(--foreground)]">{severityLabel}</strong>
                          </div>
                          <div className="flex items-center justify-between bg-[var(--surface-subtle)] p-1.5 rounded">
                            <span className="text-[var(--text-muted)]">Tọa độ khung bao:</span>
                            <strong className="font-mono text-[var(--foreground)]">
                              {item.bbox.left}, {item.bbox.top}
                            </strong>
                          </div>
                          <div className="flex items-center justify-between bg-[var(--surface-subtle)] p-1.5 rounded">
                            <span className="text-[var(--text-muted)]">Kích thước khung:</span>
                            <strong className="font-mono text-[var(--foreground)]">
                              {item.bbox.width} × {item.bbox.height}
                            </strong>
                          </div>
                        </div>
                        {item.timestampMs != null && (
                          <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] pt-1 border-t border-[var(--border-subtle)]">
                            {detectionLocation(item) && <span>{detectionLocation(item)}</span>}
                            <span className="font-mono">Thời điểm trích xuất: {item.timestampMs}ms ({(item.timestampMs / 1000).toFixed(2)}s)</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* TẦNG 4: TRẠNG THÁI THẨM ĐỊNH HIỆN TẠI & NÚT XEM CHI TIẾT */}
                    <div className="pl-2 pt-2 border-t border-[var(--border-subtle)] flex flex-col gap-2">
                      {isApproved ? (
                        <div className="w-full flex items-center justify-between text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 p-2 rounded-lg border border-emerald-500/25">
                          <span className="flex items-center gap-1.5">
                            <Icon name="check_circle" size={15} className="text-emerald-600 dark:text-emerald-400" />
                            <span>
                              {item.decisionKind === 'LINK_EXISTING'
                                ? 'Đã gom vào hồ sơ cũ'
                                : 'Đã xác minh'}
                            </span>
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[var(--surface-raised)] text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                            {severityLabel}
                          </span>
                        </div>
                      ) : isRejected ? (
                        <div className="w-full flex items-center justify-between text-xs text-[var(--text-secondary)] bg-[var(--surface-subtle)] p-2 rounded-lg border border-[var(--border)]">
                          <span className="flex items-center gap-1.5">
                            <Icon name="cancel" size={15} className="text-[var(--text-muted)]" />
                            <span>Đã từ chối (Báo sai AI)</span>
                          </span>
                        </div>
                      ) : null}

                      {/* Nút duy nhất dẫn sang màn hình Thẩm định chi tiết (Màn 08 & 09) */}
                      <Link
                        to={`${basePath}/defects/${item.id}/verify-a?project=${encodeURIComponent(item.projectId || '')}${item.runId ? `&run=${encodeURIComponent(item.runId)}` : ''}${item.workId ? `&work=${encodeURIComponent(item.workId)}` : ''}${item.jobId ? `&job=${encodeURIComponent(item.jobId)}` : ''}${datasetParam ? `&dataset=${encodeURIComponent(datasetParam)}` : ''}`}
                        state={{ from: `${location.pathname}?${backParams(item)}` }}
                        onClick={(e) => e.stopPropagation()}
                        className={`w-full py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-2xs ${
                          isPending && basePath === '/pm' && !isBaselineLocked
                            ? 'bg-[var(--cta-bg)] hover:bg-[var(--cta-hover-bg)] text-[var(--cta-fg)]'
                            : 'bg-[var(--accent-subtle)] hover:bg-[var(--selected-bg)] border border-[var(--accent-border)] text-[var(--accent-ink)]'
                        }`}
                      >
                        <Icon name="center_focus_strong" size={16} />
                        <span>
                          {basePath === '/sup' || isBaselineLocked
                            ? 'Xem Chi Tiết Khiếm Khuyết & Ảnh Đa Kỳ'
                            : isPending
                            ? 'Xem Chi Tiết & Thẩm Định Lỗi'
                            : 'Xem chi tiết'}
                        </span>
                      </Link>
                    </div>
                  </>
                ) : (
                  <div className="pl-2 pt-1 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span className="flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--foreground)]">
                      <Icon name="ads_click" size={13} className="text-[var(--accent-ink)]" />
                      <span>Bấm để xem thông số &amp; Thẩm định</span>
                    </span>
                    <span className="text-[10px] text-[var(--text-secondary)] font-mono bg-[var(--surface-subtle)] px-2 py-0.5 rounded border border-[var(--border)]">
                      {detailReady ? item.bbox.dims : 'Chưa đọc khung bao'}
                    </span>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
      {popupItem && droneGps && <DetectionFrameDialog key={popupItem.id} item={popupItem} gps={droneGps(popupItem)}
        onRetry={onRetryGps} onClose={() => setOpened(null)} />}

      {/* Triage Audit Summary Footer */}
      <div className="bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl p-3 flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs font-semibold text-[var(--foreground)]">
          <span>
            Đã rà soát:{' '}
            <strong className="text-[var(--accent-ink)] font-mono">
              {reviewedCount}/{Number.isFinite(totalCount) ? totalCount : 'Chưa xác định tổng'} mục
            </strong>
          </span>
          <div className="flex items-center gap-2 text-[11px]">
            <span className="text-emerald-600 dark:text-emerald-400">Hợp lệ: {approvedCount}</span>
            <span className="text-[var(--text-muted)]">•</span>
            <span className="text-rose-600 dark:text-rose-400">Báo sai: {rejectedCount}</span>
            <span className="text-[var(--text-muted)]">•</span>
            <span className="text-sky-600 dark:text-sky-400">Chờ duyệt: {pendingCount}</span>
          </div>
        </div>

        {/* Progress bar */}
        <div className="w-full bg-[var(--surface-muted)] h-2 rounded-full overflow-hidden">
          <div
            className="bg-[var(--accent)] h-full rounded-full transition-all duration-300"
            style={{ width: Number.isFinite(reviewProgressPercent) ? `${reviewProgressPercent}%` : '0%' }}
          ></div>
        </div>
      </div>
    </section>
  )
}
