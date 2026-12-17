import { RoadMapSurface } from '../../../components/v2/RoadMap'
import { pavementNumber } from './alignmentPavementHelpers'
import { formatQuantity } from '../../../utils/formatQuantity'
import React, { useEffect, useState } from 'react'
import {
  Layers,
  Map as MapIcon,
  Grid,
  Plus,
  Minus,
  ChevronDown,
  ChevronUp,
  MapPin,
  Undo2,
  Trash2,
  Check,
  X,
  LocateFixed,
  Ruler,
  PanelRightClose,
  PanelRightOpen
} from 'lucide-react'
import { SegmentItem } from './types'
import { AlignmentMapLegend } from './AlignmentMapLegend'
import { calculateCoordsLengthKm } from './alignmentGeometryHelpers'
import { summarizePavementPreview, type PavementPreview } from './alignmentPavementDisplay'
import { MapWorkspaceBar, MapToolButton } from '../../../components/ui/MapWorkspaceBar'

export interface AlignmentMapProps {
  routeAction?: React.ReactNode
  expanded: boolean
  onToggleExpanded: () => void
  onFitRoute: () => void
  widthSegments: SegmentItem[]
  onSelectWidth: (segment: SegmentItem) => void
  mapContainerRef: React.RefObject<HTMLDivElement | null>
  mapRef: React.RefObject<any>
  mapLayer: 'SATELLITE' | 'VECTOR'
  onSetMapLayer: (layer: 'SATELLITE' | 'VECTOR') => void
  showSlabsAndJoints: boolean
  onToggleSlabsAndJoints: () => void
  cursorPos: { lat: number; lng: number; elevation: string; station: string }
  rulerActive: boolean
  onToggleRuler: () => void
  onSelectAllRoute: () => void
  selectedSegmentId: string | null
  segments: SegmentItem[]
  importedLengthKm: number
  slabLengthM: number | string
  slabThicknessCm: number | string
  pavementStatus?: string
  pavementPreview?: PavementPreview
  // Props cho tuyến nhánh và phân đoạn kích hoạt
  branches?: any[]
  selectedTargetType?: string
  currentBranch?: any
  // Props cho chế độ chấm điểm tim tuyến trên bản đồ
  isPickingOnMap?: boolean
  pickedCoords?: [number, number][]
  detectedDivergeStation?: { km: number; stationText: string; distanceMeters: number } | null
  onRemoveLastPickedCoord?: () => void
  onClearAllPickedCoords?: () => void
  onFinishPickingCoords?: () => void
  onCancelPickingCoords?: () => void
  inspectorOpen?: boolean
  onToggleInspector?: () => void
}

export const AlignmentMap: React.FC<AlignmentMapProps> = ({
  routeAction,
  expanded,
  onToggleExpanded,
  onFitRoute,
  widthSegments,
  onSelectWidth,
  mapContainerRef,
  mapRef,
  mapLayer,
  onSetMapLayer,
  showSlabsAndJoints,
  onToggleSlabsAndJoints,
  cursorPos,
  rulerActive,
  onToggleRuler,
  onSelectAllRoute,
  selectedSegmentId,
  segments,
  importedLengthKm,
  pavementPreview,
  pavementStatus,
  branches = [],
  selectedTargetType = 'MAINLINE',
  currentBranch = null,
  isPickingOnMap = false,
  pickedCoords = [],
  detectedDivergeStation = null,
  onRemoveLastPickedCoord,
  onClearAllPickedCoords,
  onFinishPickingCoords,
  onCancelPickingCoords,
  inspectorOpen = true,
  onToggleInspector
}) => {
  // Thu gọn mặc định Mặt cắt ngang để giải phóng tối đa không gian bản đồ
  const [isCrossSectionMinimized, setIsCrossSectionMinimized] = useState<boolean>(true)
  const pickedLenKm = calculateCoordsLengthKm(pickedCoords)
  const widthRows = widthSegments.filter(row => Number.isFinite(row.roadWidthM) && row.roadWidthM > 0)
  const maxWidth = widthRows.reduce((max, row) => Math.max(max, row.roadWidthM), 0)

  // Resize MapLibre smoothly whenever Sidebar/Inspector panel collapses or expands
  useEffect(() => {
    const el = mapContainerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let rafId = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        try {
          mapRef.current?.resize?.()
        } catch {
          // ignore if map is disposing
        }
      })
    })
    observer.observe(el)
    return () => {
      cancelAnimationFrame(rafId)
      observer.disconnect()
    }
  }, [mapContainerRef, mapRef])

  return (
    <div className="rg-geo-panel rg-geo-map-panel" data-map-expanded={expanded || undefined}>
      <div className="rg-geo-panel-head"><h2>Hình học tuyến</h2>{routeAction}</div>
      <RoadMapSurface label="Hình học tuyến" className="rg-road-specialized rg-road-editor" expanded={expanded} onCollapse={onToggleExpanded}>
      <MapWorkspaceBar
        variant="docked"
        left={
          <>
            <MapToolButton
              active={mapLayer === 'SATELLITE'}
              onClick={() => onSetMapLayer('SATELLITE')}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Vệ tinh</span>
            </MapToolButton>
            <MapToolButton
              active={mapLayer === 'VECTOR'}
              onClick={() => onSetMapLayer('VECTOR')}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Bản đồ số</span>
            </MapToolButton>
            <MapToolButton
              active={showSlabsAndJoints}
              onClick={onToggleSlabsAndJoints}
              title="Bật/Tắt hiển thị lưới tấm bê tông, khe co giãn, khe giãn nở và thông số 2 mép đường"
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Tấm &amp; Khe bê tông</span>
            </MapToolButton>
          </>
        }
        center={
          <div className="flex items-center gap-2 bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-1 rounded-full font-mono text-xs text-[var(--foreground)]">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span className="text-[var(--text-secondary)]">
              {Number.isFinite(cursorPos.lat) && Number.isFinite(cursorPos.lng) ? `${cursorPos.lat}° N, ${cursorPos.lng}° E` : 'Chưa có vị trí con trỏ'}
            </span>
            <span className="text-[var(--border)]">|</span>
            <span className="text-[var(--accent-ink)] font-semibold">H: {cursorPos.elevation}</span>
            <span className="text-[var(--border)]">|</span>
            <span className="font-bold text-[var(--foreground)]">{cursorPos.station}</span>
          </div>
        }
        right={
          <>
            <MapToolButton data-map-expand="" aria-pressed={expanded} onClick={onToggleExpanded}>
              {expanded ? 'Thu gọn bản đồ' : 'Mở rộng bản đồ'}
            </MapToolButton>
            <MapToolButton onClick={onFitRoute} aria-label="Xem toàn tuyến" title="Xem toàn tuyến">
              <LocateFixed aria-hidden="true" size={15} />
            </MapToolButton>
            <MapToolButton active={rulerActive} aria-pressed={rulerActive} onClick={onToggleRuler} title="Đo khoảng cách">
              <Ruler aria-hidden="true" size={15} /> Đo khoảng cách
            </MapToolButton>
            <div className="flex items-center gap-0.5 bg-[var(--surface-raised)] border border-[var(--border)] p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => mapRef.current?.zoomIn()}
                className="w-7 h-7 rounded hover:bg-[var(--hover-bg)] text-[var(--text-secondary)] hover:text-[var(--foreground)] flex items-center justify-center transition-colors cursor-pointer"
                title="Phóng to"
                aria-label="Phóng to"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => mapRef.current?.zoomOut()}
                className="w-7 h-7 rounded hover:bg-[var(--hover-bg)] text-[var(--text-secondary)] hover:text-[var(--foreground)] flex items-center justify-center transition-colors cursor-pointer"
                title="Thu nhỏ"
                aria-label="Thu nhỏ"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
            </div>
            {onToggleInspector && (
              <MapToolButton
                onClick={onToggleInspector}
                aria-expanded={inspectorOpen}
                title={inspectorOpen ? 'Ẩn bảng điều khiển bên phải' : 'Mở bảng điều khiển bên phải'}
              >
                {inspectorOpen ? (
                  <>
                    <PanelRightClose className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Ẩn bảng điều khiển</span>
                  </>
                ) : (
                  <>
                    <PanelRightOpen className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                    <span>Mở bảng điều khiển</span>
                  </>
                )}
              </MapToolButton>
            )}
          </>
        }
      />

      <div className={`rg-geo-map-shell ${expanded ? 'rg-geo-expanded-map' : 'rg-geo-alignment-map'} flex flex-col justify-end select-none`}>
        {/* FLOATING ACTION BAR: CHẾ ĐỘ CHẤM ĐIỂM TIM TUYẾN TRÊN BẢN ĐỒ */}
        {isPickingOnMap && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-40 pointer-events-auto flex items-center gap-3 bg-white/95 backdrop-blur-md px-4 py-2.5 rounded-2xl text-slate-900 shadow-2xl border border-amber-500/70 animate-in fade-in zoom-in-95 max-w-2xl w-[94%] sm:w-full">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="p-1.5 bg-amber-500/20 text-amber-800 rounded-lg animate-pulse shrink-0">
                <MapPin className="w-4 h-4" />
              </span>
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-amber-800 truncate">
                    Chọn điểm trên tim tuyến nhánh
                  </span>
                  {detectedDivergeStation && (
                    <span className="text-[10px] font-mono font-bold bg-amber-50 border border-amber-500/60 text-amber-800 px-2 py-0.5 rounded-md shrink-0">
                      Rẽ tại {detectedDivergeStation.stationText} ({detectedDivergeStation.distanceMeters}m từ tim)
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-slate-700 font-mono">
                  Đã chấm <strong className="text-slate-900">{pickedCoords.length}</strong> điểm • Dài:{' '}
                  <strong className="text-amber-800">
                    {pickedLenKm >= 1 ? `${pickedLenKm.toFixed(2)} km` : `${Math.round(pickedLenKm * 1000)} m`}
                  </strong>
                  {pickedCoords.length === 0 && (
                    <span className="text-slate-600 italic"> (Chọn điểm đầu tiên gần tim đường để tự nhận diện điểm rẽ)</span>
                  )}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onRemoveLastPickedCoord}
                disabled={pickedCoords.length === 0}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-xs font-semibold text-slate-800 transition-colors flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                title="Hoàn tác điểm vừa chấm gần nhất"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Hoàn tác</span>
              </button>

              <button
                type="button"
                onClick={onClearAllPickedCoords}
                disabled={pickedCoords.length === 0}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-red-50 disabled:opacity-40 text-xs font-semibold text-slate-700 hover:text-red-800 transition-colors flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                title="Xóa hết tất cả các điểm đã chấm"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Xóa tất cả</span>
              </button>

              <button
                type="button"
                onClick={onFinishPickingCoords}
                className="px-3 py-1.5 rounded-lg [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] text-xs font-bold transition-colors shadow-xs flex items-center gap-1 cursor-pointer"
                title="Hoàn tất và lưu tọa độ"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Hoàn tất</span>
              </button>

              <button
                type="button"
                onClick={onCancelPickingCoords}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                title="Hủy bỏ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* MAPLIBRE GL JS CONTAINER */}
        <div className="absolute inset-0 z-10">
          <div ref={mapContainerRef} className="h-full w-full" />
        </div>

        {/* MAP FLOATING BOTTOM OVERLAYS (Collapsed by default so map canvas stays unobstructed) */}
        <div className="relative z-30 p-3 flex flex-col md:flex-row items-end justify-between gap-3 pointer-events-none">
            {/* Bottom Left: Engineering Cross-Section & Slabs HUD */}
            <div className={`pointer-events-auto bg-[color-mix(in_oklab,var(--surface-raised)_94%,transparent)] backdrop-blur-md p-2.5 rounded-xl text-[var(--foreground)] shadow-lg flex flex-col gap-2 border border-[var(--border)] text-xs transition-all ${isCrossSectionMinimized ? 'w-auto max-w-xs' : 'max-w-sm md:max-w-md w-full'}`}>
              {(() => {
                const isAll = selectedSegmentId === 'ALL' || !selectedSegmentId
                const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0
                const metric = (value: number | string | undefined | null, unit: string) => {
                  const number = pavementNumber(value ?? undefined)
                  return positive(number) ? `${formatQuantity(number)} ${unit}` : 'Chưa có dữ liệu'
                }
                const selectedBranch = currentBranch && selectedTargetType === currentBranch.id ? currentBranch : null
                let currSeg: any = null
                let branch: any = selectedBranch
                if (!isAll) {
                  currSeg = (selectedBranch ? selectedBranch.segments || [] : segments).find((s: any) => s.id === selectedSegmentId) || null
                  if (!currSeg && !selectedBranch) {
                    for (const candidate of branches) {
                      if (candidate.id === selectedSegmentId) { currSeg = candidate; branch = candidate; break }
                      const found = candidate.segments?.find((s: any) => s.id === selectedSegmentId)
                      if (found) { currSeg = found; branch = candidate; break }
                    }
                  }
                }
                const routeSegments = selectedBranch ? selectedBranch.segments || [] : segments
                const completeLengths = routeSegments.length > 0 && routeSegments.every((s: any) => positive(s.lengthKm))
                const totalRouteKm = completeLengths ? routeSegments.reduce((sum: number, s: any) => sum + s.lengthKm, 0)
                  : routeSegments.length === 0 ? (selectedBranch ? selectedBranch.lengthKm : importedLengthKm) : null
                const completeWidths = completeLengths && routeSegments.every((s: any) => positive(s.roadWidthM))
                const avgRoadWidth = completeWidths
                  ? routeSegments.reduce((sum: number, s: any) => sum + s.roadWidthM * s.lengthKm, 0) / totalRouteKm
                  : routeSegments.length === 0 && selectedBranch ? selectedBranch.roadWidthM : null
                const currW = isAll ? avgRoadWidth : currSeg?.roadWidthM
                const halfWidth = positive(currW) ? currW / 2 : null
                const summary = summarizePavementPreview(pavementPreview, isAll ? undefined : currSeg?.id || null, !!branch)
                const countText = (count: number | null, missing: string[], unit: string) => count === null ? missing.join('; ') : `${count.toLocaleString('vi-VN')} ${unit} thực`
                const displayTitle = isAll
                  ? (selectedBranch ? `[${selectedBranch.code}] Toàn tuyến nhánh` : 'Toàn tuyến trục chính')
                  : currSeg ? `${branch ? `[${branch.code}] ` : ''}${currSeg.code}` : 'Chưa chọn được phân đoạn'

              return (
                <>
                  {/* HUD Header với Nút Minimize/Expand */}
                  <div className="flex items-start justify-between gap-2.5 border-b border-[var(--border)] pb-2" data-testid="alignment-hud-header">
                    <div className="min-w-0 flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        <span className="font-bold text-[var(--foreground)] text-xs tracking-wide uppercase leading-tight">
                          Mặt Cắt Ngang &amp; Thông Số
                        </span>
                        <span
                          data-testid="alignment-route-type-badge"
                          className={`inline-flex items-center h-5 px-2 rounded-md border font-mono text-[10px] font-bold uppercase tracking-wide leading-none shrink-0 ${
                            !!branch
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-800'
                              : 'bg-sky-500/15 border-sky-500/40 text-sky-700'
                          }`}
                        >
                          {!!branch ? 'Tuyến Nhánh' : 'Trục Chính'}
                        </span>
                      </div>
                      <span
                        data-testid="alignment-route-display-title"
                        className="font-mono text-xs font-semibold text-[var(--accent-ink)] leading-snug break-words pl-4"
                        title={displayTitle}
                      >
                        {displayTitle}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-expanded={!isCrossSectionMinimized}
                      onClick={() => setIsCrossSectionMinimized(!isCrossSectionMinimized)}
                      className="w-7 h-7 shrink-0 rounded-lg border border-transparent hover:border-[var(--border)] hover:bg-[var(--hover-bg)] text-[var(--text-secondary)] hover:text-[var(--foreground)] flex items-center justify-center transition-colors cursor-pointer"
                      title={isCrossSectionMinimized ? 'Mở rộng bảng' : 'Thu nhỏ bảng'}
                    >
                      {isCrossSectionMinimized ? (
                        <ChevronUp className="w-4 h-4 text-[var(--accent-ink)]" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  {/* Phần nội dung có thể thu gọn */}
                  {!isCrossSectionMinimized && (
                    <div className="flex flex-col gap-2 pt-0.5">
                      {/* 1. THÔNG SỐ 2 MÉP ĐƯỜNG & BỀ RỘNG W */}
                      <div className="bg-[var(--surface-subtle)] p-2 rounded-lg border border-[var(--border)] flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[var(--text-muted)] font-medium">
                            {isAll ? 'Bề rộng mặt đường TB (W):' : 'Bề rộng mặt đường (W):'}
                          </span>
                          <span className="font-mono font-bold text-[var(--accent-ink)] text-xs">{metric(currW, 'm')}</span>
                        </div>

                        {/* Sơ đồ mặt cắt đồ họa trực quan (high-contrast schematic canvas) */}
                        <div className="relative mt-1 pt-4 pb-2 px-2 bg-slate-50 text-slate-800 rounded border border-[var(--border)] flex flex-col items-center">
                          <div className="absolute top-1 inset-x-2 flex items-center justify-between text-[9px] font-mono text-emerald-400">
                            <span>|←</span>
                            <span className="font-bold">W = {metric(currW, 'm')}</span>
                            <span>→|</span>
                          </div>

                          <div className="w-full h-5 rounded flex items-center overflow-hidden border border-slate-600 bg-slate-100 text-[10px] font-mono font-bold">
                            <div className="flex-1 h-full bg-cyan-50 border-r border-dashed border-white flex items-center justify-center text-cyan-800">
                              Nửa Trái ({metric(halfWidth, 'm')})
                            </div>
                            <div className="flex-1 h-full bg-rose-50 flex items-center justify-center text-rose-800">
                              Nửa Phải ({metric(halfWidth, 'm')})
                            </div>
                          </div>

                          <div className="w-full flex items-center justify-between text-[10px] font-mono font-bold mt-1.5 pt-1 border-t border-slate-200">
                            <span className="text-cyan-800 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 inline-block" />
                              Mép Trái: {metric(halfWidth, 'm')}
                            </span>
                            <span className="text-slate-600 text-[9px]">{positive(currW) ? 'CL (0.0m)' : 'CL'}</span>
                            <span className="text-rose-800 flex items-center gap-1">
                              Mép Phải: {metric(halfWidth, 'm')}
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-400 inline-block" />
                            </span>
                          </div>
                        </div>
                      </div>

                      <span className="text-[10px] text-[var(--accent-ink)]">{pavementStatus || 'Preview — chưa lưu/chưa xác nhận · Theo chiều Km tăng'}</span>
                      <div className="grid grid-cols-1 gap-2 text-[11px]">
                        <div className="bg-[var(--surface-subtle)] p-2 rounded-lg border border-[var(--border)] flex flex-col gap-0.5">
                          <span className="text-[10px] text-[var(--text-muted)] font-semibold flex items-center gap-1">
                            <span>Tấm BTXM (T)</span>
                          </span>
                          <span className="font-mono font-bold text-[var(--foreground)] text-xs">
                            {summary.dimensions}
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)]">
                            {isAll ? 'Toàn tuyến: ' : 'Đoạn này: '}<strong className="text-[var(--foreground)]">{countText(summary.slabCount, summary.slabMissing, 'tấm')}</strong>
                          </span>
                        </div>

                      </div>
                    </div>
                  )}
                </>
              )
            })()}
          </div>

          {/* Bottom Right: GIS Map Legend */}
          <AlignmentMapLegend />
        </div>
      </div>
      </RoadMapSurface>
      {widthRows.length > 0 && <section className="grid gap-2" aria-label="Bề rộng mặt đường">
        <div className="rg-geo-panel-head"><h3>Bề rộng mặt đường</h3><span>Cùng tỷ lệ, chọn đoạn để xem gần</span></div>
        <div className="rg-geo-widths">
          {widthRows.map(row => <button type="button" key={row.id} aria-pressed={selectedSegmentId === row.id}
            onClick={() => onSelectWidth(row)}>
            <span>{row.code}</span><strong>{formatQuantity(row.roadWidthM)} m</strong>
            <span className="rg-geo-width-scale" aria-hidden="true"><i style={{ width: `${row.roadWidthM / maxWidth * 100}%` }} /></span>
            {Number.isFinite(row.startKm) && Number.isFinite(row.endKm) && <small>
              {formatQuantity(row.startKm * 1000)} – {formatQuantity(row.endKm * 1000)} m
            </small>}
          </button>)}
        </div>
      </section>}
    </div>
  )
}
