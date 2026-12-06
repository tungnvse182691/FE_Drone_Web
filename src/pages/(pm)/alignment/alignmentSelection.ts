import { LngLatBounds, type CameraForBoundsOptions, type Map as MapLibreMap } from 'maplibre-gl'
import { previewCenterlineCoordinates } from './alignmentImportHelpers'
import type { RoadGeometryVersionView } from '../../../api/services/alignmentService'

export function confirmedRouteCoordinates(route: RoadGeometryVersionView | null) {
  return route?.wgs84Centerline?.coordinates || (route?.engineeringSrid === 32648 && route.metricCenterline?.coordinates ? previewCenterlineCoordinates(route.metricCenterline.coordinates,route.engineeringSrid) : [])
}
type AlignmentCamera = Pick<MapLibreMap, 'cameraForBounds' | 'flyTo' | 'getBearing' | 'getContainer' | 'jumpTo'>
export const ALIGNMENT_FLIGHT_DURATION = 2200

export function fitServerCoordinates(map: AlignmentCamera | null, coords?: [number,number][], scrollToMap = false) {
  if (!map || !coords || coords.length < 2 || coords.some(p=>p.length !== 2 || !p.every(Number.isFinite) || Math.abs(p[0])>180 || Math.abs(p[1])>90)) return false
  const bounds = new LngLatBounds()
  coords.forEach(p=>bounds.extend(p))
  return flyToAlignmentBounds(map, bounds, { padding: 60, maxZoom: 19 }, scrollToMap)
}

export function flyToAlignmentBounds(map: AlignmentCamera, bounds: LngLatBounds, options: CameraForBoundsOptions, scrollToMap = false) {
  const destination = map.cameraForBounds(bounds, { ...options, bearing: map.getBearing() })
  if (!destination) return false
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (scrollToMap) {
    const container = map.getContainer()
    const rect = container.getBoundingClientRect()
    if (rect.top < 0 || rect.top >= window.innerHeight || rect.bottom <= 0) {
      container.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'instant' : 'smooth' })
    }
  }
  if (reduceMotion) map.jumpTo(destination)
  else map.flyTo({ ...destination, duration: ALIGNMENT_FLIGHT_DURATION, curve: 2.2 })
  return true
}
