import { formatQuantity } from '../../../utils/formatQuantity'
import React, { useEffect, useState } from 'react'
import {
  Layers,
  Map as MapIcon,
  Plus,
  Minus,
  ChevronDown,
  ChevronUp,
  MapPin,
  Undo2,
  Trash2,
  Check,
  X,
  PanelRightClose,
  PanelRightOpen,
  SlidersHorizontal
} from 'lucide-react'
import { SegmentItem } from './types'
import type { useInteractiveWidthEdit } from './useInteractiveWidthEdit'
import { AlignmentMapLegend } from './AlignmentMapLegend'
import { calculateCoordsLengthKm } from './alignmentGeometryHelpers'
import { MapWorkspaceBar, MapToolButton } from '../../../components/ui/MapWorkspaceBar'

export interface AlignmentMapProps {
  mapContainerRef: React.RefObject<HTMLDivElement | null>
  mapRef: React.RefObject<any>
  mapLayer: 'SATELLITE' | 'VECTOR'
  onSetMapLayer: (layer: 'SATELLITE' | 'VECTOR') => void
  cursorPos: { lat: number; lng: number; elevation: string; station: string }
  rulerActive: boolean
  onToggleRuler: () => void
  onSelectAllRoute: () => void
  selectedSegmentId: string | null
  segments: SegmentItem[]
  importedLengthKm: number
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
  widthEdit?: ReturnType<typeof useInteractiveWidthEdit>
  stationOriginMeters?: number
  surveyWidthMeters?: number | null
}

export const AlignmentMap: React.FC<AlignmentMapProps> = ({
  mapContainerRef,
  mapRef,
  mapLayer,
  onSetMapLayer,
  cursorPos,
  rulerActive,
  onToggleRuler,
  onSelectAllRoute,
  selectedSegmentId,
  segments,
  importedLengthKm,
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
  onToggleInspector,
  widthEdit,
  stationOriginMeters = 0,
  surveyWidthMeters = null
}) => {
  // Thu gọn mặc định Mặt cắt ngang để giải phóng tối đa không gian bản đồ
  const [isCrossSectionMinimized, setIsCrossSectionMinimized] = useState<boolean>(true)
  const pickedLenKm = calculateCoordsLengthKm(pickedCoords)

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
    <div className="rg-holo-card flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl">
      <MapWorkspaceBar
        variant="docked"
        left={
          <>
            <MapToolButton
              active={mapLayer === 'SATELLITE'}
              onClick={() => onSetMapLayer('SATELLITE')}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Ảnh vệ tinh HD</span>
            </MapToolButton>
            <MapToolButton
              active={mapLayer === 'VECTOR'}
              onClick={() => onSetMapLayer('VECTOR')}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Bản đồ số</span>
            </MapToolButton>
            {widthEdit?.canEditWidth && (
              <MapToolButton
                active={widthEdit.active}
                data-testid="toggle-interactive-width-btn"
                onClick={() => (widthEdit.active ? widthEdit.requestFinishWidthEdit() : widthEdit.startWidthEdit())}
                title={widthEdit.active ? 'Kết thúc chế độ chỉnh bề rộng' : 'Chỉnh bề rộng mặt đường trực tiếp trên tim tuyến'}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{widthEdit.active ? 'Xong' : 'Chỉnh bề rộng'}</span>
              </MapToolButton>
            )}
          </>
        }
        center={
          <div className="flex items-center gap-2 bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-1 rounded-full tabular-nums text-xs text-[var(--foreground)]">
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

      <div className="relative isolate flex h-[clamp(22rem,65dvh,41.25rem)] flex-col justify-end overflow-hidden bg-slate-950 select-none xl:h-auto xl:min-h-0 xl:flex-1">
        {/* COMPACT BOTTOM BAR: CHẾ ĐỘ CHỈNH BỀ RỘNG TRÊN MAPLIBRE */}
        {widthEdit?.active && widthEdit.canEditWidth && (() => {
          const originM = Number.isFinite(stationOriginMeters) ? stationOriginMeters : 0
          const formatRangeInput = (offsetM: number | null) => {
            if (offsetM === null || !Number.isFinite(offsetM)) return ''
            return widthEdit.unit === 'km'
              ? String(Number(((originM + offsetM) / 1000).toFixed(3)))
              : String(Number(offsetM.toFixed(1)))
          }
          const stepLabel =
            widthEdit.step === 'PICK_START'
              ? 'Chấm điểm đầu'
              : widthEdit.step === 'PICK_END'
                ? 'Chấm điểm cuối'
                : 'Kéo mép đường'
          const hasSelection = widthEdit.fromOffsetMeters !== null || widthEdit.toOffsetMeters !== null
          return (
            <div
              data-testid="interactive-width-hud"
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-40 pointer-events-auto bg-[var(--surface-raised)]/95 backdrop-blur-md px-3 py-2 rounded-xl text-[var(--foreground)] shadow-lg border border-[var(--border-strong)] max-w-[96%] w-max"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[var(--accent-subtle)] text-[var(--accent-ink)] font-semibold whitespace-nowrap">
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>{stepLabel}</span>
                </span>

                <div className="flex items-center gap-1">
                  <label className="flex items-center gap-1">
                    <span className="text-[11px] text-[var(--text-secondary)] font-medium">Đầu</span>
                    <input
                      type="number"
                      step={widthEdit.unit === 'km' ? '0.001' : '1'}
                      aria-label="Lý trình đầu chỉnh bề rộng"
                      value={formatRangeInput(widthEdit.fromOffsetMeters)}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value)
                        if (Number.isFinite(v)) widthEdit.updateRangeFromInput('from', v)
                      }}
                      className="w-20 h-7 px-2 rounded-md bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--foreground)] tabular-nums text-xs focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                      placeholder={widthEdit.unit === 'km' ? '0.000' : '0'}
                    />
                  </label>
                  <span className="text-[var(--text-muted)]">–</span>
                  <label className="flex items-center gap-1">
                    <span className="text-[11px] text-[var(--text-secondary)] font-medium">Cuối</span>
                    <input
                      type="number"
                      step={widthEdit.unit === 'km' ? '0.001' : '1'}
                      aria-label="Lý trình cuối chỉnh bề rộng"
                      value={formatRangeInput(widthEdit.toOffsetMeters)}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value)
                        if (Number.isFinite(v)) widthEdit.updateRangeFromInput('to', v)
                      }}
                      className="w-20 h-7 px-2 rounded-md bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--foreground)] tabular-nums text-xs focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                      placeholder={widthEdit.unit === 'km' ? '0.200' : '200'}
                    />
                  </label>
                  <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => widthEdit.setUnit('m')}
                      className={`px-1.5 py-0.5 rounded font-semibold cursor-pointer ${widthEdit.unit === 'm' ? '[background:var(--cta-bg)] text-[var(--cta-fg)]' : 'text-[var(--text-secondary)]'}`}
                    >
                      m
                    </button>
                    <button
                      type="button"
                      onClick={() => widthEdit.setUnit('km')}
                      className={`px-1.5 py-0.5 rounded font-semibold cursor-pointer ${widthEdit.unit === 'km' ? '[background:var(--cta-bg)] text-[var(--cta-fg)]' : 'text-[var(--text-secondary)]'}`}
                    >
                      Km
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-1">
                  <span className="text-[11px] text-[var(--text-secondary)] font-medium">Bề rộng (m)</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    max={surveyWidthMeters ?? 60}
                    aria-label="Bề rộng mặt đường chỉnh sửa (m)"
                    value={Number.isFinite(widthEdit.previewWidthMeters) ? widthEdit.previewWidthMeters : ''}
                    onChange={(e) => widthEdit.updatePreviewWidth(parseFloat(e.target.value))}
                    className="w-16 h-7 px-2 rounded-md bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--foreground)] tabular-nums text-xs font-bold focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                  />
                  {surveyWidthMeters && (
                    <span className="text-[10px] tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                      ≤{formatQuantity(surveyWidthMeters)}m
                    </span>
                  )}
                </label>

                <div className="flex items-center gap-1.5 pl-1 border-l border-[var(--border)]">
                  {widthEdit.canUndo && (
                    <button
                      type="button"
                      data-testid="undo-interactive-width-btn"
                      onClick={widthEdit.undoLastWidthChange}
                      title="Hoàn tác thao tác gần nhất"
                      className="h-7 px-2 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-muted)] text-xs font-medium text-[var(--foreground)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      <span>Hoàn tác</span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="cancel-interactive-width-btn"
                    onClick={widthEdit.cancelWidthEdit}
                    title={hasSelection ? 'Hủy phạm vi đang chọn' : 'Đóng chế độ chỉnh bề rộng'}
                    className="h-7 px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-muted)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--foreground)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Hủy</span>
                  </button>
                  <button
                    type="button"
                    data-testid="confirm-interactive-width-btn"
                    disabled={
                      widthEdit.fromOffsetMeters === null ||
                      widthEdit.toOffsetMeters === null ||
                      Boolean(widthEdit.validationError)
                    }
                    onClick={widthEdit.confirmWidthEdit}
                    className="h-7 px-3 rounded-md [background:var(--cta-bg)] hover:opacity-95 disabled:opacity-40 text-[var(--cta-fg)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Áp dụng</span>
                  </button>
                  <button
                    type="button"
                    data-testid="finish-interactive-width-btn"
                    onClick={widthEdit.requestFinishWidthEdit}
                    title="Kết thúc chế độ chỉnh bề rộng"
                    className="h-7 px-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--surface-raised)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--foreground)] inline-flex items-center cursor-pointer"
                  >
                    Xong
                  </button>
                </div>
              </div>

              {widthEdit.confirmExitOpen && (
                <div
                  data-testid="confirm-exit-width-bar"
                  className="mt-2 pt-2 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <span className="font-medium text-[var(--accent-ink)]">
                    Còn khoảng bề rộng đang chỉnh chưa áp dụng.
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="confirm-apply-and-finish-btn"
                      onClick={widthEdit.confirmApplyAndFinish}
                      disabled={Boolean(widthEdit.validationError)}
                      className="h-7 px-2.5 rounded-md [background:var(--cta-bg)] disabled:opacity-40 text-[var(--cta-fg)] font-semibold cursor-pointer"
                    >
                      Áp dụng &amp; Xong
                    </button>
                    <button
                      type="button"
                      data-testid="confirm-discard-and-finish-btn"
                      onClick={widthEdit.confirmDiscardAndFinish}
                      className="h-7 px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--foreground)] font-medium cursor-pointer"
                    >
                      Bỏ thay đổi
                    </button>
                    <button
                      type="button"
                      onClick={widthEdit.dismissConfirmExit}
                      className="h-7 px-2 rounded-md text-[var(--text-muted)] hover:text-[var(--foreground)] cursor-pointer"
                    >
                      Ở lại
                    </button>
                  </div>
                </div>
              )}

              {widthEdit.validationError && (
                <p role="alert" className="mt-1.5 text-[11px] font-medium text-[var(--danger)]">
                  {widthEdit.validationError}
                </p>
              )}
            </div>
          )
        })()}

        {/* FLOATING ACTION BAR: CHẾ ĐỘ CHẤM ĐIỂM TIM TUYẾN TRÊN BẢN ĐỒ */}
        {isPickingOnMap && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-40 pointer-events-auto flex items-center gap-3 bg-slate-900/95 backdrop-blur-md px-4 py-2.5 rounded-2xl text-white shadow-2xl border border-amber-500/70 animate-in fade-in zoom-in-95 max-w-2xl w-[94%] sm:w-full">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="p-1.5 bg-amber-500/20 text-amber-400 rounded-lg animate-pulse shrink-0">
                <MapPin className="w-4 h-4" />
              </span>
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-amber-300 truncate">
                    Chế độ chấm điểm tim tuyến nhánh (Click trên bản đồ)
                  </span>
                  {detectedDivergeStation && (
                    <span className="text-[10px] tabular-nums font-bold bg-amber-950/80 border border-amber-500/60 text-amber-300 px-2 py-0.5 rounded-md shrink-0">
                      Rẽ tại {detectedDivergeStation.stationText} ({detectedDivergeStation.distanceMeters}m từ tim)
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-slate-300 tabular-nums">
                  Đã chấm <strong className="text-white">{pickedCoords.length}</strong> điểm • Dài:{' '}
                  <strong className="text-amber-400">
                    {pickedLenKm >= 1 ? `${pickedLenKm.toFixed(2)} km` : `${Math.round(pickedLenKm * 1000)} m`}
                  </strong>
                  {pickedCoords.length === 0 && (
                    <span className="text-slate-400 italic"> (Click điểm đầu tiên gần tim đường để tự nhận diện điểm rẽ)</span>
                  )}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onRemoveLastPickedCoord}
                disabled={pickedCoords.length === 0}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-200 transition-colors flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                title="Hoàn tác điểm vừa chấm gần nhất"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Hoàn tác</span>
              </button>

              <button
                type="button"
                onClick={onClearAllPickedCoords}
                disabled={pickedCoords.length === 0}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-red-900/60 disabled:opacity-40 text-xs font-semibold text-slate-300 hover:text-red-300 transition-colors flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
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
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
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
        <div className="relative z-30 px-3 pt-3 pb-7 flex flex-col md:flex-row items-end justify-between gap-3 pointer-events-none">
            {/* Bottom Left: Engineering Cross-Section */}
            <div className={`pointer-events-auto bg-[color-mix(in_oklab,var(--surface-raised)_62%,transparent)] backdrop-blur-md p-2.5 rounded-xl text-[var(--foreground)] shadow-md flex flex-col gap-2 border border-[color-mix(in_oklab,var(--border)_72%,transparent)] text-xs transition-all ${isCrossSectionMinimized ? 'w-auto max-w-xs' : 'max-w-sm md:max-w-md w-full'}`}>
              {(() => {
                const isAll = selectedSegmentId === 'ALL' || !selectedSegmentId
                const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0
                const metric = (value: number | string | undefined | null, unit: string) => {
                  return positive(value) ? `${formatQuantity(value)} ${unit}` : 'Chưa có dữ liệu'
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
                          className={`inline-flex items-center h-5 px-2 rounded-md border tabular-nums text-[10px] font-bold uppercase tracking-wide leading-none shrink-0 ${
                            !!branch
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
                              : 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          {!!branch ? 'Tuyến Nhánh' : 'Trục Chính'}
                        </span>
                      </div>
                      <span
                        data-testid="alignment-route-display-title"
                        className="tabular-nums text-xs font-semibold text-[var(--accent-ink)] leading-snug break-words pl-4"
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
                      <div className="bg-[color-mix(in_oklab,var(--surface-subtle)_72%,transparent)] backdrop-blur-sm p-2 rounded-lg border border-[color-mix(in_oklab,var(--border)_70%,transparent)] flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[var(--text-muted)] font-medium">
                            {isAll ? 'Bề rộng mặt đường TB (W):' : 'Bề rộng mặt đường (W):'}
                          </span>
                          <span className="tabular-nums font-bold text-[var(--accent-ink)] text-xs">{metric(currW, 'm')}</span>
                        </div>

                        {/* Sơ đồ mặt cắt đồ họa trực quan (high-contrast schematic canvas) */}
                        <div className="relative mt-1 pt-4 pb-2 px-2 bg-[#161315] text-white rounded border border-[var(--border)] flex flex-col items-center">
                          <div className="absolute top-1 inset-x-2 flex items-center justify-between text-[9px] tabular-nums text-emerald-400">
                            <span>|←</span>
                            <span className="font-bold">W = {metric(currW, 'm')}</span>
                            <span>→|</span>
                          </div>

                          <div className="w-full h-5 rounded flex items-center overflow-hidden border border-slate-600 bg-slate-800 text-[10px] tabular-nums font-bold">
                            <div className="flex-1 h-full bg-cyan-950/80 border-r border-dashed border-white flex items-center justify-center text-cyan-300">
                              Nửa Trái ({metric(halfWidth, 'm')})
                            </div>
                            <div className="flex-1 h-full bg-rose-950/80 flex items-center justify-center text-rose-300">
                              Nửa Phải ({metric(halfWidth, 'm')})
                            </div>
                          </div>

                          <div className="w-full flex items-center justify-between text-[10px] tabular-nums font-bold mt-1.5 pt-1 border-t border-slate-800/80">
                            <span className="text-cyan-400 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 inline-block" />
                              Mép Trái: {metric(halfWidth, 'm')}
                            </span>
                            <span className="text-slate-400 text-[9px]">{positive(currW) ? 'CL (0.0m)' : 'CL'}</span>
                            <span className="text-rose-400 flex items-center gap-1">
                              Mép Phải: {metric(halfWidth, 'm')}
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-400 inline-block" />
                            </span>
                          </div>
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
  </div>
  )
}
