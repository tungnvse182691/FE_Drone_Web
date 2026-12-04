import React from 'react'
import { surveyService } from '../../../api/services'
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
  onVisibleDetection, loadedCount = detections.length, selectedDetectionId, onSelectDetection,
  onRetryDetection, statusFilter, setStatusFilter, totalCount, approvedCount, rejectedCount,
  pendingCount, detectionScope,
}: MissionTriageListProps) {
  const railRef = React.useRef<HTMLDivElement>(null)
  const filtered = filterDetections(detections, statusFilter)
  const pinned = prioritySelectedItem && !detections.some(item => item.id === prioritySelectedItem.id)
    ? prioritySelectedItem : null
  const visibleIds = filtered.map(item => item.id).join('|')
  React.useEffect(() => {
    const root = railRef.current
    if (!root || !onVisibleDetection) return
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.detectionId
        if (entry.isIntersecting && id) onVisibleDetection(id)
      }
    }, { root, threshold: 0.01 })
    root.querySelectorAll('[data-detection-id]').forEach(row => observer.observe(row))
    return () => observer.disconnect()
  }, [visibleIds, detectionScope, onVisibleDetection])

  const counts = { ALL: totalCount, PENDING: pendingCount, APPROVED: approvedCount, REJECTED: rejectedCount }

  return (
    <section className="min-w-0 rounded-xl border border-brand-border bg-brand-surface p-3 space-y-2" aria-label="Danh sách phát hiện AI">
      <h2 className="text-sm font-bold text-brand-dark">Phát hiện AI</h2>
      <label className="block text-xs font-medium text-slate-600">
        Trạng thái
        <select className="mt-1 w-full rounded-lg border border-brand-border bg-brand-surfaceAlt px-2 py-1.5 text-sm text-brand-dark"
          value={statusFilter} onChange={event => setStatusFilter(event.target.value as DetectionFilter)}>
          {filters.map(([value, label]) => <option key={value} value={value}>
            {label}{Number.isFinite(counts[value]) ? ' (' + counts[value] + ')' : ''}
          </option>)}
        </select>
      </label>
      <p role="status" className="text-xs text-slate-600">
        {isLoadingDetections ? 'Đang tải phát hiện…' : 'Đã tải ' + loadedCount + ' phát hiện'}
        {loadingNextBatch ? ' · Đang tải thêm…' : (!listComplete || !statisticsComplete) && ' · Dữ liệu chưa đầy đủ'}
      </p>
      {pinned && <p className="rounded-lg bg-brand-surfaceAlt px-2 py-1.5 text-xs break-words">
        <strong>{pinned.code}</strong> · Phát hiện đang chọn chưa tới trang danh sách.
      </p>}
      <div ref={railRef} data-review-rail className="max-h-56 overflow-y-auto overscroll-contain pr-1">
        {!filtered.length && !isLoadingDetections && <p className="rg-empty text-xs">
          {statisticsComplete ? 'Không có phát hiện phù hợp.' : 'Chưa có phát hiện đã xác minh trong bộ lọc này.'}
        </p>}
        <div className="space-y-1.5">
          {filtered.map(item => {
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
              <div key={item.id} data-detection-id={item.id} data-playing-detection={playbackDetectionId === item.id || undefined}
                className={`min-w-0 rounded-lg border ${selected ? 'border-brand-gold bg-brand-surfaceAlt' : 'border-brand-border'} ${playbackDetectionId === item.id ? 'outline outline-1 outline-brand-gold' : ''}`}>
                <button type="button" aria-pressed={selected} onClick={() => onSelectDetection(item)}
                  className="block w-full cursor-pointer rounded-lg px-2 py-2 text-left hover:bg-brand-surfaceAlt focus-visible:outline-brand-gold">
                  <strong className="block break-all text-xs text-brand-dark">{item.code}</strong>
                  <span className="block break-words text-xs text-slate-600">{label}</span>
                  <span className="sr-only">{[item.type, Number.isFinite(item.confidence) ? item.confidence + '%' : ''].filter(Boolean).join(' · ')}</span>
                </button>
                {item.detailState === 'error' && onRetryDetection && <button type="button" className="mx-2 mb-2 text-xs underline"
                  onClick={() => onRetryDetection(item)}>Thử lại chi tiết</button>}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
