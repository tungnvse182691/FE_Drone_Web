// Wire DTOs from the PM12 baseline and the additive openapi.pm29.json overlay.

export interface Pm12Page<T> {
  items: T[] | null
  nextCursor?: string | null
}

export interface ProjectListResponseDto extends Pm12Page<ProjectListItemResponseDto> {
  asOf?: string
}

export interface ProjectListItemResponseDto {
  projectId?: string
  projectCode?: string | null
  name?: string | null
  status?: string | null
  primaryProjectManagerUserId?: string | null
  primaryProjectManagerName?: string | null
}

export interface ProjectMemberResponseDtoStaffPageResponseDto extends Pm12Page<ProjectMemberResponseDto> {
  asOf?: string
}

export interface ProjectMemberResponseDto {
  membershipId?: string
  userId?: string
  displayName?: string | null
  role?: string | null
  isPrimary?: boolean
  status?: string | null
  validFrom?: string
  validTo?: string | null
  membershipVersion?: string | null
}

export interface EligibleProjectMemberDtoStaffPageResponseDto extends Pm12Page<EligibleProjectMemberDto> {
  asOf?: string
}

export interface EligibleProjectMemberDto {
  userId?: string
  displayName?: string | null
  role?: string | null
}

export interface OperationsTaskOperationsPage extends Pm12Page<OperationsTask> {
  asOf?: string
}

export interface OperationsTask {
  title?: string | null
  revisionId?: string | null
  policyRevisionNo?: number | null
  previewEvidence?: OperationsPhoto | null
  taskCode?: string | null
  taskId?: string
  projectId?: string
  routeId?: string
  crewId?: string | null
  crewName?: string | null
  kind?: string | null
  state?: string | null
  dueAt?: string
  round?: number
  packageId?: string | null
  priority?: string | null
}

export interface OperationsDefectOperationsPage extends Pm12Page<OperationsDefect> {
  asOf?: string
}

export interface OperationsDefect {
  previewEvidence?: OperationsPhoto | null
  defectCode?: string | null
  defectId?: string
  projectId?: string
  roadSectionId?: string | null
  roadSectionVersionId?: string | null
  routeIds?: string[] | null
  segmentIds?: string[] | null
  typeCode?: string | null
  typeName?: string | null
  severity?: string | null
  status?: string | null
  reportedAt?: string | null
  coordinates?: [longitude: number, latitude: number] | null
}

export interface OperationsRouteOperationsPage extends Pm12Page<OperationsRoute> {
  asOf?: string
}

export interface OperationsRoute {
  routeName?: string | null
  heldByTaskCode?: string | null
  routeId?: string
  projectId?: string
  geometryVersion?: string | null
  warrantyEndsAt?: string
  locked?: boolean
  heldByTaskId?: string | null
  sections?: OperationsRouteSection[] | null
  holds?: OperationsRouteHold[] | null
}

export interface OperationsRouteSection {
  ordinal?: number
  roadSectionId?: string
  roadSectionVersionId?: string
  code?: string | null
  name?: string | null
  fromM?: number
  toM?: number
}

export interface OperationsRouteHold {
  taskCode?: string | null
  taskId?: string
  holdingRouteId?: string
  sharedRoadSectionIds?: string[] | null
}

export interface VerificationOperationsPage extends Pm12Page<VerificationOperationsItem> {
  /** Distinct cases across the filtered result set. Ready tabs can contain the same case. */
  distinctCaseCount?: number
}

export interface VerificationOperationsItem {
  photoFileId?: string | null
  photoEvidenceId?: string | null
  reportCount?: number
  caseCode?: string | null
  reportCode?: string | null
  pointId?: string
  caseId?: string
  reportId?: string
  projectId?: string
  routeId?: string | null
  point?: ReporterRoutingPoint
  version?: string | null
  ready?: boolean
  missingReason?: string | null
  roadSectionVersionId?: string
  candidateRouteIds?: string[] | null
  status?: string | null
  isHistorical?: boolean
  queuedAt?: string
}

export interface ReporterRoutingPoint {
  latitude?: number | null
  longitude?: number | null
  accuracyMeters?: number | null
}

export interface OperationsPackageOperationsPage extends Pm12Page<OperationsPackage> {
  asOf?: string
}

export interface OperationsPackage {
  routeName?: string | null
  normalCount?: number
  fastTrackCount?: number
  previewEvidence?: OperationsPhoto | null
  packageCode?: string | null
  packageId?: string
  projectId?: string
  routeId?: string
  planRevisionId?: string
  revision?: number
  submittedAt?: string
  taskId?: string | null
  round?: number | null
  kind?: string | null
  state?: string | null
  waitingFor?: string | null
  defectIds?: string[] | null
  caseIds?: string[] | null
  sections?: OperationsPackageSection[] | null
}

export interface OperationsPackageSection {
  roadSectionId?: string
  roadSectionVersionId?: string
  fromM?: number
  toM?: number
}

export interface NotificationPageDto extends Pm12Page<NotificationDto> {
  /** Counts unread notifications in the active scope before applying read or pagination. */
  unreadCount?: number
  asOf?: string
}

export interface NotificationDto {
  id?: string
  message?: string | null
  resourceId?: string | null
  read?: boolean
  occurredAt?: string
  version?: string | null
  metadata?: NotificationMetadataDto
  priority?: string | null
  priorityPolicy?: string | null
  priorityReasonCode?: string | null
  priorityEvaluatedAt?: string | null
}

export interface NotificationMetadataDto {
  eventCode?: string | null
  senderKind?: string | null
  projectId?: string | null
  taskId?: string | null
  taskProjectId?: string | null
  taskCode?: string | null
  datasetId?: string | null
  assessmentId?: string | null
}

export type OfflinePackageSummaryCollectionPage = Pm12Page<OfflinePackageSummary>

export interface OfflinePackageSummary {
  id?: string
  projectId?: string
  originalActorId?: string
  sourceDeviceRegistrationId?: string
  sourceBatchId?: string
}

export type RetentionEvaluationSummaryCollectionPage = Pm12Page<RetentionEvaluationSummary>

export interface RetentionEvaluationSummary {
  id?: string
  projectId?: string
  status?: string | null
  createdAt?: string
  evaluatedAt?: string | null
  policyVersion?: string | null
  version?: string | null
}

export type MockRunSummaryCollectionPage = Pm12Page<MockRunSummary>

export interface MockRunSummary {
  id?: string
  projectId?: string
  stage?: string | null
  mode?: string | null
  status?: string | null
  processingJobId?: string
  resultId?: string | null
  fixtureVersion?: string | null
  errorCode?: string | null
  version?: string | null
  datasetId?: string | null
  datasetVersionNo?: number | null
  datasetVersion?: string | null
  surveyTaskId?: string | null
  createdAt?: string | null
}

export type SurveyPlanSummaryCollectionPage = Pm12Page<SurveyPlanSummary>

export interface SurveyPlanSummary {
  id?: string
  projectId?: string
  plannedAt?: string
  status?: string | null
  version?: string | null
  plannedEndAt?: string | null
  scopeSummary?: SurveyScopeSummary[] | null
  scopeAvailability?: string | null
  surveyType?: 'BASELINE' | 'PERIODIC' | 'AD_HOC' | 'UNKNOWN' | null
}

export interface SurveyScopeSummary {
  routeVersionId?: string
  segmentSetId?: string
  targetBand?: string | null
  segmentCount?: number
}

export type SurveyTaskSummaryCollectionPage = Pm12Page<SurveyTaskSummary>

export interface SurveyTaskSummary {
  id?: string
  projectId?: string
  operatorId?: string
  status?: string | null
  version?: string | null
  supplementTaskId?: string | null
  planId?: string | null
  operatorDisplayName?: string | null
  operatorNameSource?: string | null
  dueAt?: string | null
  datasetCount?: number | null
  scopeSummary?: SurveyScopeSummary[] | null
  scopeAvailability?: string | null
  surveyType?: 'BASELINE' | 'PERIODIC' | 'AD_HOC' | 'UNKNOWN' | null
  parentTaskId?: string | null
}

export type DroneMissionOperationsPage = Pm12Page<DroneMissionOperationsItem>

export type DroneMissionAiState =
  | 'NOT_CONNECTED'
  | 'WAITING_FOR_CLIPS'
  | 'PROCESSING'
  | 'RETRYING'
  | 'FAILED'
  | 'COMPLETED'

export interface DroneMissionSupplementLeg {
  legId: string
  state: 'GPS_GAP' | 'SUPPLEMENT_REQUIRED'
}

export interface DroneMissionOperationsItem {
  dueAt?: string | null
  aiState?: DroneMissionAiState
  supplementLegs?: DroneMissionSupplementLeg[]
  missionCode?: string | null
  missionId?: string
  projectId?: string
  routeId?: string
  operatorId?: string
  operatorName?: string | null
  state?: string | null
  needsSupplement?: boolean
  version?: string | null
}

export interface ReportingItemsPageDto extends Pm12Page<ReportingItemDto> {
  schemaVersion?: string | null
  metric?: string | null
  readAt?: string
  availability?: ReportingAvailabilityDto
}

export interface ReportingItemDto {
  sourceTime?: string | null
  displayCode?: string | null
  id?: string
  metric?: string | null
  type?: string | null
  version?: string | null
  status?: string | null
  parentTaskId?: string | null
  routeVersionId?: string | null
  segmentSetId?: string | null
  segmentId?: string | null
  band?: string | null
  datasetId?: string | null
  assessmentId?: string | null
  sizeBytes?: number | null
  unit?: string | null
  bias?: number | null
  mae?: number | null
  rmse?: number | null
  used?: number | null
  excluded?: number | null
  modelVersionId?: string | null
  splitId?: string | null
  measurementType?: string | null
}

export interface ReportingAvailabilityDto {
  availability?: string | null
  reasonCodes?: string[] | null
}

export interface ReportingTimelinePageDto extends Pm12Page<ReportingTimelineItemDto> {
  schemaVersion?: string | null
  readAt?: string
  availability?: ReportingAvailabilityDto
}

export interface ReportingTimelineItemDto {
  displayCode?: string | null
  previousState?: string | null
  nextState?: string | null
  eventId?: string
  occurredAt?: string
  actorDisplay?: string | null
  action?: string | null
  source?: ReportingSourceRefDto
  summary?: string | null
  actorId?: string | null
  actorKind?: string | null
  actorUnavailableReason?: string | null
  actorDisplaySemantics?: string | null
}

export interface ReportingSourceRefDto {
  type?: string | null
  id?: string
  version?: string | null
}

export interface StaffUserResponseDtoStaffPageResponseDto extends Pm12Page<StaffUserResponseDto> {
  asOf?: string
}

export interface StaffUserResponseDto {
  userId?: string
  displayName?: string | null
  email?: string | null
  phoneNumber?: string | null
  role?: string | null
  status?: string | null
}

export interface OperationsResultOperationsPage extends Pm12Page<OperationsResult> {
  asOf?: string
}

/** Crew evidence reference. Pass both IDs to the project-scoped W35 endpoint. */
export interface OperationsPhoto {
  fileId: string
  sourceId: string
}

export interface OperationsResult {
  taskCode?: string | null
  defectCode?: string | null
  severity?: string | null
  acceptedAt?: string | null
  resultCode?: string | null
  revisionId?: string | null
  measurements?: Record<string, unknown> | null
  before?: OperationsPhoto[] | null
  after?: OperationsPhoto[] | null
  resultId?: string
  projectId?: string
  taskId?: string
  routeId?: string
  defectId?: string | null
  crewId?: string | null
  crewName?: string | null
  code?: string | null
  kind?: string | null
  state?: string | null
  round?: number
  receivedAt?: string
  canReview?: boolean
}

export type RoutingOperationsPage = Pm12Page<RoutingOperationsItem>

export interface RoutingOperationsItem {
  photoFileId?: string | null
  photoEvidenceId?: string | null
  reportCount?: number
  caseCode?: string | null
  reportCode?: string | null
  reportId?: string
  caseId?: string
  point?: ReporterRoutingPoint
  version?: string | null
  state?: string | null
  queuedAt?: string
}

export type AiCandidateOperationsPageDto = Pm12Page<AiCandidateOperationsItemDto>

export interface AiCandidateOperationsItemDto {
  candidateId?: string
  missionId?: string
  sourceId?: string
  code?: string | null
  sourceStatus?: string | null
  decision?: string | null
  canDecide?: boolean
  version?: string | null
  point?: AiCandidatePointDto
  trace?: AiCandidateTraceDto
}

export interface AiCandidatePointDto {
  latitude?: number
  longitude?: number
  accuracyMeters?: number
}

export interface AiCandidateTraceDto {
  sourceStatus?: string | null
  frameFileId?: string
  frameFileVersion?: string | null
  routeVersionId?: string
  geometryVersion?: string | null
  coordinateSystem?: string | null
  timestampMs?: number | null
  boundingBox?: AiCandidateBoundingBoxDto
  frameWidth?: number | null
  frameHeight?: number | null
  sourceVideoFileId?: string | null
  sourceVideoFileVersion?: string | null
  clipId?: string | null
  legId?: string | null
  clipGeneration?: number | null
  missionGeometryVersion?: string | null
}

export interface AiCandidateBoundingBoxDto {
  x?: number
  y?: number
  width?: number
  height?: number
}

export type AiCandidatePageDto = Pm12Page<AiCandidateItemDto>

export interface AiCandidateItemDto {
  candidateId?: string
  code?: string | null
  frameFileId?: string
  point?: AiCandidatePointDto
  version?: string | null
  sourceId?: string
  trace?: AiCandidateTraceDto
}

export type ProjectEligibleAssigneesResponseDto = Pm12Page<ProjectEligibleAssigneeDto>

export interface ProjectEligibleAssigneeDto {
  userId?: string
  displayName?: string | null
}

export interface OperationsSummary {
  asOf?: string
  totals?: OperationsTotals
  projects?: OperationsProjectTotals[] | null
}

export interface OperationsRoleTotals {
  pm?: {
    verificationCases: number; verifiedDefects: number; pendingResults: number; returnedPackages: number
    submittedCrews: number; acceptedCrews: number; completeMissions: number; missions: number
  } | null
  supervisor?: { pendingApproval: number; newPlans: number; resubmittedPlans: number; pendingAcceptance: number } | null
}

export interface OperationsTotals extends OperationsRoleTotals {
  projects?: number
  routes?: number
  openCrewTasks?: number
  openDefects?: number
  openPackages?: number
}

export interface OperationsProjectTotals extends OperationsRoleTotals {
  mapRoutes?: Array<{ routeId: string; geometryVersion?: string | null; start?: [number, number] | null; roadSectionIds?: string[] | null }> | null
  warranties?: Array<{ warrantyId: string; scope: string; roadSectionId?: string | null; warrantyEndDate: string; status: string }> | null
  projectId?: string
  projectCode?: string | null
  name?: string | null
  routes?: number
  openCrewTasks?: number
  openDefects?: number
  openPackages?: number
}

export interface OperationsScheduleItemOperationsPage extends Pm12Page<OperationsScheduleItem> {
  asOf?: string
  /** UTC+7 day and kind counts for the whole query, repeated on each page. */
  dayCounts?: OperationsScheduleDayCount[]
}

export interface OperationsScheduleDayCount {
  date: string
  kind: string | null
  count: number
}

export interface OperationsScheduleItem {
  title?: string | null
  crewId?: string | null
  crewName?: string | null
  previewEvidence?: OperationsPhoto | null
  missionCode?: string | null
  taskCode?: string | null
  operatorId?: string | null
  operatorName?: string | null
  missionId?: string | null
  droneName?: string | null
  droneId?: string | null
  id?: string
  projectId?: string
  targetId?: string
  sourceKind?: string | null
  kind?: string | null
  state?: string | null
  routeId?: string | null
  dueAt?: string
}

export interface OperationsPriorityItemOperationsPage extends Pm12Page<OperationsPriorityItem> {
  asOf?: string
}

export interface OperationsPriorityItem {
  title?: string | null
  crewId?: string | null
  crewName?: string | null
  previewEvidence?: OperationsPhoto | null
  missionCode?: string | null
  taskCode?: string | null
  id?: string
  projectId?: string
  targetId?: string
  sourceKind?: string | null
  kind?: string | null
  state?: string | null
  routeId?: string | null
  dueAt?: string | null
  overdue?: boolean
}
