/**
 * Helpers for Drone Survey AccessPoint (PositionDto / PointDto per OpenAPI contract)
 * and 2-decimal chainage formatting.
 *
 * OpenAPI source of truth:
 *   CreateSurveyTaskV2RequestDto.accessPoint?: PositionDto (optional)
 *   PositionDto: { point: { longitude: number (-180..180), latitude: number (-90..90) }, source: 'EXIF' | 'MANUAL' | 'SURVEY' | 'DERIVED', accuracyMeters?: number | null, capturedAt?: string | null }
 *   SurveyTaskWorkPackage.accessPoint?: PositionDto
 */

export type SurveyAccessPointSource = 'MANUAL' | 'EXIF' | 'SURVEY' | 'DERIVED'

export interface SurveyAccessPoint {
  point: {
    longitude: number
    latitude: number
  }
  source: SurveyAccessPointSource
  accuracyMeters?: number | null
  capturedAt?: string | null
}

export const ACCESS_POINT_SOURCES: readonly SurveyAccessPointSource[] = [
  'MANUAL',
  'EXIF',
  'SURVEY',
  'DERIVED',
]

export function validateAccessPoint(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return 'Điểm tiếp cận không hợp lệ.'
  }
  const ap = value as Record<string, unknown>
  const point = ap.point as Record<string, unknown> | null | undefined
  if (!point || typeof point !== 'object' || Array.isArray(point)) {
    return 'Điểm tiếp cận thiếu tọa độ kinh độ/vĩ độ.'
  }
  const { longitude, latitude } = point
  if (typeof longitude !== 'number' || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return 'Kinh độ điểm tiếp cận phải nằm trong khoảng -180 đến 180.'
  }
  if (typeof latitude !== 'number' || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return 'Vĩ độ điểm tiếp cận phải nằm trong khoảng -90 đến 90.'
  }
  if (typeof ap.source !== 'string' || !ACCESS_POINT_SOURCES.includes(ap.source as SurveyAccessPointSource)) {
    return 'Nguồn tọa độ điểm tiếp cận không hợp lệ.'
  }
  if (ap.accuracyMeters !== undefined && ap.accuracyMeters !== null) {
    if (typeof ap.accuracyMeters !== 'number' || !Number.isFinite(ap.accuracyMeters) || ap.accuracyMeters < 0) {
      return 'Độ chính xác điểm tiếp cận phải là số không âm.'
    }
  }
  if (ap.capturedAt !== undefined && ap.capturedAt !== null) {
    if (typeof ap.capturedAt !== 'string' || !Number.isFinite(Date.parse(ap.capturedAt))) {
      return 'Thời điểm ghi nhận điểm tiếp cận không hợp lệ.'
    }
  }
  return null
}

export function routeStartAccessPoint(coords?: readonly [number, number][]): SurveyAccessPoint | undefined {
  if (!coords || coords.length < 2) return undefined
  const [longitude, latitude] = coords[0]
  const candidate: SurveyAccessPoint = { point: { longitude, latitude }, source: 'DERIVED' }
  return validateAccessPoint(candidate) ? undefined : candidate
}

/**
 * Creates a clean MANUAL PositionDto payload for PM map selection.
 * Omits accuracyMeters and capturedAt when not provided.
 */
export function buildManualAccessPoint(longitude: number, latitude: number): SurveyAccessPoint {
  const candidate: SurveyAccessPoint = {
    point: { longitude, latitude },
    source: 'MANUAL',
  }
  const error = validateAccessPoint(candidate)
  if (error) throw new Error(error)
  return candidate
}

/** Formats chainage/distance (Km) to 2 decimal places for display without mutating underlying values. */
export function formatKm2(value: number): string {
  return Number.isFinite(value) ? value.toFixed(2) : '—'
}

/** Formats WGS84 coordinate to 6 decimal places (~0.11m precision) for clear display. */
export function formatCoord6(value: number): string {
  return Number.isFinite(value) ? value.toFixed(6) : '—'
}

export function accessPointSourceLabel(source?: string | null): string {
  switch (source) {
    case 'MANUAL':
      return 'Chọn thủ công trên bản đồ'
    case 'EXIF':
      return 'EXIF'
    case 'SURVEY':
      return 'Khảo sát'
    case 'DERIVED':
      return 'Suy diễn'
    default:
      return 'Không rõ nguồn'
  }
}

export interface AccessPointDisplayInfo {
  status: 'present' | 'missing' | 'invalid'
  text: string
  lonText?: string
  latText?: string
  sourceText?: string
}

/**
 * Formats an AccessPoint for Task Detail / Work Package display.
 * Never fabricates (0, 0) when missing or invalid.
 */
export function formatAccessPointDisplay(ap?: SurveyAccessPoint | null): AccessPointDisplayInfo {
  if (ap === undefined || ap === null) {
    return { status: 'missing', text: 'Chưa được cung cấp' }
  }
  const error = validateAccessPoint(ap)
  if (error) {
    return { status: 'invalid', text: error }
  }
  const lonText = formatCoord6(ap.point.longitude)
  const latText = formatCoord6(ap.point.latitude)
  const sourceText = accessPointSourceLabel(ap.source)
  return {
    status: 'present',
    lonText,
    latText,
    sourceText,
    text: `${latText}, ${lonText} (${sourceText})`,
  }
}

/**
 * Checks whether a readback Work Package accessPoint matches the submitted accessPoint.
 */
export function accessPointsMatch(
  expected?: SurveyAccessPoint | null,
  actual?: SurveyAccessPoint | null,
  tolerance = 1e-6,
): boolean {
  if (!expected && !actual) return true
  if (!expected || !actual) return false
  if (validateAccessPoint(expected) || validateAccessPoint(actual)) return false
  return (
    Math.abs(expected.point.longitude - actual.point.longitude) <= tolerance &&
    Math.abs(expected.point.latitude - actual.point.latitude) <= tolerance &&
    expected.source === actual.source
  )
}
