import type { DefectRepairProfile } from '../../../api/services/repairWorkflowService'
import type { RoadCoverageReadFact } from '../../../api/services/fastTrackService'
// ==========================================
// ROADGUARD FAST TRACK (W08) - DOMAIN TYPES
// 100% Theo quy chuẩn Spec 17_10 & OpenAPI Canonical
// ==========================================

export interface ProjectOption {
  id: string
  name: string
  projectCode: string
}

export interface DefectItem {
  fieldTaskCode?: string | null
  id: string
  code: string
  projectId: string
  projectName?: string
  defectTypeCode: string
  severity: string
  status: string
  /** Trạng thái gốc của khiếm khuyết (OPEN/VERIFIED/CLOSED) khi đọc được từ danh mục khiếm khuyết. */
  defectStatus?: string
  reportedAt?: string
  version?: string
  defectId?: string
  packageId?: string
  itemId?: string
  obligationId?: string
  /** Nghĩa vụ nhận chuyển: dự án gốc (Crew, chính sách và nguồn thuộc dự án này). */
  originProjectId?: string
  checklistVersion?:string
  checklistSource?:string
  canAssign?: boolean
  eligibilityKnown?: boolean
  policyRevisionId?: string
  isFastTrackEligible: boolean
  violationReason?: string
  crewReadState?: 'ready' | 'missing' | 'forbidden' | 'error'
  assignedCrewId?: string
  assignedCrew?: string
  repairProfiles?: DefectRepairProfile[]
  repairProfilesIncomplete?: boolean
}

export interface PolicyRuleSelection { area:boolean; depth:boolean; depthUnit:'mm'|'cm'|'m'; stopConditions:string[] }

export interface PolicyThresholdConfig {
  id?: string
  version: string
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED' | 'REVOKED'
  maxAreaM2?: number
  maxDepthMm?: number
  allowedSeverities: string[]
  activatedBy: string
  activatedAt: string
  appliedRoute: string
  description: string
  defectTypeCode?: string
  stopConditions?: string[]
  rules?: Array<{code: string; unit: string; minimum: number; maximum: number}>
  revision?: number
}

export interface PolicyHistoryItem {
  draftId?:string
  revision?:number
  rules?: Array<{code:string;unit:string;minimum:number;maximum:number}>
  id?: string
  version: string
  displayName?: string
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED' | 'REVOKED'
  activatedBy: string
  activatedAt: string
  route: string
  maxArea?: number
  maxDepth?: number
}

export interface CrewTeam {
  id: string
  name: string
  leader: string
  role?: string
  isAvailable: boolean
}

export interface AuditLogItem {
  provenance?: string
  time: string
  user: string
  actorDisplay?: string | null
  actorDisplaySemantics?: string | null
  actorUnavailableReason?: string | null
  hash: string
  note: string
  title: string
}

// ==========================================
// ROAD COVERAGE SCHEMAS (API-175, API-176 - SUP-08)
// ==========================================
export interface RoadCoverageInputDto {
  scopeObligationId: string
  expectedScopeHash?: string
  handoverDocumentId: string
  handoverVersion: string
  sourceKind: 'WARRANTY' | 'MAINTENANCE_BASIS'
  sourceId?: string
  sourceVersion?: string
  applicableFromUtc: string
  applicableToUtc: string
  provenance: 'REAL_SOURCE' | 'TEST_ONLY'
  reason: string
  supersedesId?: string
}

export interface RoadCoverageFact {
  readFact?:RoadCoverageReadFact
  scopeModeLabels?:Record<string, string>
  coverageReadAt?:number
  coverageStatus?:string
  coverageMessage?:string
  projectId: string
  projectName: string
  scopeObligationId: string
  scopeHash?: string
  fromKm: number
  toKm: number
  sourceKind: 'WARRANTY' | 'MAINTENANCE_BASIS'
  hasWarrantySource?: boolean
  handoverDocumentId?: string
  handoverVersion: string
  documentNo?: string
  applicableFromUtc: string
  applicableToUtc: string
  status: 'CONFIRMED' | 'PENDING'
  confirmedBy?: string
  confirmedByDisplay?: string | null
  confirmedAt?: string
  reason?: string
  sourceId?: string
  sourceVersion?: string
  history?: Array<{id:string;projectId:string;scopeObligationId:string;supersedesId?:string|null;actorId:string;actorDisplay?:string|null;actorDisplaySemantics?:string|null;actorUnavailableReason?:string|null;roadSectionId?:string;locationVersion?:string;from:number;to:number;offsetFrom:number;offsetTo:number;applicableFromUtc:string;applicableToUtc:string;confirmedAtUtc:string;reason:string;provenance:string;sourceKind?:string;sourceId?:string;handoverDocumentId?:string}>
  provenance?: string
  blockers?: string[]
  scopes?: Array<{obligationId: string; roadSectionId: string; locationVersion?: string; from: number; to: number; offsetFrom: number; offsetTo: number; scopeHash: string; packageId?: string | null; packageName?: string | null; defectId?: string | null; defectTypeCode?: string | null}>
  sources?: Array<{kind: string; id: string; fileId?: string; version: string; from?: string; to?: string; provenance?: string; warranty?: { roadSectionId?: string | null; handoverDocumentId?: string | null; handoverDate: string; scope: string; status: string } | null}>
  etag?: string
}

export interface FastTrackTaskInput {
  sourceTaskId?: string
  sourceKind: string; surveyId: string | null; segmentSetId: string | null; layoutRevisionId: string | null; slabId: string | null
  mapPublicationId: string | null; crsProfileRevisionId: string | null
  requiredMeasurementType: number; measurementScope: string; dueAt: string; policyRevisionId: string
}

export interface DispatchPayload {
  projectId: string
  items: DefectItem[]
  task: FastTrackTaskInput
  defectIds: string[]
  crewName: string
  notes?: string
}
