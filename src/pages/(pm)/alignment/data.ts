import { branchLineRange, validateBranchCoordinates } from './alignmentBranchHelpers'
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

// ==========================================
// 1. Helpers GeoJSON Alignment & Ribbon
// ==========================================

// Tính vector pháp tuyến chuẩn hóa toàn cục tại mốc lý trình km để đảm bảo 100% khớp mép giữa các phân đoạn
export function getAlignmentNormalAtKm(
  km: number,
  coords: [number, number][],
  kmPts: number[],
  metersPerDegLng: number,
  metersPerDegLat: number,
  preservePrecision = false
): { normX: number; normY: number } {
  if (!coords || coords.length < 2 || !kmPts || kmPts.length < 2) {
    return { normX: 0, normY: 1 }
  }
  const minKm = kmPts[0]
  const maxKm = kmPts[kmPts.length - 1]
  const stepKm = 0.002 // cự ly mẫu ±2m dọc theo tim tuyến
  const pBack = interpolateCoordAtKm(Math.max(minKm, km - stepKm), coords, kmPts, preservePrecision)
  const pFwd = interpolateCoordAtKm(Math.min(maxKm, km + stepKm), coords, kmPts, preservePrecision)
  const dx = (pFwd[0] - pBack[0]) * metersPerDegLng
  const dy = (pFwd[1] - pBack[1]) * metersPerDegLat
  const len = Math.sqrt(dx * dx + dy * dy) || 1
  return {
    normX: -dy / len,
    normY: dx / len
  }
}

export function generateRoadRibbonPolygon(
  coords: [number, number][],
  widthM: number,
  prevWidthM?: number,
  nextWidthM?: number,
  prevPoint?: [number, number],
  nextPoint?: [number, number],
  startNormal?: { normX: number; normY: number },
  endNormal?: { normX: number; normY: number }
): [number, number][] {
  if (!coords || coords.length < 2) return []

  // 1. Lọc bỏ các điểm liên tiếp có khoảng cách quá nhỏ (< 0.35m) để tránh nhiễu vector tiếp tuyến
  const latMid = coords[0][1]
  const metersPerDegLat = 111320
  const metersPerDegLng = Math.max(1000, 111320 * Math.cos((latMid * Math.PI) / 180))

  const cleanCoords: [number, number][] = [coords[0]]
  for (let i = 1; i < coords.length; i++) {
    const dx = (coords[i][0] - cleanCoords[cleanCoords.length - 1][0]) * metersPerDegLng
    const dy = (coords[i][1] - cleanCoords[cleanCoords.length - 1][1]) * metersPerDegLat
    if (Math.sqrt(dx * dx + dy * dy) >= 0.35 || i === coords.length - 1) {
      cleanCoords.push(coords[i])
    }
  }
  if (cleanCoords.length < 2) return []

  const currentW = Math.max(1.5, Math.min(60.0, widthM || 8.0))

  const cumDists: number[] = [0]
  for (let i = 0; i < cleanCoords.length - 1; i++) {
    const dx = (cleanCoords[i + 1][0] - cleanCoords[i][0]) * metersPerDegLng
    const dy = (cleanCoords[i + 1][1] - cleanCoords[i][1]) * metersPerDegLat
    cumDists.push(cumDists[i] + (Math.sqrt(dx * dx + dy * dy) || 0.001))
  }
  const totalLenM = cumDists[cumDists.length - 1]
  if (totalLenM <= 0.2) return []

  const needTaperStart =
    prevWidthM !== undefined &&
    Math.abs(prevWidthM - currentW) > 0.1 &&
    currentW > prevWidthM

  const needTaperEnd =
    nextWidthM !== undefined &&
    Math.abs(nextWidthM - currentW) > 0.1 &&
    currentW > nextWidthM

  const maxTaperDist = Math.min(30.0, totalLenM * 0.35)
  const taperStartDist = needTaperStart ? maxTaperDist : 0
  const taperEndDist = needTaperEnd ? maxTaperDist : 0

  const interpolateCoord = (targetD: number): [number, number] => {
    if (targetD <= 0) return cleanCoords[0]
    if (targetD >= totalLenM) return cleanCoords[cleanCoords.length - 1]
    for (let i = 0; i < cumDists.length - 1; i++) {
      if (targetD >= cumDists[i] && targetD <= cumDists[i + 1]) {
        const span = cumDists[i + 1] - cumDists[i]
        if (span <= 1e-6) return cleanCoords[i]
        const t = (targetD - cumDists[i]) / span
        const lng = cleanCoords[i][0] + t * (cleanCoords[i + 1][0] - cleanCoords[i][0])
        const lat = cleanCoords[i][1] + t * (cleanCoords[i + 1][1] - cleanCoords[i][1])
        return [Number(lng.toFixed(7)), Number(lat.toFixed(7))]
      }
    }
    return cleanCoords[cleanCoords.length - 1]
  }

  const milestones: number[] = [...cumDists]

  if (needTaperStart && taperStartDist > 2.0) {
    const fractions = [0.15, 0.35, 0.55, 0.75, 0.90]
    fractions.forEach((f) => {
      const d = taperStartDist * f
      if (d > 0.5 && d < taperStartDist - 0.5) milestones.push(d)
    })
  }

  if (needTaperEnd && taperEndDist > 2.0) {
    const fractions = [0.15, 0.35, 0.55, 0.75, 0.90]
    fractions.forEach((f) => {
      const d = totalLenM - taperEndDist * f
      if (d > totalLenM - taperEndDist + 0.5 && d < totalLenM - 0.5) milestones.push(d)
    })
  }

  milestones.sort((a, b) => a - b)
  const uniqueDists: number[] = [milestones[0]]
  for (let i = 1; i < milestones.length; i++) {
    if (milestones[i] - uniqueDists[uniqueDists.length - 1] > 0.25) {
      uniqueDists.push(milestones[i])
    }
  }

  const denseCoords: [number, number][] = uniqueDists.map((d) => interpolateCoord(d))
  const K = denseCoords.length
  if (K < 2) return []

  const leftCoords: [number, number][] = []
  const rightCoords: [number, number][] = []

  for (let j = 0; j < K; j++) {
    const s = uniqueDists[j]
    const pt = denseCoords[j]

    let w = currentW
    if (needTaperStart && s < taperStartDist) {
      const t = Math.max(0, Math.min(1, s / taperStartDist))
      const smoothFactor = t * t * (3 - 2 * t)
      w = prevWidthM! + (currentW - prevWidthM!) * smoothFactor
    } else if (needTaperEnd && s > totalLenM - taperEndDist) {
      const t = Math.max(0, Math.min(1, (totalLenM - s) / taperEndDist))
      const smoothFactor = t * t * (3 - 2 * t)
      w = nextWidthM! + (currentW - nextWidthM!) * smoothFactor
    }

    let vinX = 0, vinY = 0, voutX = 0, voutY = 0

    if (j === 0) {
      if (prevPoint) {
        vinX = (pt[0] - prevPoint[0]) * metersPerDegLng
        vinY = (pt[1] - prevPoint[1]) * metersPerDegLat
      } else {
        vinX = (denseCoords[1][0] - pt[0]) * metersPerDegLng
        vinY = (denseCoords[1][1] - pt[1]) * metersPerDegLat
      }
      voutX = (denseCoords[1][0] - pt[0]) * metersPerDegLng
      voutY = (denseCoords[1][1] - pt[1]) * metersPerDegLat
    } else if (j === K - 1) {
      vinX = (pt[0] - denseCoords[j - 1][0]) * metersPerDegLng
      vinY = (pt[1] - denseCoords[j - 1][1]) * metersPerDegLat
      if (nextPoint) {
        voutX = (nextPoint[0] - pt[0]) * metersPerDegLng
        voutY = (nextPoint[1] - pt[1]) * metersPerDegLat
      } else {
        voutX = vinX
        voutY = vinY
      }
    } else {
      vinX = (pt[0] - denseCoords[j - 1][0]) * metersPerDegLng
      vinY = (pt[1] - denseCoords[j - 1][1]) * metersPerDegLat
      voutX = (denseCoords[j + 1][0] - pt[0]) * metersPerDegLng
      voutY = (denseCoords[j + 1][1] - pt[1]) * metersPerDegLat
    }

    const lenIn = Math.sqrt(vinX * vinX + vinY * vinY) || 1
    const lenOut = Math.sqrt(voutX * voutX + voutY * voutY) || 1
    const uInX = vinX / lenIn, uInY = vinY / lenIn
    const uOutX = voutX / lenOut, uOutY = voutY / lenOut

    let normX = 0
    let normY = 0
    let miterScale = 1.0

    if (j === 0) {
      // Đầu đoạn: Cắt ngang vuông góc 90 độ phẳng hoàn toàn với hướng xuất phát uOut
      if (startNormal) {
        normX = startNormal.normX
        normY = startNormal.normY
      } else {
        normX = -uOutY
        normY = uOutX
      }
      miterScale = 1.0
    } else if (j === K - 1) {
      // Cuối đoạn: Cắt ngang vuông góc 90 độ phẳng hoàn toàn với hướng tới uIn (triệt tiêu mọi góc vát chéo lung tung)
      if (endNormal) {
        normX = endNormal.normX
        normY = endNormal.normY
      } else {
        normX = -uInY
        normY = uInX
      }
      miterScale = 1.0
    } else {
      // Đỉnh trung gian: Tính vector pháp tuyến trung bình và kiểm tra chống xoắn mép (anti-twist)
      const normInX = -uInY, normInY = uInX
      const normOutX = -uOutY, normOutY = uOutX
      const avgNormX = normInX + normOutX
      const avgNormY = normInY + normOutY
      const avgLen = Math.sqrt(avgNormX * avgNormX + avgNormY * avgNormY) || 0.001

      // Kiểm tra góc cua uIn và uOut
      const dotTurn = uInX * uOutX + uInY * uOutY
      if (dotTurn < 0.25 || avgLen < 0.4) {
        // Cua gắt > 75 độ: dùng trực tiếp pháp tuyến đoạn tới để chống vẹo/chéo cánh bướm
        normX = normInX
        normY = normInY
        miterScale = 1.0
      } else {
        normX = avgNormX / avgLen
        normY = avgNormY / avgLen
        const cosAngle = normX * normOutX + normY * normOutY
        miterScale = cosAngle > 0.5 ? Math.min(1.25, 1.0 / cosAngle) : 1.0
      }
    }

    const halfW = (w / 2.0) * miterScale
    const offLng = (normX * halfW) / metersPerDegLng
    const offLat = (normY * halfW) / metersPerDegLat

    leftCoords.push([
      Number((pt[0] + offLng).toFixed(7)),
      Number((pt[1] + offLat).toFixed(7))
    ])
    rightCoords.push([
      Number((pt[0] - offLng).toFixed(7)),
      Number((pt[1] - offLat).toFixed(7))
    ])
  }

  return [...leftCoords, ...rightCoords.reverse(), leftCoords[0]]
}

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
  activeSegId: string | null,
  widthLabels = false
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
    if (hasVertexStations(coords, kmPts) || seg.serverCoordinates) {
      const midKm = (seg.startKm + seg.endKm) / 2
      const labelLine = seg.serverCoordinates
      const midIdx = Math.floor((lineCoords.length - 1) / 2)
      const pPrev = labelLine ? lineCoords[midIdx] : interpolateCoordAtKm(Math.max(kmPts[0], midKm - 0.02), coords, kmPts)
      const pNext = labelLine ? lineCoords[midIdx + 1] : interpolateCoordAtKm(Math.min(kmPts[kmPts.length - 1], midKm + 0.02), coords, kmPts)
      const centerPt = labelLine
        ? [(pPrev[0] + pNext[0]) / 2, (pPrev[1] + pNext[1]) / 2]
        : interpolateCoordAtKm(midKm, coords, kmPts)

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

      if (widthLabels && !(Number.isFinite(seg.roadWidthM) && seg.roadWidthM > 0)) return
      const labelText = widthLabels ? `${seg.roadWidthM.toLocaleString('vi-VN')} m` : seg.code
      features.push({
        type: 'Feature',
        properties: {
          id: `label-${seg.id}`,
          segmentId: seg.id,
          code: seg.code,
          labelText,
          focused: seg.id === activeSegId,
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

export function buildSegmentsSurfaceGeoJSON(
  segList: SegmentItem[],
  coords: [number, number][],
  kmPts: number[],
  activeSegId: string | null
): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = []
  const orderedSegs = [...segList]
    .filter((seg) => !(seg.serverCoordinates && !seg.isVariableWidth && (!Number.isFinite(seg.roadWidthM) || seg.roadWidthM <= 0)))
    .sort((a, b) => a.startKm - b.startKm)
  if (!orderedSegs.length) return { type: 'FeatureCollection', features }

  const paired = hasVertexStations(coords, kmPts)
  const latMid = coords[0] ? coords[0][1] : 16.0
  const metersPerDegLat = 111320
  const metersPerDegLng = Math.max(1000, 111320 * Math.cos((latMid * Math.PI) / 180))
  const addEdges = (left: [number, number][], right: [number, number][]) => {
    for (const [side, coordinates] of [['LEFT', left], ['RIGHT', right]] as const) {
      if (coordinates.length >= 2) {
        features.push({ type: 'Feature', properties: { role: 'outer-edge', side }, geometry: { type: 'LineString', coordinates } })
      }
    }
  }

  // Fallback when route has no paired vertex stations (e.g. standalone serverCoordinates per segment)
  if (!paired) {
    orderedSegs.forEach((seg, idx) => {
      const lineCoords = segmentLine(seg, coords, kmPts)
      if (!lineCoords || lineCoords.length < 2) return
      const halfW = Math.max(0.25, Math.min(30.0, (seg.roadWidthM || 8.0) / 2.0))
      const left: [number, number][] = []
      const right: [number, number][] = []
      for (let k = 0; k < lineCoords.length; k++) {
        const pt = lineCoords[k]
        const nextK = lineCoords[Math.min(lineCoords.length - 1, k + 1)]
        const prevK = lineCoords[Math.max(0, k - 1)]
        const dLng = (nextK[0] - prevK[0]) * metersPerDegLng
        const dLat = (nextK[1] - prevK[1]) * metersPerDegLat
        const dLen = Math.hypot(dLng, dLat) || 1
        const nX = -dLat / dLen
        const nY = dLng / dLen
        const lPt: [number, number] = [
          Number((pt[0] + (nX * halfW) / metersPerDegLng).toFixed(7)),
          Number((pt[1] + (nY * halfW) / metersPerDegLat).toFixed(7))
        ]
        const rPt: [number, number] = [
          Number((pt[0] - (nX * halfW) / metersPerDegLng).toFixed(7)),
          Number((pt[1] - (nY * halfW) / metersPerDegLat).toFixed(7))
        ]
        left.push(lPt)
        right.push(rPt)
      }
      const ring: [number, number][] = [...left, ...right.slice().reverse(), left[0]]
      if (ring.length >= 4) {
        features.push({
          type: 'Feature',
          properties: {
            role: 'surface',
            id: seg.id,
            code: seg.code,
            startKm: seg.startKm,
            endKm: seg.endKm,
            lengthKm: seg.lengthKm,
            roadWidthM: seg.roadWidthM || 8.0,
            color: seg.color || SEGMENT_COLORS[idx % SEGMENT_COLORS.length] || '#64748B',
            isSelected: activeSegId === 'ALL' ? true : seg.id === activeSegId
          },
          geometry: { type: 'Polygon', coordinates: [ring] }
        })
      }
      addEdges(left, right)
    })
    return { type: 'FeatureCollection', features }
  }

  // Display-only smooth S-curve transitions at width boundaries (never mutates official widthProfile)
  interface WidthTransition {
    boundaryKm: number
    fromKm: number
    toKm: number
    halfWidthBefore: number
    halfWidthAfter: number
  }
  const transitions: WidthTransition[] = []
  for (let i = 0; i < orderedSegs.length - 1; i++) {
    const a = orderedSegs[i]
    const b = orderedSegs[i + 1]
    if (a.endKm !== b.startKm) continue
    const wA = Math.max(0.5, Math.min(60.0, a.roadWidthM || 8.0))
    const wB = Math.max(0.5, Math.min(60.0, b.roadWidthM || 8.0))
    if (wB === wA) continue
    const lenAM = Math.max(0, (a.endKm - a.startKm) * 1000)
    const lenBM = Math.max(0, (b.endKm - b.startKm) * 1000)
    const halfTaperM = Math.min(10, lenAM * 0.22, lenBM * 0.22)
    if (halfTaperM < 0.5) continue
    const halfTaperKm = halfTaperM / 1000
    transitions.push({
      boundaryKm: a.endKm,
      fromKm: a.endKm - halfTaperKm,
      toKm: a.endKm + halfTaperKm,
      halfWidthBefore: wA / 2,
      halfWidthAfter: wB / 2,
    })
  }

  const displayHalfWidthAtKm = (km: number, fallbackHalfW: number): number => {
    for (const tr of transitions) {
      if (km >= tr.fromKm && km <= tr.toKm) {
        const span = tr.toKm - tr.fromKm
        const t = span > 1e-9 ? Math.max(0, Math.min(1, (km - tr.fromKm) / span)) : 0.5
        // C1 cosine S-curve for smooth, clean display taper
        const s = 0.5 - 0.5 * Math.cos(Math.PI * t)
        return tr.halfWidthBefore + s * (tr.halfWidthAfter - tr.halfWidthBefore)
      }
    }
    return fallbackHalfW
  }

  // Densify only the taper. Close to a sharp turn, extra offset samples can fold the inner edge back.
  const sharpTurns = kmPts.filter((_, i) => {
    if (i === 0 || i === coords.length - 1) return false
    const [prev, at, next] = coords.slice(i - 1, i + 2)
    const ax = (at[0] - prev[0]) * metersPerDegLng, ay = (at[1] - prev[1]) * metersPerDegLat
    const bx = (next[0] - at[0]) * metersPerDegLng, by = (next[1] - at[1]) * metersPerDegLat
    return ax * bx + ay * by < Math.cos(Math.PI / 6) * Math.hypot(ax, ay) * Math.hypot(bx, by)
  })

  // Unified sampling of (km, leftPt, rightPt) across all segments so fill & both edges share exact vertices
  let continuousLeft: [number, number][] = []
  let continuousRight: [number, number][] = []
  let previousEnd: number | undefined
  const pushUnique = (arr: [number, number][], pt: [number, number]) => {
    const prev = arr[arr.length - 1]
    if (!prev || prev[0] !== pt[0] || prev[1] !== pt[1]) {
      arr.push(pt)
    }
  }

  orderedSegs.forEach((seg, idx) => {
    const startKm = seg.startKm
    const endKm = seg.endKm
    if (!(endKm > startKm)) return
    if (startKm !== previousEnd) {
      addEdges(continuousLeft, continuousRight)
      continuousLeft = []
      continuousRight = []
    }
    previousEnd = endKm

    const sampleKms: number[] = [startKm, endKm]
    // Include original centerline vertices inside this interval
    for (let i = 0; i < kmPts.length; i++) {
      if (kmPts[i] > startKm && kmPts[i] < endKm) {
        sampleKms.push(kmPts[i])
      }
    }
    // Include dense S-curve sample points inside any transition overlapping this interval
    for (const tr of transitions) {
      const ovStart = Math.max(startKm, tr.fromKm)
      const ovEnd = Math.min(endKm, tr.toKm)
      if (ovEnd > ovStart + 1e-7) {
        const steps = 10
        const cornerClearanceKm = Math.max(tr.halfWidthBefore, tr.halfWidthAfter) / 1000
        const nearbyTurns = sharpTurns.filter(km => km >= ovStart - cornerClearanceKm && km <= ovEnd + cornerClearanceKm)
        for (let s = 0; s <= steps; s++) {
          const km = s === steps ? ovEnd : ovStart + ((ovEnd - ovStart) * s) / steps
          if (nearbyTurns.every(turn => Math.abs(turn - km) >= cornerClearanceKm)) sampleKms.push(km)
        }
      }
    }

    const uniqueKms = [...new Set(sampleKms)].sort((a, b) => a - b)
    if (uniqueKms.length < 2) return

    const fallbackHalfW = Math.max(0.25, Math.min(30.0, (seg.roadWidthM || 8.0) / 2.0))
    const left: [number, number][] = []
    const right: [number, number][] = []

    for (const km of uniqueKms) {
      const pt = interpolateCoordAtKm(km, coords, kmPts, true)
      const norm = getAlignmentNormalAtKm(km, coords, kmPts, metersPerDegLng, metersPerDegLat, true)
      const halfW = displayHalfWidthAtKm(km, fallbackHalfW)
      const lPt: [number, number] = [
        pt[0] + (norm.normX * halfW) / metersPerDegLng,
        pt[1] + (norm.normY * halfW) / metersPerDegLat,
      ]
      const rPt: [number, number] = [
        pt[0] - (norm.normX * halfW) / metersPerDegLng,
        pt[1] - (norm.normY * halfW) / metersPerDegLat,
      ]
      left.push(lPt)
      right.push(rPt)
      pushUnique(continuousLeft, lPt)
      pushUnique(continuousRight, rPt)
    }

    const ring: [number, number][] = [...left, ...right.slice().reverse(), left[0]]
    if (ring.length >= 4) {
      features.push({
        type: 'Feature',
        properties: {
          role: 'surface',
          id: seg.id,
          code: seg.code,
          startKm: seg.startKm,
          endKm: seg.endKm,
          lengthKm: seg.lengthKm,
          roadWidthM: seg.roadWidthM || 8.0,
          color: seg.color || SEGMENT_COLORS[idx % SEGMENT_COLORS.length] || '#64748B',
          isSelected: activeSegId === 'ALL' ? true : seg.id === activeSegId,
        },
        geometry: {
          type: 'Polygon',
          coordinates: [ring],
        },
      })
    }
  })

  // Two seamless continuous road edges built from the exact same vertices as the surface polygons
  addEdges(continuousLeft, continuousRight)

  return {
    type: 'FeatureCollection',
    features,
  }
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

export function getBranchLineCoords(startKm: number, endKm: number, coords: [number, number][], _totalLenKm: number): [number, number][] {
  return branchLineRange(coords, startKm, endKm)
}

// Xây dựng GeoJSON dải bề mặt đường Polygon cho các Tuyến nhánh (Branch Surfaces)
export function buildBranchesSurfaceGeoJSON(branchList: any[], _coords: [number, number][], _kmPts: number[], selectedBranchId: string | null = null): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = []
  for (const branch of branchList) {
    let coords: [number, number][]
    try { coords = validateBranchCoordinates(branch.coords) } catch { continue }
    const segments = branch.segments?.length ? branch.segments : [{ id: branch.id, code: branch.code, startKm: 0, endKm: branch.lengthKm, lengthKm: branch.lengthKm, roadWidthM: branch.roadWidthM, laneCount: branch.laneCount, surfaceMaterial: branch.surfaceMaterial }]
    for (const segment of segments) {
      if (!Number.isFinite(segment.roadWidthM) || segment.roadWidthM <= 0) continue
      const line = branchLineRange(coords, segment.startKm, segment.endKm)
      if (line.length < 2) continue
      const left: [number, number][] = [], right: [number, number][] = []
      for (let i = 0; i < line.length; i++) {
        const point = line[i], before = line[Math.max(0, i - 1)], after = line[Math.min(line.length - 1, i + 1)], mLng = 111320 * Math.cos(point[1] * Math.PI / 180)
        const dx = (after[0] - before[0]) * mLng, dy = (after[1] - before[1]) * 111320, norm = Math.hypot(dx, dy), half = segment.roadWidthM / 2
        if (!(norm > 0)) continue
        left.push([point[0] - dy / norm * half / mLng, point[1] + dx / norm * half / 111320]); right.push([point[0] + dy / norm * half / mLng, point[1] - dx / norm * half / 111320])
      }
      if (left.length < 2) continue
      features.push({ type: 'Feature', properties: { ...segment, branchId: branch.id, branchCode: branch.code, color: segment.color || branch.color, isSelected: selectedBranchId === branch.id || selectedBranchId === segment.id, preview: true }, geometry: { type: 'Polygon', coordinates: [[...left, ...right.reverse(), left[0]]] } })
    }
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


