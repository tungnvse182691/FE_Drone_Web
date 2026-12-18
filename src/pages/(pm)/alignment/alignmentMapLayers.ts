import * as maplibregl from 'maplibre-gl'
import type { LineLayerSpecification } from 'maplibre-gl'
import { hasMapBaseStyle } from '../../../utils/maplibre'
import { SegmentItem } from './types'
import {
  buildCenterlineGeoJSON,
  buildSegmentsSurfaceGeoJSON,
  buildSegmentsGeoJSON,
  buildPlanningCorridorGeoJSON,
  buildSlabsAndJointsGeoJSON,
  buildBranchesSurfaceGeoJSON,
  buildBranchesGeoJSON,
  SlabsCustomConfig
} from './data'
import { setupSlabsAndJointsLayers } from './alignmentSlabLayers'
import type { PavementPreview } from './alignmentPavementDisplay'

const roadEdgePaint: LineLayerSpecification['paint'] = {
  'line-color': ['case', ['boolean', ['get', 'isSelected'], false], '#c2410c', '#172033'],
  'line-width': ['interpolate', ['linear'], ['zoom'], 16, 1.15, 19, 2],
  'line-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0.8, 16, 0.9, 18, 1],
}

export function setupAlignmentSourcesAndLayers(
  map: maplibregl.Map,
  segments: SegmentItem[],
  currentCoords: [number, number][],
  currentKmPoints: number[],
  selectedSegmentId: string | null,
  branches: any[] = [],
  customCfg?: SlabsCustomConfig,
  pavementPreview?: PavementPreview
) {
  if (!hasMapBaseStyle(map)) return

  if (!map.getSource('alignment-centerline-source')) {
    map.addSource('alignment-centerline-source', {
      type: 'geojson',
      data: buildCenterlineGeoJSON(segments, currentCoords, currentKmPoints)
    })
  }

  // 0. Thêm GeoJSON Source cho bề mặt dải mặt đường (Polygon)
  if (!map.getSource('segments-surface-source')) {
    map.addSource('segments-surface-source', {
      type: 'geojson',
      maxzoom: 24,
      tolerance: 0,
      buffer: 128,
      data: buildSegmentsSurfaceGeoJSON(segments, currentCoords, currentKmPoints, selectedSegmentId)
    })
  }

  // 1. Thêm GeoJSON Source cho tim tuyến các phân đoạn (LineString)
  if (!map.getSource('segments-source')) {
    map.addSource('segments-source', {
      type: 'geojson',
      maxzoom: 24,
      tolerance: 0,
      buffer: 128,
      data: buildSegmentsGeoJSON(segments, currentCoords, currentKmPoints, selectedSegmentId)
    })
  }

  // 2. Thêm GeoJSON Source cho hành lang quy hoạch 30m
  if (!map.getSource('planning-corridor-source')) {
    map.addSource('planning-corridor-source', {
      type: 'geojson',
      maxzoom: 24,
      tolerance: 0,
      buffer: 128,
      data: buildPlanningCorridorGeoJSON(currentCoords)
    })
  }

  // 2b. Thêm GeoJSON Sources cho Lưới tấm bê tông (Slabs), Khe co giãn, Khe giãn nở & Nhãn 2 mép đường (Cả chính lẫn nhánh)
  const { slabsGeoJSON, slabLabelsGeoJSON, jointsGeoJSON, jointLabelsGeoJSON, edgesGeoJSON } = pavementPreview || buildSlabsAndJointsGeoJSON(
    segments,
    currentCoords,
    currentKmPoints,
    customCfg,
    branches
  )

  if (!map.getSource('slabs-source')) {
    map.addSource('slabs-source', {
      type: 'geojson',
      maxzoom: 24,
      tolerance: 0,
      buffer: 128,
      data: slabsGeoJSON
    })
  }

  if (!map.getSource('joints-source')) {
    map.addSource('joints-source', {
      type: 'geojson',
      maxzoom: 24,
      tolerance: 0,
      buffer: 128,
      data: jointsGeoJSON
    })
  }

  if (!map.getSource('slabs-labels-source')) map.addSource('slabs-labels-source', { type: 'geojson', data: slabLabelsGeoJSON, maxzoom: 24, tolerance: 0 })
  if (!map.getSource('joints-labels-source')) map.addSource('joints-labels-source', { type: 'geojson', data: jointLabelsGeoJSON, maxzoom: 24, tolerance: 0 })

  if (!map.getSource('edges-source')) {
    map.addSource('edges-source', {
      type: 'geojson',
      maxzoom: 24,
      tolerance: 0,
      buffer: 128,
      data: edgesGeoJSON
    })
  }

  // 3. Layers: Hành lang quy hoạch
  if (!map.getLayer('planning-corridor-layer')) {
    map.addLayer({
      id: 'planning-corridor-layer',
      type: 'fill',
      source: 'planning-corridor-source',
      layout: { visibility: 'none' },
      paint: {
        'fill-color': '#F59E0B',
        'fill-opacity': 0,
        'fill-outline-color': '#D97706'
      }
    })
  }

  // 4a. Bề mặt mặt đường bê tông nhựa
  if (!map.getLayer('segments-surface-layer')) {
    map.addLayer({
      id: 'segments-surface-layer',
      type: 'fill',
      source: 'segments-surface-source',
      paint: { 'fill-opacity': 0 }
    })
  }

  if (!map.getLayer('segments-road-edges')) {
    map.addLayer({
      id: 'segments-road-edges',
      type: 'line',
      source: 'segments-surface-source',
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: roadEdgePaint
    })
  }

  // 4b. Viền 2 mép dải mặt đường
  if (!map.getLayer('segments-surface-outline')) {
    map.addLayer({
      id: 'segments-surface-outline',
      type: 'line',
      source: 'edges-source',
      filter: ['==', ['get', 'isDimensionLine'], true],
      minzoom: 13,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#0F172A',
        'line-width': ['interpolate', ['linear'], ['zoom'], 13, 3, 16, 4.5, 20, 6],
        'line-opacity': 0.95
      }
    })
  }

  // 5. Tim tuyến trung tâm LineString
  if (!map.getLayer('alignment-centerline-layer')) {
    map.addLayer({
      id: 'alignment-centerline-layer',
      type: 'line',
      source: 'alignment-centerline-source',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#d8520e', 'line-width': 1.35, 'line-dasharray': [4, 3] }
    })
  }
  if (!map.getLayer('segments-glow-layer')) {
    map.addLayer({
      id: 'segments-glow-layer',
      type: 'line',
      source: 'segments-source',
      filter: ['==', ['get', 'isLine'], true],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#0F172A',
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2, 16, 2.8, 20, 3],
        'line-dasharray': [4, 3],
        'line-opacity': 0.35
      }
    })
  }

  if (!map.getLayer('segments-dash-layer')) {
    map.addLayer({
      id: 'segments-dash-layer',
      type: 'line',
      source: 'segments-source',
      filter: ['==', ['get', 'isLine'], true],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['case', ['boolean', ['get', 'isSelected'], false], '#9a3412', '#d8520e'],
        'line-width': 1.35,
        'line-dasharray': [4, 3]
      }
    })
  }

  // 6. Nhãn phân đoạn: Đặt ở mép ngoài lề đường (không bị che khuất bởi tấm BTXM)
  if (!map.getLayer('segments-label-layer')) {
    map.addLayer({
      id: 'segments-label-layer',
      minzoom: 16,
      type: 'symbol',
      source: 'segments-source',
      filter: ['==', ['get', 'isLabelPoint'], true],
      layout: {
        'text-field': ['get', 'code'],
        'text-size': 11.5,
        'text-anchor': 'bottom',
        'text-allow-overlap': false,
        'text-ignore-placement': false
      },
      paint: {
        'text-color': '#171310',
        'text-halo-color': '#ffffff',
        'text-halo-width': 3.0
      }
    })
  }

  // 7. Lớp tấm bê tông, khe co, khe giãn, mép đường
  setupSlabsAndJointsLayers(map)

  // 8a. Bề mặt dải mặt đường Polygon của Tuyến nhánh (Đồng nhất kích cỡ với tuyến chính)
  if (!map.getSource('branches-surface-source')) {
    map.addSource('branches-surface-source', {
      type: 'geojson',
      maxzoom: 24,
      tolerance: 0,
      buffer: 128,
      data: buildBranchesSurfaceGeoJSON(branches, currentCoords, currentKmPoints, selectedSegmentId)
    })
  }

  if (!map.getLayer('branches-surface-layer')) {
    map.addLayer({
      id: 'branches-surface-layer',
      type: 'fill',
      source: 'branches-surface-source',
      paint: { 'fill-opacity': 0 }
    })
  }

  if (!map.getLayer('branches-surface-outline')) {
    map.addLayer({
      id: 'branches-surface-outline',
      type: 'line',
      source: 'branches-surface-source',
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: roadEdgePaint
    })
  }

  // 8b. Tim tuyến nhánh (LineString & Glow)
  if (!map.getSource('branches-source')) {
    map.addSource('branches-source', {
      type: 'geojson',
      maxzoom: 24,
      tolerance: 0,
      buffer: 128,
      data: buildBranchesGeoJSON(branches, currentCoords, currentKmPoints)
    })
  }

  if (!map.getLayer('branches-glow-layer')) {
    map.addLayer({
      id: 'branches-glow-layer',
      type: 'line',
      source: 'branches-source',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#451A03',
        'line-width': 2.2,
        'line-dasharray': [4, 3],
        'line-opacity': 0.35
      }
    })
  }

  if (!map.getLayer('branches-line-layer')) {
    map.addLayer({
      id: 'branches-line-layer',
      type: 'line',
      source: 'branches-source',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#d8520e',
        'line-width': 1.35,
        'line-dasharray': [4, 3]
      }
    })
  }

  if (!map.getLayer('branches-label-layer')) {
    map.addLayer({
      id: 'branches-label-layer',
      type: 'symbol',
      source: 'branches-source',
      layout: {
        'symbol-placement': 'line-center',
        'text-field': ['concat', ['get', 'code'], ' - ', ['get', 'name']],
        'text-size': 11,
        'text-offset': [0, -1.2],
        'text-allow-overlap': false,
        'text-ignore-placement': false
      },
      paint: {
        'text-color': '#FDE68A',
        'text-halo-color': '#78350F',
        'text-halo-width': 2.0
      }
    })
  }

  // 9. Lớp hiển thị chế độ Chấm điểm trên bản đồ (Map Coordinate Picker)
  if (!map.getSource('pick-coords-source')) {
    map.addSource('pick-coords-source', {
      type: 'geojson',
      maxzoom: 24,
      tolerance: 0,
      buffer: 128,
      data: { type: 'FeatureCollection', features: [] }
    })
  }

  if (!map.getLayer('pick-coords-line')) {
    map.addLayer({
      id: 'pick-coords-line',
      type: 'line',
      source: 'pick-coords-source',
      filter: ['==', ['get', 'kind'], 'line'],
      paint: {
        'line-color': '#EF4444',
        'line-width': 3.5,
        'line-dasharray': [2, 1]
      }
    })
  }

  if (!map.getLayer('pick-coords-points')) {
    map.addLayer({
      id: 'pick-coords-points',
      type: 'circle',
      source: 'pick-coords-source',
      filter: ['==', ['get', 'kind'], 'point'],
      paint: {
        'circle-radius': 6,
        'circle-color': '#EF4444',
        'circle-stroke-width': 2,
        'circle-stroke-color': '#FFFFFF'
      }
    })
  }

  if (!map.getLayer('pick-coords-labels')) {
    map.addLayer({
      id: 'pick-coords-labels',
      type: 'symbol',
      source: 'pick-coords-source',
      filter: ['==', ['get', 'kind'], 'point'],
      layout: {
        'text-field': ['to-string', ['get', 'order']],
        'text-size': 10,
        'text-offset': [0, -1.2],
        'text-allow-overlap': false
      },
      paint: {
        'text-color': '#FFFFFF',
        'text-halo-color': '#991B1B',
        'text-halo-width': 2
      }
    })
  }
}

