import { queryOptions } from '@tanstack/react-query'
import { apiClient } from '../../../api/client'
import { selectPm12Session, type Pm12Session } from '../../../api/pm12'
import { useAuthStore } from '../../../store/authStore'
import { isMapPosition, type MapPosition, type RouteWidth } from './operationsMapGeometry'

export interface RouteMapRead {
  routeId: string
  geometryVersion: string
  sourceCurrent?: boolean | null
  centerline: MapPosition[]
  sections: RouteWidth[]
}

const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i

export function routeMapQuery(session: Pm12Session, projectId: string, routeId: string, geometryVersion?: string | null) {
  return queryOptions({
    queryKey: ['operations-route-map', ...session, projectId, routeId, geometryVersion ?? null],
    enabled: uuid.test(projectId) && uuid.test(routeId),
    retry: false,
    queryFn: async ({ signal }): Promise<RouteMapRead> => {
      const currentSession = () => {
        const current = selectPm12Session(useAuthStore.getState())
        return current && session.every((value, index) => current[index] === value)
      }
      if (!uuid.test(projectId) || !uuid.test(routeId) || !currentSession() || signal.aborted) {
        throw new Error('Phạm vi đọc hình học tuyến đã thay đổi.')
      }
      const { data } = await apiClient.get<RouteMapRead>(`/projects/${projectId}/routes/${routeId}`, { signal })
      if (!currentSession() || signal.aborted) throw new Error('Phạm vi đọc hình học tuyến đã thay đổi.')
      if (data?.routeId?.toLowerCase() !== routeId.toLowerCase() || !data.geometryVersion ||
          !Array.isArray(data.centerline) || data.centerline.length < 2 || !data.centerline.every(isMapPosition) ||
          data.centerline.every(point => point[0] === data.centerline[0][0] && point[1] === data.centerline[0][1])) {
        throw new Error('Máy chủ chưa trả tim tuyến WGS84 hợp lệ.')
      }
      if (geometryVersion && data.geometryVersion !== geometryVersion) {
        throw new Error('Phiên bản hình học đã thay đổi. Hãy tải lại danh sách tuyến.')
      }
      return { ...data, sections: Array.isArray(data.sections) ? data.sections : [] }
    },
  })
}

type RouteDensityResponse = {
  distinctCount: number
  points: { defectId: string; point: { longitude: number; latitude: number } | null }[]
}

export function routeDensityQuery(session: Pm12Session, projectId: string, routeId: string, from: string, to: string) {
  const valid = uuid.test(projectId) && uuid.test(routeId) && /^\d{4}-\d{2}-\d{2}$/.test(from) &&
    /^\d{4}-\d{2}-\d{2}$/.test(to) && from < to
  return queryOptions({
    queryKey: ['operations-route-density', ...session, projectId, routeId, from, to],
    enabled: valid,
    retry: false,
    queryFn: async ({ signal }) => {
      const assertScope = () => {
        const current = selectPm12Session(useAuthStore.getState())
        if (!valid || !current || !session.every((value, index) => value === current[index]) || signal.aborted) {
          throw new Error('Phạm vi đọc mật độ tuyến đã thay đổi.')
        }
      }
      assertScope()
      const { data } = await apiClient.get<RouteDensityResponse>(`/projects/${projectId}/routes/${routeId}/density`, {
        params: { from, to }, signal,
      })
      assertScope()
      if (!Number.isInteger(data?.distinctCount) || data.distinctCount < 0 || !Array.isArray(data.points)) {
        throw new Error('Máy chủ chưa trả dữ liệu mật độ hợp lệ.')
      }
      const positions = new Map<string, MapPosition>()
      for (const row of data.points) {
        if (!row?.point) continue
        const position = [row.point.longitude, row.point.latitude]
        if (!uuid.test(row.defectId) || !isMapPosition(position)) {
          throw new Error('Máy chủ trả điểm mật độ không hợp lệ.')
        }
        positions.set(row.defectId.toLowerCase(), position)
      }
      return { count: data.distinctCount, points: [...positions.values()] }
    },
  })
}
