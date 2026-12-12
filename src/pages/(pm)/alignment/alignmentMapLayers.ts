import * as maplibregl from 'maplibre-gl'
import { hasMapBaseStyle } from '../../../utils/maplibre'
import { SegmentItem } from './types'
import {
  buildCenterlineGeoJSON,
  buildSegmentsSurfaceGeoJSON,
  buildSegmentsGeoJSON,
  buildPlanningCorridorGeoJSON,
  buildBranchesSurfaceGeoJSON,
  buildBranchesGeoJSON,
} from './data'

export type RoadSurfaceInput = readonly [SegmentItem[], [number, number][], number[]]
const renderedRoadSurfaces = new WeakMap<maplibregl.GeoJSONSource, RoadSurfaceInput>()
const renderedBranchSurfaces = new WeakMap<maplibregl.GeoJSONSource, unknown[]>()

export function syncRoadSurface(map: maplibregl.Map, input: RoadSurfaceInput) {
  const source = map.getSource<maplibregl.GeoJSONSource>('segments-surface-source')
  if (!source || renderedRoadSurfaces.get(source)?.every((value, index) => value === input[index])) return
  source.setData(buildSegmentsSurfaceGeoJSON(...input, 'ALL'))
  renderedRoadSurfaces.set(source, input)
}

export function syncBranchSurface(map: maplibregl.Map, branches: unknown[]) {
  const source = map.getSource<maplibregl.GeoJSONSource>('branches-surface-source')
  if (!source || renderedBranchSurfaces.get(source) === branches) return
  source.setData(buildBranchesSurfaceGeoJSON(branches, [], []))
  renderedBranchSurfaces.set(source, branches)
}

export function setupAlignmentSourcesAndLayers(
  map: maplibregl.Map,
  segments: SegmentItem[],
  currentCoords: [number, number][],
  currentKmPoints: number[],
  selectedSegmentId: string | null,
  branches: any[] = [],
  roadSurface: RoadSurfaceInput = [segments, currentCoords, currentKmPoints]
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
      data: { type: 'FeatureCollection', features: [] }
    })
  }
  syncRoadSurface(map, roadSurface)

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

  // 3. Layers: Hành lang quy hoạch
  if (!map.getLayer('planning-corridor-layer')) {
    map.addLayer({
      id: 'planning-corridor-layer',
      type: 'fill',
      source: 'planning-corridor-source',
      layout: { visibility: 'none' },
      paint: {
        'fill-color': '#F59E0B',
        'fill-opacity': 0.18,
        'fill-outline-color': '#D97706'
      }
    })
  }

  // 4a. Bề mặt mặt đường thống nhất toàn tuyến (xám xanh bán trong suốt)
  if (!map.getLayer('segments-surface-layer')) {
    map.addLayer({
      id: 'segments-surface-layer',
      type: 'fill',
      source: 'segments-surface-source',
      filter: ['==', ['get', 'role'], 'surface'],
      paint: {
        'fill-color': '#64748B',
        'fill-opacity': [
          'case',
          ['boolean', ['get', 'isSelected'], false],
          0.48,
          0.36
        ]
      }
    })
  }

  // 4a1. Viền nền tối mảnh dưới 2 mép đường giúp nét xanh ngọc nổi rõ trên ảnh vệ tinh
  if (!map.getLayer('segments-surface-edge-halo')) {
    map.addLayer({
      id: 'segments-surface-edge-halo',
      type: 'line',
      source: 'segments-surface-source',
      filter: ['==', ['get', 'role'], 'outer-edge'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#0F172A',
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 2.5, 16, 3.6, 20, 4.6],
        'line-opacity': 0.45
      }
    })
  }

  // 4a2. Hai mép đường liền mạch toàn tuyến cùng màu xanh ngọc sáng (#5EEAD4), đồng nguồn hình học với vùng tô
  if (!map.getLayer('segments-surface-polygon-outline')) {
    map.addLayer({
      id: 'segments-surface-polygon-outline',
      type: 'line',
      source: 'segments-surface-source',
      filter: ['==', ['get', 'role'], 'outer-edge'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#5EEAD4',
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.4, 16, 2.1, 20, 2.8],
        'line-opacity': 0.96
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
      paint: { 'line-color': '#F97316', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2, 16, 3, 20, 4] }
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
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 3.5, 16, 5, 20, 6.5],
        'line-opacity': 0.95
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
        'line-color': '#F97316',
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.5, 16, 2.2, 20, 3],
        'line-dasharray': [3, 2]
      }
    })
  }

  // 6. Nhãn bề rộng/phân đoạn: ngắn gọn ("4 m", "6 m", "8 m"), kiểm soát mật độ theo zoom tránh chồng chữ
  if (!map.getLayer('segments-label-layer')) {
    map.addLayer({
      id: 'segments-label-layer',
      type: 'symbol',
      source: 'segments-source',
      filter: ['==', ['get', 'isLabelPoint'], true],
      minzoom: 11,
      layout: {
        'text-field': ['coalesce', ['get', 'labelText'], ['get', 'code']],
        'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10.5, 18, 12],
        'text-anchor': 'bottom',
        'text-padding': 6,
        'symbol-sort-key': ['case', ['boolean', ['get', 'focused'], false], 0, 1],
        'text-optional': true,
        'text-allow-overlap': false,
        'text-ignore-placement': false
      },
      paint: {
        'text-color': '#F8FAFC',
        'text-halo-color': '#0F172A',
        'text-halo-width': 2.0
      }
    })
  }

  // 8a. Bề mặt dải mặt đường Polygon của Tuyến nhánh (Đồng nhất kích cỡ với tuyến chính)
  if (!map.getSource('branches-surface-source')) {
    map.addSource('branches-surface-source', {
      type: 'geojson',
      maxzoom: 24,
      tolerance: 0,
      buffer: 128,
      data: { type: 'FeatureCollection', features: [] }
    })
  }
  syncBranchSurface(map, branches)

  if (!map.getLayer('branches-surface-layer')) {
    map.addLayer({
      id: 'branches-surface-layer',
      type: 'fill',
      source: 'branches-surface-source',
      paint: {
        'fill-color': ['get', 'color'],
        'fill-opacity': 0.65
      }
    })
  }

  if (!map.getLayer('branches-surface-outline')) {
    map.addLayer({
      id: 'branches-surface-outline',
      type: 'line',
      source: 'branches-surface-source',
      paint: {
        'line-color': '#FFFFFF',
        'line-width': 1.8,
        'line-opacity': 0.9
      }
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
        'line-width': 4.5,
        'line-opacity': 0.8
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
        'line-color': '#FFFFFF',
        'line-width': 2.0,
        'line-dasharray': [3, 2]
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
        'text-allow-overlap': true,
        'text-ignore-placement': true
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
        'text-allow-overlap': true
      },
      paint: {
        'text-color': '#FFFFFF',
        'text-halo-color': '#991B1B',
        'text-halo-width': 2
      }
    })
  }
}

export function enforceUnifiedRoadStyles(map: maplibregl.Map) {
  if (!hasMapBaseStyle(map)) return
  // Loại bỏ hoàn toàn các lớp viền xanh/hồng cũ và nhãn Mép trái/Mép phải nếu còn tồn tại (kể cả sau HMR hoặc chuyển trạng thái)
  for (const legacyId of ['segments-surface-outline', 'edges-dimension-line-layer', 'edges-label-layer']) {
    if (map.getLayer(legacyId)) {
      try { map.removeLayer(legacyId) } catch { /* ignore */ }
    }
  }
  if (map.getLayer('segments-surface-layer')) {
    map.setFilter('segments-surface-layer', ['==', ['get', 'role'], 'surface'])
    map.setPaintProperty('segments-surface-layer', 'fill-color', '#64748B')
    map.setPaintProperty('segments-surface-layer', 'fill-opacity', [
      'case',
      ['boolean', ['get', 'isSelected'], false],
      0.48,
      0.36
    ])
  }
  if (map.getSource('segments-surface-source')) {
    if (!map.getLayer('segments-surface-edge-halo')) {
      map.addLayer({
        id: 'segments-surface-edge-halo',
        type: 'line',
        source: 'segments-surface-source',
        filter: ['==', ['get', 'role'], 'outer-edge'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#0F172A',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 2.5, 16, 3.6, 20, 4.6],
          'line-opacity': 0.45
        }
      })
    }
    if (!map.getLayer('segments-surface-polygon-outline')) {
      map.addLayer({
        id: 'segments-surface-polygon-outline',
        type: 'line',
        source: 'segments-surface-source',
        filter: ['==', ['get', 'role'], 'outer-edge'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#5EEAD4',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.4, 16, 2.1, 20, 2.8],
          'line-opacity': 0.96
        }
      })
    } else {
      map.setFilter('segments-surface-polygon-outline', ['==', ['get', 'role'], 'outer-edge'])
      map.setPaintProperty('segments-surface-polygon-outline', 'line-color', '#5EEAD4')
      map.setPaintProperty('segments-surface-polygon-outline', 'line-opacity', 0.96)
    }
  }
  if (map.getLayer('segments-label-layer')) {
    map.setLayoutProperty('segments-label-layer', 'text-field', ['coalesce', ['get', 'labelText'], ['get', 'code']])
    map.setLayoutProperty('segments-label-layer', 'text-allow-overlap', false)
    map.setLayoutProperty('segments-label-layer', 'text-ignore-placement', false)
  }
}

