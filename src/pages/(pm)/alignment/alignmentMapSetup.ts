import * as maplibregl from 'maplibre-gl'
import { hasMapBaseStyle } from '../../../utils/maplibre'
import { SegmentItem } from './types'
import {
  buildCenterlineGeoJSON,
  buildSegmentsGeoJSON,
  buildPlanningCorridorGeoJSON,
  buildBranchesGeoJSON,
} from './data'
import { setupAlignmentSourcesAndLayers, enforceUnifiedRoadStyles, syncRoadSurface, syncBranchSurface, type RoadSurfaceInput } from './alignmentMapLayers'
import { setupAlignmentMapInteractions } from './alignmentMapInteractions'
import { renderAlignmentMarkers, type SegmentMarkerOptions } from './alignmentMapMarkers'

export { renderAlignmentMarkers }

interface AlignmentOverlayOptions extends SegmentMarkerOptions {
  widthLabels?: SegmentItem[]
}

function syncSegmentLabels(map: maplibregl.Map, segments: SegmentItem[], coords: [number, number][], kmPts: number[],
  selectedId: string | null, surface: RoadSurfaceInput, options?: AlignmentOverlayOptions) {
  const source = map.getSource<maplibregl.GeoJSONSource>('segments-source')
  if (!source) return
  const data = buildSegmentsGeoJSON(segments, coords, kmPts, selectedId)
  if (options?.widthLabels) {
    data.features = data.features.filter(feature => !feature.properties?.isLabelPoint)
    data.features.push(...buildSegmentsGeoJSON(options.widthLabels, surface[1], surface[2], selectedId, true)
      .features.filter(feature => feature.properties?.isLabelPoint))
  }
  source.setData(data)
  if (!map.getLayer('segments-label-layer')) return
  map.setFilter('segments-label-layer', [
    'all', ['==', ['get', 'isLabelPoint'], true],
    ['any', ['>=', ['zoom'], options?.widthLabels ? 17 : 14], ['boolean', ['get', 'focused'], false]]
  ])
}

function syncSegmentSelection(map: maplibregl.Map, options: SegmentMarkerOptions) {
  map.getContainer().dataset.segmentBoundaries = options.showSegmentBoundaries ? '1' : '0'
  const selectedId = options.showSegmentBoundaries ? options.selectedSegmentId : null
  for (const source of ['segments-source', 'branches-source']) {
    if (!map.getSource(source)) continue
    const id = `${source}-selected-range`
    const filter: maplibregl.FilterSpecification = [
      'all', ['==', ['get', 'isLine'], true], ['==', ['get', 'id'], selectedId === 'ALL' ? null : selectedId]
    ]
    if (map.getLayer(id)) {
      map.setFilter(id, filter)
    } else if (options.showSegmentBoundaries) {
      map.addLayer({
        id, source, type: 'line', filter,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#FCD34D', 'line-width': 4 }
      })
    }
  }
}

export interface InitMapLayersOptions {
  map: maplibregl.Map
  segments: SegmentItem[]
  roadSurface?: RoadSurfaceInput
  widthLabels?: SegmentItem[]
  currentCoords: [number, number][]
  currentKmPoints: number[]
  selectedSegmentId: string | null
  showSegmentBoundaries: boolean
  popupRef: React.RefObject<maplibregl.Popup | null>
  markersRef: React.RefObject<maplibregl.Marker[]>
  onSelectSegmentId: (id: string, branchId?: string) => void
  showToast: (msg: string) => void
  branches?: any[]
  isPickingRef?: React.RefObject<boolean>
  onSelectSegmentRef?: React.RefObject<((id: string, branchId?: string, feature?: any) => void) | null>
}

export function initAlignmentMapLayers({
  map,
  segments,
  currentCoords,
  currentKmPoints,
  roadSurface = [segments, currentCoords, currentKmPoints],
  widthLabels,
  selectedSegmentId,
  showSegmentBoundaries,
  popupRef,
  markersRef,
  onSelectSegmentId,
  showToast,
  branches = [],
  isPickingRef,
  onSelectSegmentRef,
}: InitMapLayersOptions) {
  // 1. Setup GeoJSON sources & visualization layers
  setupAlignmentSourcesAndLayers(map, segments, currentCoords, currentKmPoints, selectedSegmentId, branches, roadSurface)

  // 2. Setup map interaction handlers (clicks, hovers, popups)
  setupAlignmentMapInteractions(map, popupRef, onSelectSegmentId, isPickingRef, onSelectSegmentRef)

  // 3. Render initial markers (Cả trục chính lẫn các tuyến nhánh)
  const markerOptions = { selectedSegmentId, showSegmentBoundaries, isPickingRef, widthLabels }
  syncSegmentLabels(map, segments, currentCoords, currentKmPoints, selectedSegmentId, roadSurface, markerOptions)
  syncSegmentSelection(map, markerOptions)
  renderAlignmentMarkers(map, segments, currentCoords, currentKmPoints, markersRef,
    (id, branchId) => onSelectSegmentRef?.current ? onSelectSegmentRef.current(id, branchId) : onSelectSegmentId(id, branchId),
    showToast, branches, markerOptions)

  // 4. Đồng bộ tim tuyến nhánh ban đầu
  const branchSrc = map.getSource('branches-source') as maplibregl.GeoJSONSource
  if (branchSrc && branches.length > 0) {
    branchSrc.setData(buildBranchesGeoJSON(branches, currentCoords, currentKmPoints))
  }
}

// Cập nhật đồng bộ tức thời (0 delay) lên tất cả các lớp MapLibre
export function syncMapDataDirect(
  map: maplibregl.Map | null,
  updatedSegs: SegmentItem[],
  selId: string | null,
  coords: [number, number][],
  kmPts: number[],
  markersRef: React.RefObject<maplibregl.Marker[]>,
  onSelectSegmentId: (id: string, branchId?: string) => void,
  showToast: (msg: string) => void,
  branches: any[] = [],
  roadSurface: RoadSurfaceInput = [updatedSegs, coords, kmPts],
  markerOptions?: AlignmentOverlayOptions
) {
  if (!hasMapBaseStyle(map)) return

  // Đảm bảo các nguồn và lớp luôn tồn tại trước khi cập nhật dữ liệu
  if (!map.getSource('segments-source') || !map.getSource('segments-surface-source') || !map.getSource('alignment-centerline-source')) {
    try {
      setupAlignmentSourcesAndLayers(map, updatedSegs, coords, kmPts, selId, branches, roadSurface)
    } catch (e) {
      console.warn('setupAlignmentSourcesAndLayers warning:', e)
    }
  }
  enforceUnifiedRoadStyles(map)

  try {
    const centerline = map.getSource('alignment-centerline-source') as maplibregl.GeoJSONSource | undefined
    centerline?.setData(buildCenterlineGeoJSON(updatedSegs, coords, kmPts))
    syncSegmentLabels(map, updatedSegs, coords, kmPts, selId, roadSurface, markerOptions)
  } catch (err) {
    console.warn('segments-source setData warning:', err)
  }

  try {
    syncRoadSurface(map, roadSurface)
  } catch (err) {
    console.warn('segments-surface-source setData warning:', err)
  }

  try {
    const planSrc = map.getSource('planning-corridor-source') as maplibregl.GeoJSONSource
    if (planSrc) {
      planSrc.setData(buildPlanningCorridorGeoJSON(coords))
    }
  } catch (err) {
    console.warn('planning-corridor-source setData warning:', err)
  }

  try {
    // Đồng bộ bề mặt dải mặt đường Polygon cho tuyến nhánh (Đồng nhất kích cỡ)
    syncBranchSurface(map, branches)

    // Đồng bộ lớp tim tuyến nhánh (vạch kẻ trung tâm)
    const branchSrc = map.getSource('branches-source') as maplibregl.GeoJSONSource
    if (branchSrc) {
      branchSrc.setData(buildBranchesGeoJSON(branches, coords, kmPts))
    }
  } catch (err) {
    console.warn('branches setData warning:', err)
  }

  try {
    if (markerOptions) syncSegmentSelection(map, markerOptions)
    renderAlignmentMarkers(map, updatedSegs, coords, kmPts, markersRef, onSelectSegmentId, showToast, branches, markerOptions)
    map.triggerRepaint()
  } catch (err) {
    console.warn('renderAlignmentMarkers warning:', err)
  }
}
