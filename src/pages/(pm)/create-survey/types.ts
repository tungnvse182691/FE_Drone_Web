export interface ProjectRouteConfig {
  warrantyWindow: import('../../../utils/warrantyDeadline').WarrantyWindow
  serverGeometry?: import('../../../api/services/alignmentService').RoadGeometryVersionView
  engineeringSrid?: number
  roadSectionId?: string
  routeVersionId?: string
  serverSet?: import('../../../api/services/segmentSetService').ServerSegmentSet
  id: string
  code: string
  name: string
  type: 'MAINLINE' | 'BRANCH'
  parentProjectId: string
  parentProjectCode: string
  parentProjectName: string
  branchStationKm?: number
  branchStationText?: string
  directionText?: string
  lengthKm?: number
  startKm: number
  endKm: number
  defaultCoords: [number, number][]
  defaultKmPoints: number[]
  hasAlignment?: boolean
  alignmentStatusText?: string
}

export interface AvailablePilot {
  id: string
  name: string
  roleLabel: string
  phone: string
  license: string
  device: string
}
