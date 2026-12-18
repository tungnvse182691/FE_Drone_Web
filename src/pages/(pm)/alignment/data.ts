import { buildRoadCorridorOutline } from '../../../components/v2/buildRoadCorridorOutline'
import { branchLineRange, validateBranchCoordinates } from './alignmentBranchHelpers'
import { pavementNumber, buildMainlinePavementGeoJSON } from './alignmentPavementHelpers'
import { AssignedProjectOption, SegmentItem } from './types'
import {
  calculateCoordsLengthKm,
  getSubLineCoordinates,
  interpolateCoordAtKm,
  smoothRoadPolyline
} from './alignmentGeometryHelpers'
import { projectService, HubProject } from '../../../api/services/projectService'


export const SEGMENT_COLORS = [
  '#0284C7', // Sky Blue
  '#D97706', // Amber
  '#059669', // Emerald Green
  '#7C3AED', // Violet
  '#DB2777', // Pink
  '#0D9488', // Teal
  '#4F46E5', // Indigo
  '#EA580C', // Orange
  '#2563EB'  // Blue
]

// Không còn tim tuyến/dự án mẫu trong FE: tim tuyến và dự án lấy từ API BE
export const ROUTE_COORDINATES: [number, number][] = []
export const ROUTE_KM_POINTS: number[] = []

function hasVertexStations(coords: [number, number][], kmPts: number[]) {
  return coords.length >= 2 && kmPts.length === coords.length
}

export function segmentLine(seg: SegmentItem, coords: [number, number][], kmPts: number[]) {
  if (seg.serverCoordinates !== undefined) return seg.serverCoordinates
  return hasVertexStations(coords, kmPts) ? getSubLineCoordinates(seg.startKm, seg.endKm, coords, kmPts) : []
}

export function buildCenterlineGeoJSON(
  segments: SegmentItem[], coords: [number, number][], kmPts: number[]
): GeoJSON.FeatureCollection {
  const needsCenterline = !segments.length || segments.some(seg =>
    seg.serverCoordinates !== undefined ? seg.serverCoordinates.length < 2 : !hasVertexStations(coords, kmPts))
  return { type: 'FeatureCollection', features: coords.length >= 2 && needsCenterline ? [{
    type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords }
  }] : [] }
}

export function buildSegmentsGeoJSON(
  segList: SegmentItem[],
  coords: [number, number][],
  kmPts: number[],
  activeSegId: string | null
): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = []

  segList.forEach((seg, idx) => {
    const lineCoords = segmentLine(seg, coords, kmPts)
    if (lineCoords.length < 2) return

    // 1. Tim tuyến phân đoạn
    features.push({
      type: 'Feature',
      properties: {
        id: seg.id,
        code: seg.code,
        startKm: seg.startKm,
        endKm: seg.endKm,
        lengthKm: seg.lengthKm,
        roadWidthM: seg.serverCoordinates ? (Number.isFinite(seg.roadWidthM) ? seg.roadWidthM : null) : seg.roadWidthM || 8.0,
        color: seg.color || SEGMENT_COLORS[idx % SEGMENT_COLORS.length] || '#0284C7',
        isSelected: activeSegId === 'ALL' ? true : seg.id === activeSegId,
        isLine: true,
        isLabelPoint: false
      },
      geometry: {
        type: 'LineString',
        coordinates: lineCoords
      }
    })

    // 2. Điểm nhãn nằm bên ngoài mép đường (tránh bị che bởi tấm BTXM hay tim đường)
    if (hasVertexStations(coords, kmPts)) {
      const midKm = (seg.startKm + seg.endKm) / 2
      const centerPt = interpolateCoordAtKm(midKm, coords, kmPts)
      const pPrev = interpolateCoordAtKm(Math.max(kmPts[0], midKm - 0.02), coords, kmPts)
      const pNext = interpolateCoordAtKm(Math.min(kmPts[kmPts.length - 1], midKm + 0.02), coords, kmPts)

      const latMid = centerPt[1]
      const mPerDegLat = 111320
      const mPerDegLng = Math.max(1000, 111320 * Math.cos((latMid * Math.PI) / 180))
      const dx = (pNext[0] - pPrev[0]) * mPerDegLng
      const dy = (pNext[1] - pPrev[1]) * mPerDegLat
      const len = Math.sqrt(dx * dx + dy * dy) || 0.001

      const normX = -dy / len
      const normY = dx / len
      // Đẩy ra ngoài mép đường: nửa bề rộng + 3.2m ra lề ngoài
      const offsetM = ((seg.roadWidthM || 8.0) / 2.0) + 3.2
      const labelLng = Number((centerPt[0] + (normX * offsetM) / mPerDegLng).toFixed(7))
      const labelLat = Number((centerPt[1] + (normY * offsetM) / mPerDegLat).toFixed(7))

      features.push({
        type: 'Feature',
        properties: {
          id: `label-${seg.id}`,
          segmentId: seg.id,
          code: seg.code,
          isLine: false,
          isLabelPoint: true
        },
        geometry: {
          type: 'Point',
          coordinates: [labelLng, labelLat]
        }
      })
    }
  })

  return {
    type: 'FeatureCollection',
    features
  }
}

type MapSection = {
  line: [number, number][]
  startKm: number
  endKm: number
  widthM: number
  properties: Record<string, unknown>
}

// The transparent hit targets stay per segment. For rendering, join only contiguous
// measured lines and taper across their shared vertices without changing chainage.
function addRoadSections(features: GeoJSON.Feature[], sections: MapSection[]) {
  let group: MapSection[] = []
  function flush() {
    if (!group.length) return
    const line = group.flatMap(row => row.line)
    const radians = Math.PI / 180
    const lat = (line.reduce((min, p) => Math.min(min, p[1]), 90) + line.reduce((max, p) => Math.max(max, p[1]), -90)) * radians / 2
    const factor = 1 - 0.0066943799901413165 * Math.sin(lat) ** 2
    const east = radians * 6378137 * Math.cos(lat) / Math.sqrt(factor)
    const north = radians * 6378137 * (1 - 0.0066943799901413165) / factor ** 1.5
    let length = 0
    const profile = group.map(row => {
      const fromM = length
      for (let i = 1; i < row.line.length; i++) {
        const [x, y] = row.line[i], [a, b] = row.line[i - 1]
        length += Math.hypot((x - a) * east, (y - b) * north)
      }
      const edges = buildRoadCorridorOutline(row.line, [{ fromM: 0, toM: length - fromM, widthM: row.widthM }])
      if (edges.length === 2) features.push({
        type: 'Feature', properties: row.properties,
        geometry: { type: 'Polygon', coordinates: [[...edges[0], ...edges[1].reverse(), edges[0][0]]] }
      })
      return { fromM, toM: length, widthM: row.widthM }
    })
    const properties = group.length === 1 ? group[0].properties : { isSelected: group.every(row => row.properties.isSelected) }
    for (const coordinates of buildRoadCorridorOutline(line, profile)) {
      features.push({type: 'Feature', properties, geometry: {type: 'LineString', coordinates}})
    }
    group = []
  }
  for (const row of sections.sort((a,b) => a.startKm - b.startKm)) {
    if (row.line.length < 2 || !Number.isFinite(row.widthM) || row.widthM <= 0) { flush(); continue }
    const previous = group[group.length - 1]
    if (previous) {
      const end = previous.line[previous.line.length - 1]
      if (previous.endKm !== row.startKm || end[0] !== row.line[0][0] || end[1] !== row.line[0][1]) flush()
    }
    group.push(row)
  }
  flush()
}

export function buildSegmentsSurfaceGeoJSON(
  segList: SegmentItem[],
  coords: [number, number][],
  kmPts: number[],
  activeSegId: string | null
): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = []
  addRoadSections(features, segList.map((seg, index) => ({
    line: segmentLine(seg, coords, kmPts),
    startKm: seg.startKm, endKm: seg.endKm, widthM: seg.roadWidthM,
    properties: {
      id: seg.id, code: seg.code, startKm: seg.startKm, endKm: seg.endKm, lengthKm: seg.lengthKm,
      roadWidthM: seg.roadWidthM, color: seg.color || SEGMENT_COLORS[index % SEGMENT_COLORS.length],
      isSelected: activeSegId === 'ALL' || seg.id === activeSegId
    }
  })))
  const widths = segList[0]?.renderWidths
  if (widths?.length && coords.length >= 2) {
    const edges = buildRoadCorridorOutline(coords, widths)
    if (edges.length === 2) {
      const targets = features.filter(feature => feature.geometry.type === 'Polygon')
      for (const coordinates of edges) targets.push({
        type: 'Feature', properties: { isSelected: activeSegId === 'ALL' },
        geometry: { type: 'LineString', coordinates },
      })
      return { type: 'FeatureCollection', features: targets }
    }
  }
  return { type: 'FeatureCollection', features }
}

export function buildPlanningCorridorGeoJSON(
  coords: [number, number][],
  marginM: number = 2.0
): GeoJSON.FeatureCollection {
  if (!coords || coords.length < 2) {
    return { type: 'FeatureCollection', features: [] }
  }
  const offset = 0.00015 * (marginM / 2.0)
  const topCoords = coords.map((c) => [c[0] + offset, c[1] + offset] as [number, number])
  const bottomCoords = [...coords].reverse().map((c) => [c[0] - offset, c[1] - offset] as [number, number])
  const polygon = [...topCoords, ...bottomCoords, topCoords[0]]

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: `Hành lang an toàn quy hoạch (Margin ±${marginM}m)` },
        geometry: {
          type: 'Polygon',
          coordinates: [polygon]
        }
      }
    ]
  }
}

// ==========================================
// 2. Helpers GeoJSON Slabs & Joints
// ==========================================

export interface SlabsCustomConfig {
  stripWidthMeters?: number | string
  slabLenM?: number | string
  thicknessCm?: number | string
  contractionSpacingM?: number | string
  expansionSpacingM?: number | string
  expansionGapMm?: number | string
}

export function getBranchLineCoords(startKm: number, endKm: number, coords: [number, number][], _totalLenKm: number): [number, number][] {
  return branchLineRange(coords, startKm, endKm)
}

export function buildSlabsAndJointsGeoJSON(
  segList: SegmentItem[],
  coords: [number, number][],
  kmPts: number[],
  inputCfg?: SlabsCustomConfig,
  branchList: any[] = []
): {
  slabsGeoJSON: GeoJSON.FeatureCollection
  slabLabelsGeoJSON: GeoJSON.FeatureCollection
  jointsGeoJSON: GeoJSON.FeatureCollection
  jointLabelsGeoJSON: GeoJSON.FeatureCollection
  edgesGeoJSON: GeoJSON.FeatureCollection
  missing: string[]
  issues: import('./alignmentPavementHelpers').PavementInputIssue[]
} {
  // Mainline shares the engineering plan with the sidebar; legacy branches remain below.
  const customCfg = inputCfg && Object.fromEntries(Object.entries(inputCfg).map(([key, value]) =>
    [key, value === undefined ? undefined : pavementNumber(value)])) as { [K in keyof SlabsCustomConfig]?: number } | undefined
  const mainline = buildMainlinePavementGeoJSON(segList, coords, kmPts, inputCfg)
  const slabFeatures = mainline.slabsGeoJSON.features
  const jointFeatures = mainline.jointsGeoJSON.features
  const edgeFeatures = mainline.edgesGeoJSON.features
  let globalSlabIndex = 1

  // 2. SINH ĐẦY ĐỦ TẤM BÊ TÔNG, KHE CO, KHE GIÃN & THÔNG SỐ 2 MÉP CHO CÁC TUYẾN NHÁNH PHỤ
  branchList.forEach((br) => {
    if (br.previewOnly) return // Branch pavement is outside the local branch editing flow.
    // Legacy branch-only configuration; mainline never uses these defaults.
    const slabLengthM = 5.0
    const slabThicknessCm = 26
    const contractionSpacingM = 5.0
    const expansionSpacingM = 50.0
    const expansionGapMm = 20

    const activeSlabLen = Math.max(1.0, customCfg?.slabLenM ?? slabLengthM)
    const activeThick = Math.max(10, customCfg?.thicknessCm ?? slabThicknessCm)
    const activeContraction = Math.max(1.0, customCfg?.contractionSpacingM ?? contractionSpacingM)
    const activeExpansion = Math.max(5.0, customCfg?.expansionSpacingM ?? expansionSpacingM)
    const activeGap = Math.max(5, customCfg?.expansionGapMm ?? expansionGapMm)


    let branchCoords: [number, number][] = br.coords
    const branchStation = br.branchStationKm || kmPts[0] || 1020

    if (!branchCoords || branchCoords.length < 2) {
      if (coords.length >= 2) {
        const startPt = interpolateCoordAtKm(branchStation, coords, kmPts)
        const stepAheadKm = Math.min(branchStation + 0.1, kmPts[kmPts.length - 1] || branchStation + 0.1)
        const nextPt = interpolateCoordAtKm(stepAheadKm, coords, kmPts)

        const dx = nextPt[0] - startPt[0]
        const dy = nextPt[1] - startPt[1]
        const len = Math.sqrt(dx * dx + dy * dy) || 0.001
        const ux = dx / len
        const uy = dy / len

        const sign = br.direction === 'LEFT' ? -1 : 1
        const perpX = uy * sign
        const perpY = -ux * sign

        const angleUx = ux * 0.707 + perpX * 0.707
        const angleUy = uy * 0.707 + perpY * 0.707

        const targetLenKm = br.lengthKm || 1.85
        const latMid = startPt[1]
        const metersPerDegLat = 111320
        const metersPerDegLng = Math.max(1000, 111320 * Math.cos((latMid * Math.PI) / 180))

        const totalMeters = targetLenKm * 1000
        const deltaX = (angleUx * totalMeters) / metersPerDegLng
        const deltaY = (angleUy * totalMeters) / metersPerDegLat

        const midPt: [number, number] = [
          Number((startPt[0] + deltaX * 0.45).toFixed(7)),
          Number((startPt[1] + deltaY * 0.45).toFixed(7))
        ]
        const endPt: [number, number] = [
          Number((startPt[0] + deltaX).toFixed(7)),
          Number((startPt[1] + deltaY).toFixed(7))
        ]
        branchCoords = [startPt, midPt, endPt]
      }
    }

    if (!branchCoords || branchCoords.length < 2) return
    branchCoords = smoothRoadPolyline(branchCoords)
    const actualBranchKm = calculateCoordsLengthKm(branchCoords) || br.lengthKm || 1.0
    const maxSegKm = Math.max(actualBranchKm, ...(br.segments || []).map((s: any) => s.endKm || 0))
    const totalBranchKm = Math.max(0.01, maxSegKm)

    const brSegments: any[] = (br.segments && br.segments.length > 0)
      ? br.segments
      : [{
          id: `br-seg-${br.id}-01`,
          code: `${br.code} - Toàn tuyến`,
          startKm: 0.0,
          endKm: totalBranchKm,
          lengthKm: totalBranchKm,
          roadWidthM: br.roadWidthM || 8.0
        }]

    brSegments.forEach((seg: any, segIdx: number) => {
      const lineCoords = getBranchLineCoords(seg.startKm, seg.endKm, branchCoords, totalBranchKm)
      if (!lineCoords || lineCoords.length < 2) return

      const latMid = lineCoords[0][1]
      const metersPerDegLat = 111320
      const metersPerDegLng = Math.max(1000, 111320 * Math.cos((latMid * Math.PI) / 180))

      const cumDists: number[] = [0]
      for (let i = 0; i < lineCoords.length - 1; i++) {
        const dx = (lineCoords[i + 1][0] - lineCoords[i][0]) * metersPerDegLng
        const dy = (lineCoords[i + 1][1] - lineCoords[i][1]) * metersPerDegLat
        cumDists.push(cumDists[i] + (Math.sqrt(dx * dx + dy * dy) || 0.001))
      }
      const totalLenM = cumDists[cumDists.length - 1]
      if (totalLenM <= 0.5) return

      const interp = (targetD: number): [number, number] => {
        if (targetD <= 0) return lineCoords[0]
        if (targetD >= totalLenM) return lineCoords[lineCoords.length - 1]
        for (let i = 0; i < cumDists.length - 1; i++) {
          if (targetD >= cumDists[i] && targetD <= cumDists[i + 1]) {
            const span = cumDists[i + 1] - cumDists[i]
            if (span <= 1e-6) return lineCoords[i]
            const t = (targetD - cumDists[i]) / span
            return [
              Number((lineCoords[i][0] + t * (lineCoords[i + 1][0] - lineCoords[i][0])).toFixed(7)),
              Number((lineCoords[i][1] + t * (lineCoords[i + 1][1] - lineCoords[i][1])).toFixed(7))
            ]
          }
        }
        return lineCoords[lineCoords.length - 1]
      }

      const currentW = Math.max(2.0, Math.min(60.0, seg.roadWidthM || br.roadWidthM || 8.0))
      const slabLenM = activeSlabLen
      const maxSteps = Math.min(300, Math.floor(totalLenM / slabLenM))
      const expRatio = Math.max(1, Math.round(activeExpansion / slabLenM))

      const getNormalAtD = (d: number): [number, number] => {
        const dFwd = Math.min(totalLenM, d + 3.0)
        const dBack = Math.max(0, d - 3.0)
        const pF = interp(dFwd)
        const pB = interp(dBack)
        const dx = (pF[0] - pB[0]) * metersPerDegLng
        const dy = (pF[1] - pB[1]) * metersPerDegLat
        const len = Math.sqrt(dx * dx + dy * dy) || 1
        return [-dy / len, dx / len]
      }

      for (let i = 0; i < maxSteps; i++) {
        const d0 = i * slabLenM
        const d1 = Math.min(totalLenM, (i + 1) * slabLenM)

        const c0 = interp(d0)
        const c1 = interp(d1)

        const norm0 = getNormalAtD(d0)
        const norm1 = getNormalAtD(d1)

        const h0 = currentW / 2.0
        const h1 = currentW / 2.0

        const left0: [number, number] = [
          Number((c0[0] + (norm0[0] * h0) / metersPerDegLng).toFixed(7)),
          Number((c0[1] + (norm0[1] * h0) / metersPerDegLat).toFixed(7))
        ]
        const left1: [number, number] = [
          Number((c1[0] + (norm1[0] * h1) / metersPerDegLng).toFixed(7)),
          Number((c1[1] + (norm1[1] * h1) / metersPerDegLat).toFixed(7))
        ]
        const right0: [number, number] = [
          Number((c0[0] - (norm0[0] * h0) / metersPerDegLng).toFixed(7)),
          Number((c0[1] - (norm0[1] * h0) / metersPerDegLat).toFixed(7))
        ]
        const right1: [number, number] = [
          Number((c1[0] - (norm1[0] * h1) / metersPerDegLng).toFixed(7)),
          Number((c1[1] - (norm1[1] * h1) / metersPerDegLat).toFixed(7))
        ]

        const slabNum = String(globalSlabIndex).padStart(3, '0')
        const kmPos = seg.startKm + d0 / 1000
        const floorKm = Math.floor(kmPos)
        const meters = Math.round((kmPos - floorKm) * 1000)
        const kmStation = `${br.code} Km ${floorKm}+${String(meters).padStart(3, '0')}`

        slabFeatures.push({
          type: 'Feature',
          properties: {
            id: `SLAB-${br.code}-${slabNum}L`,
            code: `SLAB-${br.code}-${slabNum}L`,
            segmentId: seg.id,
            branchId: br.id,
            branchCode: br.code,
            lane: 'Làn Trái (Nhánh)',
            segmentCode: seg.code,
            roadWidthM: Number(currentW.toFixed(1)),
            station: kmStation,
            lengthM: Number(slabLenM.toFixed(1)),
            widthM: Number(h0.toFixed(1)),
            thicknessCm: activeThick,
            edgeOffset: `Mép Trái: -${h0.toFixed(1)}m`,
            status: 'GOOD'
          },
          geometry: {
            type: 'Polygon',
            coordinates: [[left0, c0, c1, left1, left0]]
          }
        })

        slabFeatures.push({
          type: 'Feature',
          properties: {
            id: `SLAB-${br.code}-${slabNum}R`,
            code: `SLAB-${br.code}-${slabNum}R`,
            segmentId: seg.id,
            branchId: br.id,
            branchCode: br.code,
            lane: 'Làn Phải (Nhánh)',
            segmentCode: seg.code,
            roadWidthM: Number(currentW.toFixed(1)),
            station: kmStation,
            lengthM: Number(slabLenM.toFixed(1)),
            widthM: Number(h0.toFixed(1)),
            thicknessCm: activeThick,
            edgeOffset: `Mép Phải: +${h0.toFixed(1)}m`,
            status: 'GOOD'
          },
          geometry: {
            type: 'Polygon',
            coordinates: [[c0, right0, right1, c1, c0]]
          }
        })

        globalSlabIndex++

        const isExpansion = i % expRatio === 0
        jointFeatures.push({
          type: 'Feature',
          properties: {
            id: isExpansion ? `EJ-${br.code}-${segIdx + 1}-${Math.floor(i / expRatio) + 1}` : `CJ-${br.code}-${segIdx + 1}-${i + 1}`,
            segmentId: seg.id,
            segmentCode: seg.code,
            branchId: br.id,
            branchCode: br.code,
            isExpansion,
            name: isExpansion ? `Khe giãn nở nhiệt ${activeGap}mm (${br.code})` : `Khe co giãn ${activeContraction}m (${br.code})`,
            label: isExpansion ? `⚡ Khe giãn ${activeGap}mm` : `Khe co ${activeContraction}m`,
            station: kmStation,
            roadWidthM: Number(currentW.toFixed(1)),
            description: isExpansion
              ? `Khe giãn nở nhiệt ${activeGap}mm tuyến nhánh ${br.code}, cự ly ${activeExpansion}m`
              : `Khe co ngót ${activeContraction}m tuyến nhánh ${br.code}, cắt sâu 5cm`
          },
          geometry: {
            type: 'LineString',
            coordinates: [left0, right0]
          }
        })

        if (isExpansion || i === 0 || i === 4) {
          edgeFeatures.push({
            type: 'Feature',
            properties: {
              isDimensionLine: true,
              label: `W = ${currentW.toFixed(1)}m`
            },
            geometry: {
              type: 'LineString',
              coordinates: [left0, right0]
            }
          })

          edgeFeatures.push({
            type: 'Feature',
            properties: {
              side: 'LEFT',
              label: `Mép Trái: -${h0.toFixed(1)}m`,
              widthM: Number(h0.toFixed(1))
            },
            geometry: {
              type: 'Point',
              coordinates: left0
            }
          })

          edgeFeatures.push({
            type: 'Feature',
            properties: {
              side: 'RIGHT',
              label: `Mép Phải: +${h0.toFixed(1)}m`,
              widthM: Number(h0.toFixed(1))
            },
            geometry: {
              type: 'Point',
              coordinates: right0
            }
          })

          if (isExpansion || i === 0) {
            edgeFeatures.push({
              type: 'Feature',
              properties: {
                side: 'CENTER',
                label: `Bề rộng W = ${currentW.toFixed(1)}m (Trái -${h0.toFixed(1)}m | Phải +${h0.toFixed(1)}m)`,
                widthM: Number(currentW.toFixed(1))
              },
              geometry: {
                type: 'Point',
                coordinates: c0
              }
            })
          }
        }
      }
    })
  })

  return {
    slabsGeoJSON: { type: 'FeatureCollection', features: slabFeatures },
    slabLabelsGeoJSON: mainline.slabLabelsGeoJSON,
    jointsGeoJSON: { type: 'FeatureCollection', features: jointFeatures },
    jointLabelsGeoJSON: mainline.jointLabelsGeoJSON,
    missing: mainline.missing,
    issues: mainline.issues,
    edgesGeoJSON: { type: 'FeatureCollection', features: edgeFeatures }
  }
}

// Xây dựng GeoJSON dải bề mặt đường Polygon cho các Tuyến nhánh (Branch Surfaces)
export function buildBranchesSurfaceGeoJSON(branchList: any[], _coords: [number, number][], _kmPts: number[], selectedBranchId: string | null = null): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = []
  for (const branch of branchList) {
    let coords: [number, number][]
    try { coords = validateBranchCoordinates(branch.coords) } catch { continue }
    const segments = branch.segments?.length ? branch.segments : [{ id: branch.id, code: branch.code, startKm: 0, endKm: branch.lengthKm, lengthKm: branch.lengthKm, roadWidthM: branch.roadWidthM, laneCount: branch.laneCount, surfaceMaterial: branch.surfaceMaterial }]
    addRoadSections(features, segments.map((segment: SegmentItem) => ({
      line: branchLineRange(coords, segment.startKm, segment.endKm),
      startKm: segment.startKm, endKm: segment.endKm, widthM: segment.roadWidthM,
      properties: { ...segment, branchId: branch.id, branchCode: branch.code, color: segment.color || branch.color,
        isSelected: selectedBranchId === branch.id || selectedBranchId === segment.id, preview: true }
    })))
  }
  return { type: 'FeatureCollection', features }
}

export function buildBranchesGeoJSON(branchList: any[], _coords: [number, number][], _kmPts: number[]): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = []
  for (const branch of branchList) {
    let coords: [number, number][]
    try { coords = validateBranchCoordinates(branch.coords) } catch { continue }
    const segments = branch.segments?.length ? branch.segments : [{ id: branch.id, code: branch.code, startKm: 0, endKm: branch.lengthKm, lengthKm: branch.lengthKm, roadWidthM: branch.roadWidthM, laneCount: branch.laneCount, surfaceMaterial: branch.surfaceMaterial }]
    for (const segment of segments) {
      const line = branchLineRange(coords, segment.startKm, segment.endKm)
      if (line.length < 2) continue
      features.push({ type: 'Feature', properties: { ...segment, branchId: branch.id, branchCode: branch.code, name: branch.name, color: segment.color || branch.color, stationText: branch.branchStationText, directionText: branch.directionText, isBranch: true, isLine: true, preview: true }, geometry: { type: 'LineString', coordinates: line } })
    }
  }
  return { type: 'FeatureCollection', features }
}

export function buildDynamicProjectAlignment(p: HubProject): AssignedProjectOption {
  const startKm = p.start_km ?? 0.0
  const lengthKm = p.length_km || 0.0
  const endKm = p.end_km || parseFloat((startKm + lengthKm).toFixed(3))

  const stationText = p.stationing_text && p.stationing_text !== 'Chưa thiết lập tim tuyến'
    ? p.stationing_text.split('➔')[0].trim()
    : 'Chưa thiết lập tim tuyến'

  return {
    id: p.id,
    code: p.code,
    name: p.name,
    region: p.region || p.location_detail || '',
    location_detail: p.location_detail || p.region || '',
    stationOriginText: stationText,
    stationOriginKm: startKm,
    endKm: endKm,
    crs: p.engineering_utm_srid ? `EPSG:${p.engineering_utm_srid}` : 'Chưa có CRS kỹ thuật từ máy chủ',
    lengthKm,
    defaultCoords: [],
    defaultKmPoints: [],
    defaultSegments: [],
    defaultBranches: [],
    defaultManualText: ''
  }
}

export function getAvailableAssignedProjects(): AssignedProjectOption[] {
  const storedProjects = projectService.getProjects()
  const list: AssignedProjectOption[] = []

  // Chỉ lấy 100% các dự án thực tế từ CSDL Backend API (Không fallback mock)
  for (const p of storedProjects) {
    list.push(buildDynamicProjectAlignment(p))
  }

  return list
}


