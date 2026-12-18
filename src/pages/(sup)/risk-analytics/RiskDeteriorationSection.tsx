import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { EmptyState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { formatQuantity } from '../../../utils/formatQuantity'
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
  const map = (
    <>
      {/* Header card */}
      <div className="office-reporting-panel overflow-hidden">
        <div className="office-reporting-section-head">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-bold">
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
        <div role="alert" className="flex items-start gap-3 p-4 rounded-xl border border-[var(--line)] bg-[var(--soft)] text-[var(--ink)] text-xs">
          <span className="material-symbols-outlined text-[18px] text-[var(--bad)] shrink-0 mt-0.5">error</span>
          <div>
            <p className="font-bold">{error ? 'Không tải được tuyến và phân đoạn.' : mapError}</p>
            {error && <p className="mt-0.5 text-[var(--bad)]">{error}</p>}
          </div>
        </div>
      )}

      {/* Map Container */}
      <div className={`relative overflow-hidden rounded-[16px] border border-[var(--line)] shadow-2xs ${renderLayout
        ? hasMapGeometry ? 'h-[clamp(16rem,42vh,26rem)] bg-[var(--soft)]' : 'h-28 bg-[var(--soft)]'
        : 'h-[420px] bg-[var(--soft)]'}`}>
        <div ref={mapContainerRef} className={`w-full h-full ${hasMapGeometry ? '' : 'invisible'}`} />

        {!hasMapGeometry && (
          <div className={`absolute inset-0 flex flex-col items-center justify-center text-center p-4 ${renderLayout ? 'text-[var(--muted)]' : 'text-[var(--muted)] bg-[var(--soft)] backdrop-blur-xs'}`}>
            <span className="material-symbols-outlined text-[40px] text-[var(--muted)] mb-2">
              {loading ? 'hourglass_top' : error || mapError ? 'map_off' : 'explore_off'}
            </span>
            <p className="text-sm font-semibold">
              {loading
                ? 'Đang tải bản đồ tuyến…'
                : error || mapError
                ? 'Chưa thể hiển thị bản đồ tuyến.'
                : 'Chưa có hình học phù hợp để hiển thị bản đồ tuyến.'}
            </p>
            {!renderLayout && <p className="text-xs text-[var(--muted)] mt-1 max-w-md">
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
            className="w-10 h-10 rounded-xl bg-white/95 backdrop-blur-xs border border-[var(--line)] shadow-md text-[var(--ink)] hover:text-[var(--ink)] hover:bg-white flex items-center justify-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
          </button>
          <button
            type="button"
            disabled={!hasMapGeometry}
            onClick={onZoomOut}
            aria-label="Thu nhỏ"
            title="Thu nhỏ bản đồ"
            className="w-10 h-10 rounded-xl bg-white/95 backdrop-blur-xs border border-[var(--line)] shadow-md text-[var(--ink)] hover:text-[var(--ink)] hover:bg-white flex items-center justify-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]">remove</span>
          </button>
          <button
            type="button"
            disabled={!hasMapGeometry}
            onClick={onFitBounds}
            aria-label="Xem toàn tuyến"
            title="Xem toàn bộ tim tuyến"
            className="w-10 h-10 rounded-xl bg-[var(--surface)]/95 backdrop-blur-xs border border-[var(--line)] shadow-md text-[var(--ink)] hover:text-[var(--brand)] hover:bg-[var(--surface)] flex items-center justify-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]">filter_center_focus</span>
          </button>
        </div>}
      </div>

      {/* Warnings / Coordinate Info */}
      {!!warnings.length && (
        <details className="text-xs text-[var(--muted)] bg-[var(--tint)] border border-[var(--accent)] rounded-xl p-3">
          <summary className="font-bold text-[var(--brand)] cursor-pointer flex items-center gap-1.5 select-none">
            <span className="material-symbols-outlined text-[16px] text-[var(--brand)]">info</span>
            <span>Thông tin hiển thị bản đồ ({warnings.length} lưu ý)</span>
          </summary>
          <div className="mt-2 space-y-1 pl-5 border-l-2 border-[var(--line)]">
            {warnings.map((w, i) => (
              <p key={i} className="text-[var(--ink)]">{w}</p>
            ))}
          </div>
        </details>
      )}

    </>
  )

  const segmentTable = (
      <div className="office-reporting-panel overflow-hidden flex flex-col">
        <div className="p-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[var(--brand)]">segment</span>
            <h3 className="font-bold text-sm">
              Danh sách phân đoạn kỹ thuật {loading ? '' : `(${segments.length})`}
            </h3>
          </div>
          {!renderLayout && <span className="text-xs opacity-70">
            Số liệu lý trình từ gói hình học công bố
          </span>}
        </div>

        <div className={`rg-table-wrap overflow-auto w-full ${renderLayout ? 'max-h-[420px]' : ''}`}>
          <table className="rg-table w-full text-left text-xs">
            <thead>
              <tr>
                <th className="w-12 text-center">STT</th>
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
                  <td colSpan={5} className="p-8 text-center text-[var(--bad)]">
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
                        isSelected ? 'bg-[var(--tint)] font-semibold' : ''
                      }`}
                    >
                      <td className="pm-stt text-center text-xs text-[var(--muted)]">{idx + 1}</td>
                      <td className="font-medium">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${isSelected ? 'bg-[var(--brand)] ring-2 ring-[var(--brand)]' : 'bg-[var(--info)]'}`} />
                          <span>{s.section_name}</span>
                        </div>
                      </td>
                      <td className="tabular-nums opacity-85">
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
                          className="gap-1"
                          title={
                            s.coordinates.length < 2
                              ? 'Chưa hỗ trợ hệ tọa độ của đoạn'
                              : 'Phóng to toàn bộ đoạn trên bản đồ'
                          }
                        >
                          <span className="material-symbols-outlined text-[14px]">my_location</span>
                          <span>Xem đoạn</span>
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

  return renderLayout ? renderLayout(map, segmentTable) : <section className="space-y-4">{map}{segmentTable}</section>
}
