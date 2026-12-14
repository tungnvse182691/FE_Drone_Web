import type { ViewerRole } from './types'

export function roleBasePath(role?: ViewerRole | string | null): '/pm' | '/sup' | null {
  if (role === 'PROJECT_MANAGER') return '/pm'
  if (role === 'SUPERVISOR') return '/sup'
  return null
}

function buildQuery(path: string, params: Record<string, string | null | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === 'string' && value.trim()) {
      search.set(key, value.trim())
    }
  }
  const qs = search.toString()
  return qs ? `${path}?${qs}` : path
}

export interface TimelineRouteContext {
  role?: ViewerRole | string | null
  projectId: string
}

/**
 * RBAC-aware, URLSearchParams-safe deep link builders verified against src/App.tsx and target pages.
 * Never invents missing IDs; returns null if unauthorized or required ID is missing.
 */
export const timelineRoutes = {
  projectTimeline(ctx: TimelineRouteContext, opts?: { stage?: string | null; branch?: string | null }): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId) return null
    return buildQuery(`${base}/project-timeline`, {
      projectId: ctx.projectId,
      stage: opts?.stage || undefined,
      branch: opts?.branch || undefined,
    })
  },

  projectDetail(ctx: TimelineRouteContext): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId) return null
    return `${base}/projects/${encodeURIComponent(ctx.projectId)}`
  },

  alignment(
    ctx: TimelineRouteContext,
    refs?: { draftId?: string | null; roadSectionId?: string | null; routeVersionId?: string | null; segmentSetId?: string | null },
  ): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId) return null
    return buildQuery(`${base}/projects/${encodeURIComponent(ctx.projectId)}/alignment`, {
      draftId: refs?.draftId,
      roadSectionId: refs?.roadSectionId,
      routeVersionId: refs?.routeVersionId,
      segmentSetId: refs?.segmentSetId,
    })
  },

  surveyList(ctx: TimelineRouteContext): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId) return null
    return buildQuery(`${base}/surveys`, { projectId: ctx.projectId })
  },

  surveyPlan(ctx: TimelineRouteContext, planId?: string | null): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId || !planId) return null
    return buildQuery(`${base}/surveys`, {
      projectId: ctx.projectId,
      surveyRecordId: planId,
      surveyRecordKind: 'PLAN',
    })
  },

  surveyTask(ctx: TimelineRouteContext, taskId?: string | null): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId || !taskId) return null
    return buildQuery(`${base}/surveys`, {
      projectId: ctx.projectId,
      surveyRecordId: taskId,
      surveyRecordKind: 'TASK',
    })
  },

  surveyDataset(ctx: TimelineRouteContext, taskId?: string | null, datasetId?: string | null): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId || !taskId || !datasetId) return null
    return buildQuery(`${base}/surveys`, {
      projectId: ctx.projectId,
      surveyRecordId: taskId,
      surveyRecordKind: 'TASK',
      datasetId,
    })
  },

  aiProcessing(
    ctx: TimelineRouteContext,
    taskId?: string | null,
    refs?: { dataset?: string | null; work?: string | null; job?: string | null; det?: string | null },
  ): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !taskId) return null
    return buildQuery(`${base}/surveys/${encodeURIComponent(taskId)}`, {
      dataset: refs?.dataset,
      work: refs?.work,
      job: refs?.job,
      det: refs?.det,
    })
  },

  caseList(ctx: TimelineRouteContext): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId) return null
    const path = base === '/sup' ? '/sup/cases' : '/pm/ai-inbox'
    return buildQuery(path, { projectId: ctx.projectId })
  },

  caseDetail(ctx: TimelineRouteContext, caseId?: string | null): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId || !caseId) return null
    const path = base === '/sup' ? '/sup/cases' : '/pm/ai-inbox'
    return buildQuery(path, { projectId: ctx.projectId, caseId })
  },

  fieldObservationList(ctx: TimelineRouteContext): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId) return null
    return buildQuery(`${base}/ai-inbox`, { projectId: ctx.projectId, tab: 'field-observations' })
  },

  defectDetail(ctx: TimelineRouteContext, defectId?: string | null): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !defectId) return null
    return `${base}/ai-inbox/defects/${encodeURIComponent(defectId)}`
  },

  fieldTaskList(ctx: TimelineRouteContext): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId) return null
    return buildQuery(`${base}/field-tasks`, { projectId: ctx.projectId })
  },

  fieldTaskDetail(ctx: TimelineRouteContext, taskId?: string | null): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId || !taskId) return null
    return buildQuery(`${base}/field-tasks`, { projectId: ctx.projectId, taskId })
  },

  repairPackageList(ctx: TimelineRouteContext): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId) return null
    return buildQuery(`${base}/proposals`, { projectId: ctx.projectId })
  },

  repairPackageDetail(ctx: TimelineRouteContext, packageId?: string | null): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId || !packageId) return null
    return buildQuery(`${base}/proposals`, { projectId: ctx.projectId, repairPackageId: packageId })
  },

  fastTrack(ctx: TimelineRouteContext, defectId?: string | null): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId) return null
    return buildQuery(`${base}/fast-track`, {
      projectId: ctx.projectId,
      defectId: defectId || undefined,
    })
  },

  acceptanceList(ctx: TimelineRouteContext): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !ctx.projectId) return null
    return buildQuery(`${base}/acceptance`, { projectId: ctx.projectId })
  },

  acceptanceBatch(ctx: TimelineRouteContext, batchId?: string | null): string | null {
    const base = roleBasePath(ctx.role)
    if (!base || !batchId) return null
    return `${base}/acceptance/${encodeURIComponent(batchId)}`
  },
}
