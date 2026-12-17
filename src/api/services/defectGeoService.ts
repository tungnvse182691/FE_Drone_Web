import { apiClient } from '../client'
import { webQueryClient } from '../queryClient'
import { useAuthStore } from '../../store/authStore'
import { utm48NToWgs84, type RoadGeometryVersionView } from './alignmentService'
import { triageGeometryService } from './triageGeometryService'

export type LngLat = [number, number]

export interface SegmentGeo {
  sequence: number
  coords: LngLat[]
  /** Điểm giữa (theo chiều dài) của phân đoạn - vị trí đại diện của phân đoạn do BE công bố */
  mid: LngLat
}

export interface ProjectGeo {
  /** Tim tuyến WGS84 [lng, lat] ghép từ các phân đoạn đã công bố */
  corridor: LngLat[]
  road?: Pick<RoadGeometryVersionView, 'wgs84Centerline' | 'widthProfile' | 'metadataStatus' | 'lengthMeters'>
  segments: Record<string, SegmentGeo>
}

interface RawSegment {
  id: string
  sequence?: number
  startStationMeters?: number
  wgs84Geometry?: { coordinates?: LngLat[] } | null
  metricGeometry?: { coordinates?: LngLat[] } | null
}

function toWgs84(coords: LngLat[] | undefined, utm: boolean): LngLat[] {
  if (!Array.isArray(coords)) return []
  return utm ? coords.map(([x, y]) => utm48NToWgs84(x, y)) : coords
}

function lineMidpoint(coords: LngLat[]): LngLat {
  if (coords.length === 1) return coords[0]
  const lens: number[] = []
  let total = 0
  for (let i = 0; i < coords.length - 1; i++) {
    const d = Math.hypot(coords[i + 1][0] - coords[i][0], coords[i + 1][1] - coords[i][1])
    lens.push(d)
    total += d
  }
  let rest = total / 2
  for (let i = 0; i < lens.length; i++) {
    if (rest <= lens[i] || i === lens.length - 1) {
      const t = lens[i] === 0 ? 0 : rest / lens[i]
      return [
        coords[i][0] + t * (coords[i + 1][0] - coords[i][0]),
        coords[i][1] + t * (coords[i + 1][1] - coords[i][1])
      ]
    }
    rest -= lens[i]
  }
  return coords[0]
}

async function load(projectId: string, routeVersionId: string, segmentSetId: string, signal: AbortSignal): Promise<ProjectGeo | null> {
  const { data: pkg } = await apiClient.get(`/projects/${projectId}/geometry-package`, { params: { routeVersionId, segmentSetId }, signal })
  if (pkg?.projectId !== projectId || pkg.route?.projectId !== projectId || pkg.route?.routeVersionId !== routeVersionId ||
      pkg.segmentSet?.id !== segmentSetId || pkg.segmentSet?.routeVersionId !== routeVersionId ||
      !['PUBLISHED', 'SUPERSEDED'].includes(pkg.segmentSet?.status)) {
    throw new Error('Gói hình học không khớp dự án, phiên bản tuyến hoặc bộ phân đoạn đã công bố.')
  }

  const utm = pkg?.route?.engineeringSrid === 32648
  const raw: RawSegment[] = Array.isArray(pkg?.segmentSet?.segments) ? pkg.segmentSet.segments : []
  const segments: Record<string, SegmentGeo> = {}
  const ordered: SegmentGeo[] = []
  for (const s of raw) {
    const coords = s.wgs84Geometry?.coordinates?.length
      ? s.wgs84Geometry.coordinates
      : toWgs84(s.metricGeometry?.coordinates, utm)
    if (coords.length < 2) continue
    const geo: SegmentGeo = { sequence: s.sequence ?? 0, coords, mid: lineMidpoint(coords) }
    segments[s.id] = geo
    ordered.push(geo)
  }
  ordered.sort((a, b) => a.sequence - b.sequence)

  let corridor: LngLat[] = []
  for (const g of ordered) {
    for (const p of g.coords) {
      const last = corridor[corridor.length - 1]
      if (!last || last[0] !== p[0] || last[1] !== p[1]) corridor.push(p)
    }
  }
  if (corridor.length < 2) {
    corridor = pkg?.route?.wgs84Centerline?.coordinates?.length
      ? pkg.route.wgs84Centerline.coordinates
      : toWgs84(pkg?.route?.metricCenterline?.coordinates, utm)
  }
  if (corridor.length < 2) return null
  const { wgs84Centerline, widthProfile, metadataStatus, lengthMeters } = pkg.route
  return { corridor, segments, road: { wgs84Centerline, widthProfile, metadataStatus, lengthMeters } }
}

/**
 * Tọa độ hành lang tuyến và phân đoạn WGS84 lấy từ BE (GET /projects/{p}/geometry-package).
 * Trả null khi BE chưa có hình học đã công bố; ném lỗi khi API lỗi.
 */
export async function fetchProjectGeo(
  projectId?: string | null,
  routeVersionId?: string | null,
  segmentSetId?: string | null
): Promise<ProjectGeo | null> {
  if (!projectId || !routeVersionId) return null
  const { authEpoch, user } = useAuthStore.getState()
  const checkScope = (signal?: AbortSignal) => {
    signal?.throwIfAborted()
    const state = useAuthStore.getState()
    if (!user || !state.isAuthenticated || state.mustChangePassword || state.authEpoch !== authEpoch ||
        state.user?.id !== user.id || state.user.role !== user.role) throw new Error('Phiên đọc hình học đã thay đổi.')
  }
  checkScope()
  const scope = ['defect-geo', authEpoch, user?.id, user?.role, projectId, routeVersionId]
  const setId = segmentSetId || await webQueryClient.fetchQuery({
    queryKey: [...scope, 'published-set'],
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const roads = await triageGeometryService.routes(projectId, signal)
      checkScope(signal)
      const road = roads.find(item => item.currentVersionId === routeVersionId)
      if (!road) return null
      const sets = await triageGeometryService.sets(projectId, road, signal)
      checkScope(signal)
      if (sets.length > 1) throw new Error('Có nhiều bộ phân đoạn đã công bố cho cùng phiên bản tuyến.')
      return sets[0]?.id ?? null
    },
  })
  checkScope()
  if (!setId) return null
  const geometry = await webQueryClient.fetchQuery({
    queryKey: [...scope, 'geometry-package', setId],
    queryFn: async ({ signal }) => {
      const data = await load(projectId, routeVersionId, setId, signal)
      checkScope(signal)
      return data
    },
  })
  checkScope()
  return geometry
}

export function geoErrorMessage(err: any): string {
  return (
    err?.response?.data?.detail || err?.response?.data?.title || err?.message || 'Không tải được hình học tuyến từ máy chủ'
  )
}
