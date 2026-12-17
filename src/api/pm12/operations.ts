import type * as Dto from './dto'

// Operation IDs, paths and query names follow the PM12 OpenAPI overlay.
export interface Pm12Operations {
  ReadProjects: {
    input: {
      search?: string
      status?: string
      cursor?: string
      limit?: number
      sort?: string
    }
    response: Dto.ProjectListResponseDto
  }
  ListOperationsProjectMembers: {
    input: {
      projectId: string
      search?: string
      role?: string
      limit?: number
      cursor?: string
    }
    response: Dto.ProjectMemberResponseDtoStaffPageResponseDto
  }
  ListProjectMembers: {
    input: {
      projectId: string
      search?: string
      role?: string
      status?: string
      includeHistory?: boolean
      limit?: number
      cursor?: string
    }
    response: Dto.ProjectMemberResponseDtoStaffPageResponseDto
  }
  ListEligibleProjectMembers: {
    input: {
      projectId: string
      search?: string
      role?: string
      limit?: number
      cursor?: string
    }
    response: Dto.EligibleProjectMemberDtoStaffPageResponseDto
  }
  SearchOperationsTasks: {
    input: {
      projectId: string
      routeId?: string
      crewId?: string
      kind?: string
      state?: string
      from?: string
      to?: string
      priority?: string
      search?: string
      limit?: number
      cursor?: string
    }
    response: Dto.OperationsTaskOperationsPage
  }
  SearchOperationsDefects: {
    input: {
      projectId: string
      routeId?: string
      roadSectionId?: string
      segmentId?: string
      typeCode?: string
      severity?: string
      status?: string
      from?: string
      to?: string
      search?: string
      limit?: number
      cursor?: string
    }
    response: Dto.OperationsDefectOperationsPage
  }
  SearchOperationsRoutes: {
    input: {
      projectId: string
      holdingTaskId?: string
      locked?: boolean
      search?: string
      limit?: number
      cursor?: string
    }
    response: Dto.OperationsRouteOperationsPage
  }
  searchProjectVerificationInbox: {
    input: {
      projectId: string
      search?: string
      routeId?: string
      from?: string
      to?: string
      status?: string
      history?: 'ACTIVE' | 'HISTORICAL' | 'ALL'
      limit?: number
      cursor?: string
    }
    response: Dto.VerificationOperationsPage
  }
  SearchOperationsPackages: {
    input: {
      projectId: string
      routeId?: string
      caseId?: string
      defectId?: string
      kind?: string
      state?: string
      fromM?: number
      toM?: number
      search?: string
      limit?: number
      cursor?: string
    }
    response: Dto.OperationsPackageOperationsPage
  }
  ListOperationsNotifications: {
    input: {
      projectId?: string
      read?: boolean
      from?: string
      to?: string
      search?: string
      cursor?: string
      limit?: number
    }
    response: Dto.NotificationPageDto
  }
  ReadProjectsOfflinePackages: {
    input: {
      projectId: string
      limit?: number
      cursor?: string
      search?: string
    }
    response: Dto.OfflinePackageSummaryCollectionPage
  }
  ReadProjectsRetentionEvaluations: {
    input: {
      projectId: string
      limit?: number
      cursor?: string
      search?: string
    }
    response: Dto.RetentionEvaluationSummaryCollectionPage
  }
  ReadProjectsAiMockRuns: {
    input: {
      projectId: string
      limit?: number
      cursor?: string
      search?: string
      datasetId?: string
      surveyTaskId?: string
    }
    response: Dto.MockRunSummaryCollectionPage
  }
  ReadProjectsSurveyPlans: {
    input: {
      projectId: string
      limit?: number
      cursor?: string
      search?: string
      routeVersionId?: string
      stationM?: number
    }
    response: Dto.SurveyPlanSummaryCollectionPage
  }
  ReadProjectsSurveyTasks: {
    input: {
      projectId: string
      limit?: number
      cursor?: string
      search?: string
      routeVersionId?: string
      stationM?: number
    }
    response: Dto.SurveyTaskSummaryCollectionPage
  }
  searchProjectDroneMissions: {
    input: {
      projectId: string
      search?: string
      routeId?: string
      operatorId?: string
      state?: string
      cursor?: string
      limit?: number | string
    }
    response: Dto.DroneMissionOperationsPage
  }
  ReadProjectsReportsItems: {
    input: {
      projectId: string
      metric:
        | 'reportsReceived'
        | 'casesByStatus'
        | 'defectsByStatus'
        | 'surveyTasksByStatus'
        | 'legacyUnclassified'
        | 'baselineCoverageByBand'
        | 'verifiedSourceBytes'
        | 'repairItemsByStatus'
        | 'repairAcceptanceRate'
        | 'validationMetrics'
        | 'projectDistinctDefects'
        | 'matchedDistinctDefects'
        | 'explicitSharedParts'
        | 'segmentRelatedDefects'
        | 'sourcedAllocatedQuantity'
        | 'sourcedUnallocatedQuantity'
      from?: string
      to?: string
      routeVersionId?: string
      segmentSetId?: string
      segmentIds?: readonly string[]
      cursor?: string
      pageSize?: number
      search?: string
    }
    response: Dto.ReportingItemsPageDto
  }
  ReadProjectsReportsTimeline: {
    input: {
      projectId: string
      aggregateType?: 'Project' | 'SurveyRequest' | 'SurveyDataVersion' | 'DatasetAssessment' | 'BaselineSelection'
      aggregateId?: string
      from?: string
      to?: string
      cursor?: string
      pageSize?: number
      search?: string
      sourceType?: string
      sort?: 'newest' | 'oldest'
    }
    response: Dto.ReportingTimelinePageDto
  }
  ReadUsers: {
    input: {
      search?: string
      role?: string
      status?: string
      limit?: number
      cursor?: string
      projectId?: string
      sort?: string
    }
    response: Dto.StaffUserResponseDtoStaffPageResponseDto
  }
  SearchOperationsResults: {
    input: {
      projectId: string
      taskId?: string
      defectId?: string
      crewId?: string
      routeId?: string
      kind?: string
      canReview?: boolean
      from?: string
      to?: string
      search?: string
      limit?: number
      cursor?: string
    }
    response: Dto.OperationsResultOperationsPage
  }
  searchRoutingInbox: {
    input: {
      search?: string
      limit?: number
      cursor?: string
    }
    response: Dto.RoutingOperationsPage
  }
  searchProjectAiCandidates: {
    input: {
      projectId: string
      missionId?: string
      search?: string
      sourceStatus?: string
      decision?: string
      cursor?: string
      limit?: number
    }
    response: Dto.AiCandidateOperationsPageDto
  }
  W12: {
    input: {
      projectId: string
      missionId?: string
      cursor?: string
      limit?: number
    }
    response: Dto.AiCandidatePageDto
  }
  W40: {
    input: {
      projectId: string
      routeId: string
      role: 'CREW' | 'OPERATOR'
      cursor?: string
      limit?: number | string
      search?: string
      sort?: string
    }
    response: Dto.ProjectEligibleAssigneesResponseDto
  }
  GetPortfolioOperationsSummary: {
    input: {
      projectIds?: readonly string[]
      from?: string
      to?: string
    }
    response: Dto.OperationsSummary
  }
  ListPortfolioOperationsSchedule: {
    input: {
      projectIds?: readonly string[]
      from: string
      to: string
      limit?: number
      cursor?: string
    }
    response: Dto.OperationsScheduleItemOperationsPage
  }
  ListPortfolioOperationsPriorities: {
    input: {
      projectIds?: readonly string[]
      limit?: number
      cursor?: string
    }
    response: Dto.OperationsPriorityItemOperationsPage
  }
  ListProjectOperationsSchedule: {
    input: {
      projectId: string
      from: string
      to: string
      limit?: number
      cursor?: string
    }
    response: Dto.OperationsScheduleItemOperationsPage
  }
  ListProjectOperationsPriorities: {
    input: {
      projectId: string
      limit?: number
      cursor?: string
    }
    response: Dto.OperationsPriorityItemOperationsPage
  }
}

export type Pm12Operation = keyof Pm12Operations
export type Pm12Input<O extends Pm12Operation> = Pm12Operations[O]['input']
export type Pm12Response<O extends Pm12Operation> = Pm12Operations[O]['response']

export const pm12Routes = {
  ReadProjects: ['/projects', ['search', 'status', 'cursor', 'limit', 'sort']],
  ListOperationsProjectMembers: ['/projects/{projectId}/operations/members', ['search', 'role', 'limit', 'cursor']],
  ListProjectMembers: ['/projects/{projectId}/members', ['search', 'role', 'status', 'includeHistory', 'limit', 'cursor']],
  ListEligibleProjectMembers: ['/projects/{projectId}/members/eligible', ['search', 'role', 'limit', 'cursor']],
  SearchOperationsTasks: ['/projects/{projectId}/operations/tasks', ['routeId', 'crewId', 'kind', 'state', 'from', 'to', 'priority', 'search', 'limit', 'cursor']],
  SearchOperationsDefects: ['/projects/{projectId}/operations/defects', ['routeId', 'roadSectionId', 'segmentId', 'typeCode', 'severity', 'status', 'from', 'to', 'search', 'limit', 'cursor']],
  SearchOperationsRoutes: ['/projects/{projectId}/operations/routes', ['holdingTaskId', 'locked', 'search', 'limit', 'cursor']],
  searchProjectVerificationInbox: ['/projects/{projectId}/operations/verification-inbox', ['search', 'routeId', 'from', 'to', 'status', 'history', 'limit', 'cursor']],
  SearchOperationsPackages: ['/projects/{projectId}/operations/packages', ['routeId', 'caseId', 'defectId', 'kind', 'state', 'fromM', 'toM', 'search', 'limit', 'cursor']],
  ListOperationsNotifications: ['/notifications/operations', ['projectId', 'read', 'from', 'to', 'search', 'cursor', 'limit']],
  ReadProjectsOfflinePackages: ['/projects/{projectId}/offline/packages', ['limit', 'cursor', 'search']],
  ReadProjectsRetentionEvaluations: ['/projects/{projectId}/retention/evaluations', ['limit', 'cursor', 'search']],
  ReadProjectsAiMockRuns: ['/projects/{projectId}/ai-mock-runs', ['limit', 'cursor', 'search', 'datasetId', 'surveyTaskId']],
  ReadProjectsSurveyPlans: ['/projects/{projectId}/survey-plans', ['limit', 'cursor', 'search', 'routeVersionId', 'stationM']],
  ReadProjectsSurveyTasks: ['/projects/{projectId}/survey-tasks', ['limit', 'cursor', 'search', 'routeVersionId', 'stationM']],
  searchProjectDroneMissions: ['/projects/{projectId}/operations/drone-missions', ['search', 'routeId', 'operatorId', 'state', 'cursor', 'limit']],
  ReadProjectsReportsItems: ['/projects/{projectId}/reports/items', ['metric', 'from', 'to', 'routeVersionId', 'segmentSetId', 'segmentIds', 'cursor', 'pageSize', 'search']],
  ReadProjectsReportsTimeline: ['/projects/{projectId}/reports/timeline', ['aggregateType', 'aggregateId', 'from', 'to', 'cursor', 'pageSize', 'search', 'sourceType', 'sort']],
  ReadUsers: ['/users', ['search', 'role', 'status', 'limit', 'cursor', 'projectId', 'sort']],
  SearchOperationsResults: ['/projects/{projectId}/operations/results', ['taskId', 'defectId', 'crewId', 'routeId', 'kind', 'canReview', 'from', 'to', 'search', 'limit', 'cursor']],
  searchRoutingInbox: ['/operations/routing-inbox', ['search', 'limit', 'cursor']],
  searchProjectAiCandidates: ['/projects/{projectId}/operations/ai-candidates', ['missionId', 'search', 'sourceStatus', 'decision', 'cursor', 'limit']],
  W12: ['/projects/{projectId}/ai-candidates', ['missionId', 'cursor', 'limit']],
  W40: ['/projects/{projectId}/assignees', ['routeId', 'role', 'cursor', 'limit', 'search', 'sort']],
  GetPortfolioOperationsSummary: ['/projects/operations/summary', ['projectIds', 'from', 'to']],
  ListPortfolioOperationsSchedule: ['/projects/operations/schedule', ['projectIds', 'from', 'to', 'limit', 'cursor']],
  ListPortfolioOperationsPriorities: ['/projects/operations/priorities', ['projectIds', 'limit', 'cursor']],
  ListProjectOperationsSchedule: ['/projects/{projectId}/operations/schedule', ['from', 'to', 'limit', 'cursor']],
  ListProjectOperationsPriorities: ['/projects/{projectId}/operations/priorities', ['limit', 'cursor']],
} as const satisfies {
  [O in Pm12Operation]: readonly [path: string, query: readonly (keyof Pm12Input<O> & string)[]]
}
