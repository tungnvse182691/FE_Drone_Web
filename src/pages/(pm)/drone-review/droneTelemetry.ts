import type { AIDetectionItem } from './types'

const droneReference = 'DRONE_REFERENCE_NOT_GROUND_LOCATION'
const measuredSources = {
  EMBEDDED_SRT: 'SRT trích từ video',
  PAIRED_SRT: 'SRT đi kèm',
  EXTERNAL_SRT: 'SRT bổ sung',
} as const
type MeasuredSource = keyof typeof measuredSources

export interface DroneTelemetry {
  workId: string
  attemptId: string
  sourceVideoFileId: string
  positionMeaning: string
  status: MeasuredSource | 'MISSING_TELEMETRY' | 'OPERATOR_ESTIMATE'
  measuredTelemetryStatus: MeasuredSource | 'MISSING_TELEMETRY'
  intervals: { startMs: number; endMs: number; latitude: number; longitude: number }[]
}

export type DroneGps = { text: string; source?: string; point?: { lng: number; lat: number }; retry?: boolean }

export function gpsAtDetection(telemetry: DroneTelemetry, item: AIDetectionItem): DroneGps {
  if (!telemetry || !item.workId || !item.attemptId || !item.sourceVideoFileId ||
      telemetry.workId !== item.workId || telemetry.attemptId !== item.attemptId ||
      telemetry.sourceVideoFileId !== item.sourceVideoFileId || telemetry.positionMeaning !== droneReference) {
    return { text: 'Dữ liệu GPS không khớp lần phân tích hoặc video đang xem.', retry: true }
  }
  const estimate = telemetry.status === 'OPERATOR_ESTIMATE'
  const measured = telemetry.measuredTelemetryStatus
  if (!Array.isArray(telemetry.intervals) ||
      (measured !== 'MISSING_TELEMETRY' && (!Object.prototype.hasOwnProperty.call(measuredSources, measured) || telemetry.status !== measured)) ||
      (measured === 'MISSING_TELEMETRY' && !estimate && telemetry.status !== measured) ||
      (estimate && measured !== 'MISSING_TELEMETRY')) {
    return { text: 'Không đọc được dữ liệu GPS drone.', retry: true }
  }
  if (!estimate && measured === 'MISSING_TELEMETRY') return { text: 'Chưa có GPS đo được' }

  const timestamp = item.timestampMs
  const matching = telemetry.intervals.filter(interval => interval && timestamp != null &&
    Number.isSafeInteger(timestamp) && Number.isSafeInteger(interval.startMs) && Number.isSafeInteger(interval.endMs) &&
    interval.startMs >= 0 && interval.startMs <= timestamp && timestamp < interval.endMs)
  const point = matching[0]
  if (!point) return { text: estimate ? 'Chưa có GPS đo được tại khung hình này' : 'Chưa có GPS tại khung hình này' }
  if (matching.length !== 1 || !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude) ||
      Math.abs(point.latitude) > 90 || Math.abs(point.longitude) > 180) {
    return { text: 'Không đọc được tọa độ GPS của khung hình.', retry: true }
  }
  return {
    text: `${point.latitude.toFixed(6)}, ${point.longitude.toFixed(6)}${estimate ? ' (ước lượng)' : ''}`,
    source: estimate ? 'Ước lượng của người điều khiển' : measuredSources[measured as MeasuredSource],
    point: { lng: point.longitude, lat: point.latitude },
  }
}

export function detectionBoxStyle(box: AIDetectionItem['rawBbox']) {
  if (!box || ![box.x, box.y, box.width, box.height].every(Number.isFinite) ||
      box.x < 0 || box.y < 0 || box.width <= 0 || box.height <= 0 ||
      box.x + box.width > 1 + Number.EPSILON || box.y + box.height > 1 + Number.EPSILON) return
  return { left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` }
}
