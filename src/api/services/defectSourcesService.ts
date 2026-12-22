import { apiClient } from '../client'
import { utmNorthToWgs84 } from './alignmentService'

interface SourceGps {
  source: string
  latitude?: number | null
  longitude?: number | null
  accuracyMeters?: number | null
}

export interface DefectSourceEvidence {
  kind: string
  fileId?: string | null
  evidenceId?: string | null
  contentPath?: string | null
  capturedAt?: string | null
  gps?: SourceGps | null
  supplementId?: string | null
  taskId?: string | null
  submissionId?: string | null
  timestampMs?: number | null
}

export interface DefectSourceItem {
  sourceKind: 'REPORT' | 'AI_DETECTION' | 'FIELD_OBSERVATION'
  sourceId: string
  caseId?: string | null
  reportId?: string | null
  detectionId?: string | null
  observationId?: string | null
  description?: string | null
  receivedAt?: string | null
  evidence?: DefectSourceEvidence[] | null
  supplements?: Array<{ id: string; description?: string | null; receivedAt: string }> | null
  evidenceStatus?: string | null
}

interface DefectLocation {
  status: string
  srid?: number | null
  wkt?: string | null
  axisOrder?: string | null
  unit?: string | null
  profilePath?: string | null
  gps?: SourceGps | null
}

interface DefectSourcesPage {
  defectId: string
  location: DefectLocation
  items: DefectSourceItem[]
  measurementEvidence: DefectSourceEvidence[]
  nextCursor?: string | null
}

export function sourceGpsText(gps?: SourceGps | null) {
  const { latitude, longitude } = gps ?? {}
  if (typeof latitude !== 'number' || typeof longitude !== 'number' ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return undefined
  return `${latitude}, ${longitude}`
}

/** Same Drone evidence GPS used by the source-photo panel; never infer a location. */
export function droneSourceGps(sources: DefectSourceItem[]) {
  return sources.flatMap(source => source.sourceKind === 'AI_DETECTION' ? source.evidence ?? [] : [])
    .filter(evidence => evidence.kind === 'AI_FRAME' && evidence.gps?.source.startsWith('DRONE_REFERENCE_'))
    .map(evidence => sourceGpsText(evidence.gps)).find(Boolean)
}

export function defectSourceGps(location: DefectLocation) {
  const direct = location.gps?.source === 'DEFECT_GEOMETRY' ? sourceGpsText(location.gps) : undefined
  if (direct) return direct
  const { srid, wkt, axisOrder, unit } = location
  if (location.status !== 'AVAILABLE' || (srid !== 32648 && srid !== 32649) ||
      axisOrder !== 'EASTING_NORTHING' || unit !== 'metre') return undefined
  const point = /^POINT\s*\(\s*([+-]?[\d.eE]+)\s+([+-]?[\d.eE]+)\s*\)$/i.exec(wkt?.trim() ?? '')
  if (!point) return undefined
  const [x, y] = point.slice(1).map(Number)
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 100_000 || x > 900_000 || y < 0 || y > 10_000_000) return undefined
  const [longitude, latitude] = utmNorthToWgs84(x, y, srid === 32648 ? 48 : 49)
  return sourceGpsText({ source: 'DEFECT_GEOMETRY', latitude, longitude })
}

const segment = (id: string) => encodeURIComponent(id)

export function defectEvidencePath(projectId: string, evidence: DefectSourceEvidence, source?: DefectSourceItem) {
  let expected: string | undefined
  if (source?.sourceKind === 'REPORT' && source.caseId && source.reportId === source.sourceId && evidence.evidenceId &&
      (evidence.kind === 'REPORT_ORIGINAL' || evidence.kind === 'REPORT_SUPPLEMENT')) {
    expected = `/cases/${segment(source.caseId)}/reports/${segment(source.reportId)}/evidence/${segment(evidence.evidenceId)}/content`
  } else if (source?.sourceKind === 'AI_DETECTION' && source.detectionId === source.sourceId &&
      evidence.kind === 'AI_FRAME' && evidence.fileId) {
    expected = `/files/${segment(evidence.fileId)}/content`
  } else if (source?.sourceKind === 'FIELD_OBSERVATION' && evidence.fileId) {
    expected = `/files/${segment(evidence.fileId)}/content`
  } else if (!source && evidence.kind.startsWith('MEASUREMENT_') && evidence.taskId && evidence.fileId) {
    expected = `/projects/${segment(projectId)}/field-inspection-tasks/${segment(evidence.taskId)}/evidence/${segment(evidence.fileId)}/content`
  }
  if (!expected || evidence.contentPath !== `/api/v1${expected}`) throw new Error('Đường dẫn minh chứng không khớp nguồn đã chọn.')
  return expected
}

export const defectSourcesService = {
  async page(projectId: string, defectId: string, cursor?: string, signal?: AbortSignal) {
    const { data } = await apiClient.get<DefectSourcesPage>(`/projects/${segment(projectId)}/defects/${segment(defectId)}/sources`, {
      params: { pageSize: 50, cursor }, signal,
    })
    if (data?.defectId !== defectId || !data.location || !Array.isArray(data.items) || !Array.isArray(data.measurementEvidence) ||
        (data.nextCursor != null && (typeof data.nextCursor !== 'string' || !data.nextCursor)) ||
        data.items.some(item => !item?.sourceId ||
          (item.sourceKind === 'REPORT' ? !item.caseId || item.reportId !== item.sourceId :
            item.sourceKind === 'AI_DETECTION' ? item.detectionId !== item.sourceId :
              item.sourceKind !== 'FIELD_OBSERVATION'))) {
      throw new Error('Thông tin nguồn trả về không khớp khiếm khuyết.')
    }
    return data
  },
  async allSources(projectId: string, defectId: string, signal?: AbortSignal) {
    const sources: DefectSourceItem[] = []
    const ids = new Set<string>()
    const cursors = new Set<string>()
    let cursor: string | undefined
    do {
      const page = await this.page(projectId, defectId, cursor, signal)
      for (const source of page.items) {
        const key = source.sourceKind + ':' + source.sourceId
        if (ids.has(key)) throw new Error('Nguồn khiếm khuyết bị lặp giữa các trang.')
        ids.add(key)
        sources.push(source)
      }
      cursor = page.nextCursor ?? undefined
      if (cursor && cursors.has(cursor)) throw new Error('Cursor nguồn khiếm khuyết bị lặp.')
      if (cursor) cursors.add(cursor)
    } while (cursor)
    return sources
  },
  async image(path: string, signal: AbortSignal) {
    const { data } = await apiClient.get<Blob>(path, { responseType: 'blob', signal })
    if (!data.size || !['image/jpeg', 'image/png', 'image/webp'].includes(data.type.split(';')[0])) {
      throw new Error('Tệp minh chứng không phải ảnh được hỗ trợ.')
    }
    return data
  },
}
