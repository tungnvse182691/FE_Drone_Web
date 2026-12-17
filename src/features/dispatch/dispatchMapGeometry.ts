import type { FeatureCollection, LineString } from 'geojson'
import type { RoadGeometryVersionView } from '../../api/services/alignmentService'
import { sameRoutingVersion, type RoutingMapFeature } from '../../api/services/routingMapService'
import { isCaseId, type RoutingCandidate } from '../../api/services/verificationCaseService'
import { buildRoadCorridorOutline } from '../../components/v2/buildRoadCorridorOutline'
import { isMapPosition } from '../../pages/(pm)/alignment/operationsMapGeometry'

type RoadKind = 'current' | 'selected' | 'edge'
type RoadProperties = { kind: RoadKind }

export function findDispatchMapMatch(features: readonly RoutingMapFeature[], selected?: RoutingCandidate) {
  if (selected?.eligible !== true || !isCaseId(selected.projectId) || !isCaseId(selected.roadSectionId) ||
    !isCaseId(selected.routeVersionId) || !isCaseId(selected.routeId) ||
    selected.routeId.toLowerCase() !== selected.routeVersionId.toLowerCase()) return undefined
  const { projectId, roadSectionId, routeVersionId } = selected
  return features.find(feature => sameRoutingVersion(feature.properties, { projectId, roadSectionId, routeVersionId }))
}

function isRoadLine(line: unknown): line is number[][] {
  return Array.isArray(line) && line.length >= 2 && line.every(isMapPosition) &&
    line.some(point => point[0] !== line[0][0] || point[1] !== line[0][1])
}

export function dispatchMapLines(
  features: readonly RoutingMapFeature[],
  matched?: RoutingMapFeature,
  geometry?: RoadGeometryVersionView,
): FeatureCollection<LineString, RoadProperties> {
  const data: FeatureCollection<LineString, RoadProperties> = { type: 'FeatureCollection', features: [] }
  function addLine(coordinates: number[][], kind: RoadKind) {
    data.features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates }, properties: { kind } })
  }

  for (const feature of features) {
    if (feature !== matched && feature.properties.isCurrent && isRoadLine(feature.geometry.coordinates)) {
      addLine(feature.geometry.coordinates, 'current')
    }
  }

  if (!matched) return data
  const versionLine = geometry?.wgs84Centerline
  const versionCoordinates = versionLine?.type === 'LineString' ? versionLine.coordinates : undefined
  const hasVersionLine = isRoadLine(versionCoordinates)
  const profile = geometry?.widthProfile

  if (hasVersionLine && geometry?.metadataStatus !== 'LEGACY_INCOMPLETE' && Array.isArray(profile) && profile.length &&
    profile.every(section => section != null) &&
    (!Number.isFinite(geometry?.lengthMeters) || Math.abs(profile[profile.length - 1].toOffsetMeters - geometry!.lengthMeters) <= 0.001)) {
    // C01 offsets measure distance along the vertices. Station origin and calibration label chainage.
    const edges = buildRoadCorridorOutline(versionCoordinates, profile.map(section => ({
      fromM: section.fromOffsetMeters,
      toM: section.toOffsetMeters,
      widthM: section.widthMeters,
    })))
    if (edges.length === 2 && edges.every(isRoadLine)) {
      edges.forEach(edge => addLine(edge, 'edge'))
      return data
    }
  }

  if (hasVersionLine) addLine(versionCoordinates, 'selected')
  else if (isRoadLine(matched.geometry.coordinates)) addLine(matched.geometry.coordinates, 'selected')
  return data
}
