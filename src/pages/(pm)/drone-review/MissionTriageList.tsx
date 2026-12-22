import React from 'react'
import { Button } from '../../../components/arc/button/button'
import { surveyService } from '../../../api/services'
import { RgSelect } from '../../../components/ui/FormControls'
import { useFittingPageSize } from '../../../hooks/useFittingPageSize'
import type { AIDetectionItem } from './types'

const filters = [
  ['ALL', 'Tất cả'],
  ['PENDING', 'Chờ duyệt'],
  ['APPROVED', 'Hợp lệ'],
  ['REJECTED', 'Báo sai'],
] as const

export type DetectionFilter = typeof filters[number][0]

export function filterDetections(detections: AIDetectionItem[], filter: DetectionFilter) {
  return filter === 'ALL' ? detections : detections.filter(item => item.status === filter)
}

export function summarizeDetectionHydration(detections: AIDetectionItem[], candidateLoadingId?: string) {
  let verifiedCount = 0
  let errorCount = 0
  let loadingCount = 0
  let unreadCount = 0
  for (const item of detections) {
    if (item.detailState === 'error') {
      errorCount++
    } else if (item.detailState === 'ready' && !item.stateUnknown) {
      verifiedCount++
    } else if (item.detailState === 'loading' || (candidateLoadingId && item.id === candidateLoadingId)) {
      loadingCount++
    } else {
      unreadCount++
    }
  }
  return {
    loadedCount: detections.length,
    verifiedCount,
    errorCount,
    loadingCount,
    unreadCount,
  }
}

interface MissionTriageListProps {
  playbackDetectionId?: string | null
  prioritySelectedItem?: AIDetectionItem | null
  listComplete?: boolean
  isLoadingDetections?: boolean
  loadingNextBatch?: boolean
  statisticsComplete?: boolean
  candidateLoadingId?: string
  onVisibleDetection?: (id: string) => void
  loadedCount?: number
  prefetchedFrameCount?: number
  totalUniqueFrames?: number
  detections: AIDetectionItem[]
  selectedDetectionId: string
  onSelectDetection: (item: AIDetectionItem) => void
  onRetryDetection?: (item: AIDetectionItem) => void
  statusFilter: DetectionFilter
  setStatusFilter: (filter: DetectionFilter) => void
  totalCount: number
  approvedCount: number
  rejectedCount: number
  pendingCount: number
  detectionScope: string
}

export function MissionTriageList({
  playbackDetectionId, detections, prioritySelectedItem, listComplete = true,
  isLoadingDetections, loadingNextBatch, statisticsComplete = true, candidateLoadingId,
  onVisibleDetection, loadedCount = detections.length, prefetchedFrameCount, totalUniqueFrames, selectedDetectionId, onSelectDetection,
  onRetryDetection, statusFilter, setStatusFilter, totalCount, approvedCount, rejectedCount,
  pendingCount, detectionScope,
}: MissionTriageListProps) {
  const railRef = React.useRef<HTMLDivElement>(null)
  const filtered = filterDetections(detections, statusFilter)
  const pinned = prioritySelectedItem && !detections.some(item => item.id === prioritySelectedItem.id)
    ? prioritySelectedItem : null
  const pageSize = useFittingPageSize(railRef, 3, 0.375)
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const pageScope = JSON.stringify([detectionScope, statusFilter, selectedDetectionId])
  const [paging, setPaging] = React.useState<{ scope: string; offset: number }>()
  const selectedIndex = filtered.findIndex(item => item.id === selectedDetectionId)
  const selectionPage = Math.floor(Math.max(0, selectedIndex) / pageSize)
  const page = Math.min(paging?.scope === pageScope ? Math.floor(paging.offset / pageSize) : selectionPage, pageCount - 1)
  const visible = filtered.slice(page * pageSize, (page + 1) * pageSize)
  const visibleIds = visible.map(item => item.id).join('|')
  React.useEffect(() => {
    const root = railRef.current
    if (!root || !onVisibleDetection) return
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.detectionId
        if (entry.isIntersecting && id) onVisibleDetection(id)
      }
    }, { threshold: 0.01 })
    root.querySelectorAll('[data-detection-id]').forEach(row => observer.observe(row))
    return () => observer.disconnect()
  }, [visibleIds, detectionScope, onVisibleDetection])

  const counts = { ALL: totalCount, PENDING: pendingCount, APPROVED: approvedCount, REJECTED: rejectedCount }
  const hydration = summarizeDetectionHydration(detections, candidateLoadingId)
  const incompleteOrError = !listComplete || !statisticsComplete || hydration.errorCount > 0

  return (
    <section
      data-testid="ai-triage-panel"
      className="ai-review-triage min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5 flex flex-col gap-3 text-[var(--foreground)]"
      aria-label="Danh sách phát hiện AI"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold tracking-tight text-[var(--foreground)]">Phát hiện AI</h2>
        {Number.isFinite(totalCount) && (
          <span className="inline-flex items-center h-5 px-2 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
            {totalCount}
          </span>
        )}
      </div>

      <RgSelect
        label="Trạng thái"
        value={statusFilter}
        onValueChange={(val) => setStatusFilter(val as DetectionFilter)}
        options={filters.map(([value, label]) => {
          const countText = Number.isFinite(counts[value])
            ? ` (${counts[value]}${value !== 'ALL' && !statisticsComplete ? '…' : ''})`
            : ''
          return {
            value,
            label: `${label}${countText}`,
          }
        })}
      />

      <div
        role="status"
        data-testid="ai-triage-status-summary"
        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-2 space-y-1 text-xs leading-relaxed text-[var(--text-secondary)]"
      >
        <p className="font-semibold text-[var(--foreground)]">
          {isLoadingDetections ? 'Đang tải danh sách phát hiện…' : `Đã tải ${loadedCount} phát hiện`}
          {loadingNextBatch && <span className="ml-1.5 font-normal text-[var(--accent-ink)]">· Đang tải thêm…</span>}
        </p>
        {!isLoadingDetections && (!listComplete || !statisticsComplete) && (
          <p className="text-[11px] text-[var(--accent-ink)]">Dữ liệu thẩm định chưa đầy đủ.</p>
        )}
        {!isLoadingDetections && hydration.errorCount > 0 && (
          <p className="text-[11px] font-semibold text-[var(--danger)]">Đọc lỗi {hydration.errorCount} phát hiện.</p>
        )}
        {!isLoadingDetections && (incompleteOrError || (totalUniqueFrames ?? 0) > 0) && (
          <details className="text-[11px] leading-relaxed">
            <summary className="cursor-pointer">Chi tiết tải phát hiện</summary>
            <p>Đã đọc trạng thái {hydration.verifiedCount}/{loadedCount}</p>
            {hydration.loadingCount > 0 && <p>Đang đọc {hydration.loadingCount}</p>}
            {hydration.unreadCount > 0 && <p>Chưa đọc {hydration.unreadCount}</p>}
            {(totalUniqueFrames ?? 0) > 0 && (
              <p>Ảnh xem trước đã sẵn sàng: {prefetchedFrameCount ?? 0}/{totalUniqueFrames}</p>
            )}
          </details>
        )}
      </div>

      {statusFilter !== 'ALL' && incompleteOrError && !isLoadingDetections && (
        <p className="rounded-lg border border-amber-500/35 bg-amber-500/12 px-2.5 py-2 text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
          Phạm vi lọc: đang lọc trên {hydration.verifiedCount}/{loadedCount} phát hiện đã đọc trạng thái
          {hydration.errorCount > 0 ? ` (${hydration.errorCount} đọc lỗi)` : ''}.
        </p>
      )}
      {pinned && (
        <p className="rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] px-2 py-1.5 text-xs break-words text-[var(--foreground)]">
          <strong>{pinned.code}</strong> · Phát hiện đang chọn chưa tới trang danh sách.
        </p>
      )}
      <div ref={railRef} data-review-rail className="ai-review-rail relative">
        {!filtered.length && !isLoadingDetections && (
          <p className="rg-empty text-xs">
            {statisticsComplete ? 'Không có phát hiện phù hợp.' : 'Chưa có phát hiện đã xác minh trong bộ lọc này.'}
          </p>
        )}
        <div className="grid gap-1.5">
          {visible.map(item => {
            const selected = item.id === selectedDetectionId
            const detailReady = item.detailState === 'ready'
            const pending = !!item.projectId && surveyService.hasPendingCandidate(item.projectId, item.id)
            const needsReadback = pending || detailReady && item.stateUnknown
            const label = item.detailState === 'error' ? 'Lỗi đọc chi tiết'
              : !detailReady ? (candidateLoadingId === item.id || item.detailState === 'loading' ? 'Đang đọc chi tiết…' : 'Chưa đọc chi tiết')
                : needsReadback ? 'Cần đối soát'
                  : item.decisionRestricted ? 'Đã có quyết định'
                    : item.decisionKind === 'LINK_EXISTING' ? 'Đã liên kết'
                      : item.status === 'APPROVED' ? 'Đã xác minh' : item.status === 'REJECTED' ? 'Báo sai'
                        : item.status === 'PENDING' ? 'Chờ duyệt' : 'Chưa xác định'
            return (
              <div
                key={item.id}
                data-detection-id={item.id}
                data-playing-detection={playbackDetectionId === item.id || undefined}
                className={`flex h-12 min-w-0 items-center rounded-lg border transition-colors ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent-subtle)]'
                    : 'border-[var(--border)] bg-[var(--surface-subtle)]'
                } ${playbackDetectionId === item.id ? 'outline outline-1 outline-[var(--accent)]' : ''}`}
              >
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectDetection(item)}
                  className="relative block w-full cursor-pointer rounded-lg px-2 py-1 text-left min-w-0 hover:bg-[var(--hover-bg)] focus-visible:outline-[var(--accent)]"
                >
                  <strong className="block truncate text-xs text-[var(--foreground)] font-mono" title={item.code}>{item.code}</strong>
                  <span className="block truncate text-xs text-[var(--text-secondary)]" title={label}>{label}</span>
                  <span className="sr-only">{[item.type, Number.isFinite(item.confidence) ? item.confidence + '%' : ''].filter(Boolean).join(' · ')}</span>
                </button>
                {item.detailState === 'error' && onRetryDetection && (
                  <button
                    type="button"
                    className="rg-btn mr-1.5 shrink-0"
                    onClick={() => onRetryDetection(item)}
                    aria-label="Thử lại chi tiết"
                    title="Thử lại chi tiết"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">refresh</span>
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>
      {pageCount > 1 && (
        <nav className="mt-auto flex flex-wrap items-center justify-between gap-1" aria-label="Phân trang phát hiện AI">
          <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPaging({ scope: pageScope, offset: (page - 1) * pageSize })}>Trước</Button>
          <span className="text-xs tabular-nums text-[var(--text-secondary)]" role="status">{page + 1}/{pageCount}</span>
          <Button size="sm" variant="secondary" disabled={page + 1 === pageCount} onClick={() => setPaging({ scope: pageScope, offset: (page + 1) * pageSize })}>Sau</Button>
        </nav>
      )}
    </section>
  )
}
