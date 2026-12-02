import { LngLatBounds } from 'maplibre-gl'
import { previewCenterlineCoordinates } from './alignmentImportHelpers'
import type { RoadGeometryVersionView } from '../../../api/services/alignmentService'

export function confirmedRouteCoordinates(route: RoadGeometryVersionView | null) {
  return route?.wgs84Centerline?.coordinates || (route?.engineeringSrid === 32648 && route.metricCenterline?.coordinates ? previewCenterlineCoordinates(route.metricCenterline.coordinates,route.engineeringSrid) : [])
}
export function fitServerCoordinates(map: { fitBounds: (bounds: LngLatBounds, options: object) => void; getContainer?: () => HTMLElement } | null, coords?: [number,number][], focusSegment = false) {
  if (!map || !coords || coords.length < 2 || coords.some(p=>p.length !== 2 || !p.every(Number.isFinite) || Math.abs(p[0])>180 || Math.abs(p[1])>90)) return false
  const bounds = new LngLatBounds()
  coords.forEach(p=>bounds.extend(p))
  if (focusSegment) {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const container = map.getContainer?.()
    const rect = container?.getBoundingClientRect()
    if (rect && (rect.top < 0 || rect.top >= window.innerHeight || rect.bottom <= 0)) {
      container?.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'instant' : 'smooth' })
    }
    map.fitBounds(bounds, { padding: 60, maxZoom: 19, duration: reduceMotion ? 0 : 1000, animate: !reduceMotion })
  } else {
    map.fitBounds(bounds, { padding: 60, speed: 1.1 })
  }
  return true
}
