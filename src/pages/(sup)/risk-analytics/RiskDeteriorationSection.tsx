import React, { useEffect, useRef, useState } from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { EmptyState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { formatQuantity } from '../../../utils/formatQuantity'
import { useFittingPageSize } from '../../../hooks/useFittingPageSize'
import type { Rpt06RiskSegment } from './types'
type SegmentRow = Pick<Rpt06RiskSegment, 'id' | 'section_name' | 'chainage_display' | 'start_km_num' | 'end_km_num' | 'coordinates'> & { length?: number }

export interface RiskDeteriorationSectionProps<T extends SegmentRow = Rpt06RiskSegment> {
  loading?: boolean
  error?: string
  mapError?: string
  warnings?: string[]
  hasMapGeometry?: boolean
  segments: T[]
  activeSegmentId: string
  activeSegment?: Rpt06RiskSegment
  mapContainerRef: React.RefObject<HTMLDivElement | null>
  mapLayer: 'satellite' | 'vector'
  setMapLayer: (l: 'satellite' | 'vector') => void
  onFocusSegment: (segment: T) => void
  onZoomIn: () => void
  onZoomOut: () => void
  onFitBounds: () => void
  projectName: string
  wrapLayerControls?: boolean
  renderLayout?: (map: React.ReactNode, segmentTable: React.ReactNode) => React.ReactNode
}

export const RiskDeteriorationSection = <T extends SegmentRow,>({
  loading,
  error,
  mapError,
  warnings = [],
  hasMapGeometry,
  segments,
  activeSegmentId,
  mapContainerRef,
  mapLayer,
  setMapLayer,
  onFocusSegment,
  onZoomIn,
  onZoomOut,
  onFitBounds,
  projectName,
  wrapLayerControls,
  renderLayout
}: RiskDeteriorationSectionProps<T>) => {
  const segmentListRef = useRef<HTMLDivElement>(null)
  const pageSize = useFittingPageSize(segmentListRef, 3.5)
  const [segmentOffset, setSegmentOffset] = useState(0)
  const pageCount = Math.max(1, Math.ceil(segments.length / pageSize))
  const safePage = Math.min(Math.floor(segmentOffset / pageSize) + 1, pageCount)
  const pageStartIdx = (safePage - 1) * pageSize
  const visibleSegments = segments.slice(pageStartIdx, pageStartIdx + pageSize)

  useEffect(() => {
    setSegmentOffset(offset => Math.min(offset, Math.max(0, segments.length - 1)))
  }, [segments.length])

  const mapHeader = (
    <>
      <div className="relative rg-holo-card rounded-[20px] overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#f97316] via-[#fb923c] to-transparent" />
        <div className={`flex flex-col justify-between gap-4 md:items-center ${wrapLayerControls ? 'p-3 sm:p-5 xl:flex-row' : 'p-5 md:flex-row'}`}>
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500 ring-4 ring-orange-500/20" />
              <h2 className="font-sansation text-lg font-bold">
                Bình đồ tuyến và phân đoạn kỹ thuật
              </h2>
            </div>
            <p className="text-xs opacity-75">
              Dự án: <span className="font-semibold">{projectName || 'Chưa chọn dự án'}</span> · Hệ tọa độ WGS84 / UTM Zone 48N
            </p>
          </div>

          {/* Map Layer switcher */}
          <div className={`inline-flex items-center gap-1.5 ${wrapLayerControls ? 'max-w-full flex-wrap' : ''}`}>
            <ArcButton
              type="button"
              size="sm"
              variant={mapLayer === 'satellite' ? 'primary' : 'secondary'}
              onClick={() => setMapLayer('satellite')}
              className="gap-1.5"
            >
              <span className="material-symbols-outlined text-[15px]">satellite_alt</span>
              <span>Vệ tinh</span>
            </ArcButton>
            <ArcButton
              type="button"
              size="sm"
              variant={mapLayer === 'vector' ? 'primary' : 'secondary'}
              onClick={() => setMapLayer('vector')}
              className="gap-1.5"
            >
              <span className="material-symbols-outlined text-[15px]">map</span>
              <span>Bản đồ số</span>
            </ArcButton>
          </div>
        </div>
      </div>

      {/* Error alert */}
      {(error || mapError) && (
        <div role="alert" className="flex items-start gap-3 p-4 rounded-xl border border-rose-500/35 bg-rose-500/12 text-[var(--rg-text)] text-xs">
          <span className="material-symbols-outlined text-[18px] text-rose-500 shrink-0 mt-0.5">error</span>
          <div>
            <p className="font-bold">{error ? 'Không tải được tuyến và phân đoạn.' : mapError}</p>
            {error && <p className="mt-0.5 text-rose-500">{error}</p>}
          </div>
        </div>
      )}

    </>
  )

  const map = (
      <div
        data-testid="kpi-geometry-map"
        className={`relative overflow-hidden rounded-[20px] border border-[var(--rg-border)] shadow-2xs ${renderLayout
        ? `h-[clamp(24rem,62vh,36rem)] min-w-0 lg:h-[clamp(28rem,62vh,36rem)] ${hasMapGeometry ? 'bg-slate-900' : 'bg-[var(--surface-subtle)]'}`
        : 'h-[420px] bg-slate-900'}`}
      >
        <div ref={mapContainerRef} className={`w-full h-full ${hasMapGeometry ? '' : 'invisible'}`} />

        {!hasMapGeometry && (
          <div className={`absolute inset-0 flex flex-col items-center justify-center text-center p-4 ${renderLayout ? 'text-[var(--rg-text-secondary)]' : 'text-slate-300 bg-slate-900/90 backdrop-blur-xs'}`}>
            <span className="material-symbols-outlined text-[40px] text-[var(--rg-text-muted)] mb-2">
              {loading ? 'hourglass_top' : error || mapError ? 'map_off' : 'explore_off'}
            </span>
            <p className="text-sm font-semibold">
              {loading
                ? 'Đang tải bản đồ tuyến…'
                : error || mapError
                ? 'Chưa thể hiển thị bản đồ tuyến.'
                : 'Chưa có hình học phù hợp để hiển thị bản đồ tuyến.'}
            </p>
            {!renderLayout && <p className="text-xs text-slate-400 mt-1 max-w-md">
              {loading
                ? 'Đang đọc tọa độ tim tuyến WGS84 và các phân đoạn từ máy chủ...'
                : 'Bản đồ yêu cầu tuyến đường có gói hình học hoặc phiên bản tuyến đã công bố.'}
            </p>}
          </div>
        )}

        {/* Map Control Buttons */}
        {hasMapGeometry && <div className="absolute bottom-5 right-5 flex flex-col gap-2 z-10">
          <button
            type="button"
            disabled={!hasMapGeometry}
            onClick={onZoomIn}
            aria-label="Phóng to"
            title="Phóng to bản đồ"
            className="w-10 h-10 rounded-xl bg-white/95 backdrop-blur-xs border border-slate-200 shadow-md text-slate-700 hover:text-slate-900 hover:bg-white flex items-center justify-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
          </button>
          <button
            type="button"
            disabled={!hasMapGeometry}
            onClick={onZoomOut}
            aria-label="Thu nhỏ"
            title="Thu nhỏ bản đồ"
            className="w-10 h-10 rounded-xl bg-white/95 backdrop-blur-xs border border-slate-200 shadow-md text-slate-700 hover:text-slate-900 hover:bg-white flex items-center justify-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]">remove</span>
          </button>
          <button
            type="button"
            disabled={!hasMapGeometry}
            onClick={onFitBounds}
            aria-label="Xem toàn tuyến"
            title="Xem toàn bộ tim tuyến"
            className="w-10 h-10 rounded-xl bg-[var(--surface-raised)]/95 backdrop-blur-xs border border-[var(--border)] shadow-md text-[var(--foreground)] hover:text-[var(--accent-ink)] hover:bg-[var(--surface-raised)] flex items-center justify-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]">filter_center_focus</span>
          </button>
        </div>}
      </div>

  )

  const mapWarnings = !!warnings.length && (renderLayout ? (
    <ul className="space-y-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-secondary)]">
      {warnings.map((warning, index) => <li key={index} className="break-words">{warning}</li>)}
    </ul>
  ) : (
        <details className="text-xs text-[var(--text-secondary)] bg-[var(--accent-subtle)] border border-[var(--accent-border)] rounded-xl p-3">
          <summary className="font-bold text-[var(--accent-ink)] cursor-pointer flex items-center gap-1.5 select-none">
            <span className="material-symbols-outlined text-[16px] text-[var(--accent-ink)]">info</span>
            <span>Thông tin hiển thị bản đồ ({warnings.length} lưu ý)</span>
          </summary>
          <div className="mt-2 space-y-1 pl-5 border-l-2 border-amber-300">
            {warnings.map((w, i) => (
              <p key={i} className="text-slate-700">{w}</p>
            ))}
          </div>
        </details>
  ))

  const segmentTable = renderLayout ? (
    <section
      aria-label="Danh sách phân đoạn kỹ thuật"
      data-testid="kpi-technical-segments-panel"
      className="rg-holo-card flex h-full min-h-0 min-w-0 flex-col rounded-[20px]"
    >
      <h3 className="shrink-0 border-b border-[var(--border)] px-4 py-3 text-sm font-semibold text-[var(--foreground)]">
        Danh sách phân đoạn kỹ thuật{!loading && !error && ` (${segments.length})`}
      </h3>
      <div ref={segmentListRef} className="flex min-h-14 flex-1 flex-col lg:[contain:size]">
        {loading ? (
          <div className="p-4" role="status"><SkeletonLayout variant="table" /></div>
        ) : error ? (
          <p className="p-4 text-sm text-[var(--danger)]">Không tải được phân đoạn.</p>
        ) : !segments.length ? (
          <div className="flex flex-1 items-center justify-center p-4">
            <EmptyState title="Chưa có phân đoạn đã công bố trong phạm vi này." icon="inbox" />
          </div>
        ) : (
          <ol className="divide-y divide-[var(--border-subtle)]" data-testid="kpi-technical-segments-list">
            {visibleSegments.map((segment, localIdx) => {
              const globalIndex = pageStartIdx + localIdx
              const isSelected = activeSegmentId === segment.id
              return (
                <li
                  key={segment.id}
                  data-testid="kpi-technical-segment-row"
                  data-segment-id={segment.id}
                  className={`flex h-14 items-center gap-3 px-4 transition-colors ${isSelected ? 'bg-[var(--selected-bg)]' : ''}`}
                >
                  <span
                    className="w-6 shrink-0 text-right font-mono text-xs font-semibold tabular-nums text-[var(--foreground)]"
                    aria-label={`STT ${globalIndex + 1}`}
                  >
                    {globalIndex + 1}
                  </span>
                  <dl className="min-w-0 flex-1 space-y-0.5 text-xs tabular-nums text-[var(--text-secondary)]">
                    <div className="truncate">
                      <dt className="inline">Lý trình </dt>
                      <dd className="inline font-mono font-medium text-[var(--foreground)]">{segment.chainage_display}</dd>
                    </div>
                    <div className="truncate">
                      <dt className="inline">Chiều dài </dt>
                      <dd className="inline font-mono">{formatQuantity(segment.length ?? (segment.end_km_num - segment.start_km_num) * 1000)} m</dd>
                    </div>
                  </dl>
                  <ArcButton
                    type="button"
                    size="sm"
                    variant={isSelected ? 'primary' : 'secondary'}
                    className="shrink-0"
                    disabled={segment.coordinates.length < 2}
                    onClick={() => onFocusSegment(segment)}
                    aria-pressed={isSelected}
                    aria-label={`Xem đoạn ${globalIndex + 1}`}
                    title="Định vị phân đoạn"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">my_location</span>
                  </ArcButton>
                </li>
              )
            })}
          </ol>
        )}
      </div>
      {!loading && !error && segments.length > 0 && (
        <footer
          data-testid="kpi-segments-pagination"
          className="mt-auto shrink-0 border-t border-[var(--border)] px-4 py-2.5 text-xs"
        >
          {pageCount > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="tabular-nums text-[var(--text-secondary)]">
                {pageStartIdx + 1}–{Math.min(pageStartIdx + pageSize, segments.length)} / {segments.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="kpi-segments-prev-btn"
                  disabled={safePage === 1}
                  onClick={() => setSegmentOffset(pageStartIdx - pageSize)}
                  className="rounded-md border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-1 font-medium text-[var(--foreground)] hover:bg-[var(--hover-bg)] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                >
                  Trang trước
                </button>
                <span data-testid="kpi-segments-page-indicator" className="tabular-nums font-medium text-[var(--text-secondary)]">
                  Trang {safePage}/{pageCount}
                </span>
                <button
                  type="button"
                  data-testid="kpi-segments-next-btn"
                  disabled={safePage === pageCount}
                  onClick={() => setSegmentOffset(pageStartIdx + pageSize)}
                  className="rounded-md border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-1 font-medium text-[var(--foreground)] hover:bg-[var(--hover-bg)] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                >
                  Trang sau
                </button>
              </div>
            </div>
          ) : (
            <span className="tabular-nums text-[var(--text-secondary)]">
              Hiển thị {segments.length}/{segments.length} phân đoạn
            </span>
          )}
        </footer>
      )}
    </section>
  ) : (
      <div className="rg-holo-card min-w-0 rounded-[20px] overflow-hidden flex flex-col">
        <div className="p-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-sansation font-bold text-sm text-[var(--foreground)]">
            Danh sách phân đoạn kỹ thuật {loading ? '' : `(${segments.length})`}
          </h3>
          <span className="text-xs text-[var(--text-secondary)]">
            Số liệu lý trình từ gói hình học công bố
          </span>
        </div>

        <div className="rg-table-wrap !overflow-visible w-full">
          <table className="rg-table w-full table-fixed text-left text-xs [overflow-wrap:anywhere] [&_th]:whitespace-normal">
            <thead>
              <tr>
                <th className="w-[10%] text-center">STT</th>
                <th>Tên đoạn</th>
                <th>Lý trình</th>
                <th>Chiều dài</th>
                <th className="text-center">Định vị</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-4" role="status">
                    <SkeletonLayout variant="table" />
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-rose-400">
                    <div className="inline-flex items-center gap-2">
                      <span className="material-symbols-outlined text-[18px]">error</span>
                      <span>Không tải được phân đoạn.</span>
                    </div>
                  </td>
                </tr>
              ) : !segments.length ? (
                <tr>
                  <td colSpan={5} className="py-6">
                    <EmptyState title="Chưa có phân đoạn đã công bố trong phạm vi này." icon="inbox" />
                  </td>
                </tr>
              ) : (
                segments.map((s, idx) => {
                  const isSelected = s.id === activeSegmentId
                  return (
                    <tr
                      key={s.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-orange-500/10 font-semibold' : ''
                      }`}
                    >
                      <td className="text-center font-mono text-xs opacity-70">{idx + 1}</td>
                      <td className="font-medium">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${isSelected ? 'bg-orange-500 ring-2 ring-orange-500/30' : 'bg-sky-400'}`} />
                          <span>{s.section_name}</span>
                        </div>
                      </td>
                      <td className="font-mono opacity-85">
                        {s.chainage_display}
                      </td>
                      <td className="opacity-85">
                        {formatQuantity(s.length ?? (s.end_km_num - s.start_km_num) * 1000)} m
                      </td>
                      <td className="text-center">
                        <ArcButton
                          type="button"
                          size="sm"
                          variant={isSelected ? 'primary' : 'secondary'}
                          disabled={s.coordinates.length < 2}
                          onClick={() => onFocusSegment(s)}
                          className="h-auto min-h-8 max-w-full flex-wrap gap-1 whitespace-normal"
                          title={
                            s.coordinates.length < 2
                              ? 'Chưa hỗ trợ hệ tọa độ của đoạn'
                              : 'Phóng to toàn bộ đoạn trên bản đồ'
                          }
                        >
                          <span className="material-symbols-outlined text-[14px]">my_location</span>
                          <span>Xem đoạn {idx + 1}</span>
                        </ArcButton>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
  )

  return <section className="min-w-0 space-y-4">{mapHeader}
    {renderLayout ? renderLayout(map, segmentTable) : <>{map}{mapWarnings}{segmentTable}</>}
    {renderLayout && mapWarnings}
  </section>
}
