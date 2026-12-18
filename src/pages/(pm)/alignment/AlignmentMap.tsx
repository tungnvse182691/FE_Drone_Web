import { RoadMapSurface } from '../../../components/v2/RoadMap'
import { formatQuantity } from '../../../utils/formatQuantity'
import React, { useEffect } from 'react'
import { Layers, Plus, Minus, Scan } from 'lucide-react'
import type { SegmentItem, BranchItem } from './types'
import { calculateCoordsLengthKm } from './alignmentGeometryHelpers'
import { summarizePavementPreview, type PavementPreview } from './alignmentPavementDisplay'

export interface AlignmentMapProps {
  routeAction?: React.ReactNode
  expanded: boolean
  onToggleExpanded: () => void
  onFitRoute: () => void
  widthSegments: SegmentItem[]
  selectedWidthId?: string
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
  pavementStatus?: string
  pavementPreview?: PavementPreview
  // Props cho tuyến nhánh và phân đoạn kích hoạt
  currentBranch?: BranchItem | null
  // Props cho chế độ chấm điểm tim tuyến trên bản đồ
  isPickingOnMap?: boolean
  pickedCoords?: [number, number][]
  detectedDivergeStation?: { km: number; stationText: string; distanceMeters: number } | null
  onRemoveLastPickedCoord?: () => void
  onClearAllPickedCoords?: () => void
  onFinishPickingCoords?: () => void
  onCancelPickingCoords?: () => void
}

export const AlignmentMap: React.FC<AlignmentMapProps> = ({
  routeAction,
  expanded,
  onToggleExpanded,
  onFitRoute,
  widthSegments,
  selectedWidthId,
  segments,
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
  importedLengthKm,
  pavementPreview,
  pavementStatus,
  currentBranch = null,
  isPickingOnMap = false,
  pickedCoords = [],
  detectedDivergeStation = null,
  onRemoveLastPickedCoord,
  onClearAllPickedCoords,
  onFinishPickingCoords,
  onCancelPickingCoords,
}) => {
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

  const selected = (currentBranch?.segments || segments).find(row => row.id === selectedSegmentId)
  const pickedWidth = widthRows.find(row => row.id === selectedWidthId)
  const summary = summarizePavementPreview(pavementPreview, selectedSegmentId === 'ALL' ? undefined : selected?.id, !!currentBranch)
  return (
    <section className="panel rg-geo-panel rg-geo-map-panel" data-map-expanded={expanded || undefined}>
      <div className="rg-geo-panel-head"><h2>Hình học tuyến</h2>{routeAction}</div>
      <RoadMapSurface label="Hình học tuyến" className="rg-road-specialized map-shell" expanded={expanded} onCollapse={onToggleExpanded}>
        <div className={expanded ? 'rg-geo-expanded-map' : 'rg-geo-alignment-map'}>
          <div ref={mapContainerRef} className="h-full w-full" />
          <div className="rg-geo-map-tools">
            <button className="btn" data-map-expand aria-pressed={expanded} onClick={onToggleExpanded}>{expanded ? 'Thu gọn (Esc)' : 'Mở rộng bản đồ'}</button>
            <button className="btn" aria-label="Xem toàn tuyến" title="Xem toàn tuyến" onClick={onFitRoute}><Scan size={16}/></button>
            <button className="btn" aria-pressed={mapLayer === 'SATELLITE'} onClick={() => onSetMapLayer(mapLayer === 'VECTOR' ? 'SATELLITE' : 'VECTOR')}><Layers size={16}/> Vệ tinh</button>
          </div>
          <div className="rg-road-map__controls">
            <button aria-label="Phóng to" onClick={() => mapRef.current?.zoomIn()}><Plus size={17}/></button>
            <button aria-label="Thu nhỏ" onClick={() => mapRef.current?.zoomOut()}><Minus size={17}/></button>
          </div>
          {!isPickingOnMap && pickedWidth && <output className="alignment-range" title={`${formatQuantity(pickedWidth.startKm * 1000)} – ${formatQuantity(pickedWidth.endKm * 1000)} m`}>Đoạn {widthRows.indexOf(pickedWidth) + 1} · {formatQuantity(pickedWidth.roadWidthM)} m</output>}
          {isPickingOnMap && <div className="alignment-picking">
            <span>{pickedCoords.length} điểm · {formatQuantity(pickedLenKm * 1000)} m {detectedDivergeStation?.stationText}</span>
            <button className="btn" disabled={!pickedCoords.length} onClick={onRemoveLastPickedCoord}>Bỏ điểm cuối</button>
            <button className="btn" onClick={onClearAllPickedCoords}>Xóa điểm</button>
            <button className="btn" disabled={pickedCoords.length < 2} onClick={onFinishPickingCoords}>Hoàn tất</button>
            <button className="btn" onClick={onCancelPickingCoords}>Hủy</button>
          </div>}
        </div>
      </RoadMapSurface>
      <section className="road-widths" aria-label="Bề rộng mặt đường">
        <div className="rg-geo-panel-head"><h3>Bề rộng mặt đường</h3><span>{widthRows.length} đoạn bề rộng hình học</span></div>
        {widthRows.length ? <div className="road-parts">
          {widthRows.map((row, index) => <button type="button" key={row.id} aria-pressed={(selectedWidthId ?? selectedSegmentId) === row.id}
            onClick={() => onSelectWidth(row)}>
            <span>{row.id.startsWith('confirmed-width-') ? 'Đoạn ' + (index + 1) : row.code}</span><strong>{formatQuantity(row.roadWidthM)} m</strong>
            <span className="alignment-scale" aria-hidden="true"><i style={{ width: `${row.roadWidthM / maxWidth * 100}%` }} /></span>
            {Number.isFinite(row.startKm) && Number.isFinite(row.endKm) && <small>
              {formatQuantity(row.startKm * 1000)} – {formatQuantity(row.endKm * 1000)} m
            </small>}
          </button>)}
        </div> : <small>Chưa có dữ liệu bề rộng.</small>}
        <div className="alignment-legend"><i/>Tim tuyến <i/>Mép đường</div>
      </section>
      <details>
        <summary>Đo đạc và thông số mặt cắt</summary>
        <div className="alignment-actions">
          <button className="btn" aria-pressed={rulerActive} onClick={onToggleRuler}>Thước đo</button>
          <button className="btn" aria-pressed={showSlabsAndJoints} onClick={onToggleSlabsAndJoints}>Tấm và khe bê tông</button>
          <button className="btn" onClick={onSelectAllRoute}>Chọn toàn tuyến</button>
        </div>
        <p>{cursorPos.lng}°, {cursorPos.lat}° · {cursorPos.elevation} · {cursorPos.station}</p>
        <span className="alignment-status" data-testid="alignment-route-type-badge">{currentBranch ? 'Tuyến nhánh' : 'Trục chính'}</span>
        <p>{selected?.code || currentBranch?.name || 'Toàn tuyến'} · {formatQuantity((selected?.lengthKm ?? currentBranch?.lengthKm ?? importedLengthKm) * 1000)} m</p>
        {selected && Number.isFinite(selected.roadWidthM) && <p>Mỗi mép cách tim {formatQuantity(selected.roadWidthM / 2)} m</p>}
        <p>{pavementStatus}</p>
        <p>Tấm: {summary.slabCount ?? summary.slabMissing.join(', ')} · {summary.dimensions}</p>
        <p>Khe co: {summary.contractionCount ?? summary.contractionMissing.join(', ')} · Khe giãn: {summary.expansionCount ?? summary.expansionMissing.join(', ')}</p>
      </details>
    </section>
  )
}
