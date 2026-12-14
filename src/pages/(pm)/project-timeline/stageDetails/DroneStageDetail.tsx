import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import {
  surveyStatusLabel,
  surveyTypeLabel,
  type SurveyRecord,
} from '../../../../api/services/surveyPlanningService'
import { surveyDatasetService } from '../../../../api/services/surveyDatasetService'
import { projectMembersQuery } from '../../../../api/services/projectQueries'
import type { TimelineItem } from '../../../../api/services/projectReportingService'
import { WorkflowBranch } from '../FlowConnector'
import { StatusBeacon, type BeaconTone } from '../StatusBeacon'
import { TimelineRecordLink } from '../TimelineRecordLink'
import { TimelineEventHistory } from '../TimelineEventHistory'
import { timelineRoutes, type TimelineRouteContext } from '../timelineRouteMap'
import { formatViDateTime, isSurveyPlanComplete } from '../timelineStatusAdapter'
import type { WireState } from '../types'

interface DroneStageDetailProps {
  ctx: TimelineRouteContext
  authEpoch: number
  actorId?: string
  plans?: SurveyRecord[]
  tasks?: SurveyRecord[]
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  expandedBranchId: string | null
  onToggleBranch: (taskId: string) => void
  auditEvents: TimelineItem[]
  auditLoading?: boolean
  navState?: Record<string, unknown>
}

function taskWireState(status: string): WireState {
  if (status === 'COMPLETED') return 'filled'
  if (status === 'SUPPLEMENT_REQUIRED' || status === 'REJECTED' || status === 'CANCELLED') return 'blocked'
  if (['IN_PROGRESS', 'NEW_ASSIGNED', 'REASSIGNED', 'ACCEPTED', 'SUBMITTED'].includes(status)) return 'moving'
  return 'idle'
}

function taskBeaconTone(status: string): BeaconTone {
  if (status === 'COMPLETED') return 'done'
  if (status === 'SUPPLEMENT_REQUIRED' || status === 'REJECTED' || status === 'CANCELLED') return 'blocked'
  if (['IN_PROGRESS', 'NEW_ASSIGNED', 'REASSIGNED', 'ACCEPTED', 'SUBMITTED'].includes(status)) return 'active'
  return 'idle'
}

function datasetVisual(status?: string | null): { tone: BeaconTone; label: string } {
  const upper = String(status || '').toUpperCase()
  if (upper === 'VERIFIED' || upper === 'PASSED') return { tone: 'done', label: 'Đã xác minh' }
  if (upper === 'FAILED' || upper === 'REJECTED') return { tone: 'blocked', label: 'Không đạt' }
  if (upper === 'SUPPLEMENT_REQUIRED') return { tone: 'blocked', label: 'Cần bổ sung' }
  if (upper === 'PENDING') return { tone: 'active', label: 'Chờ xác minh' }
  return { tone: 'unknown', label: 'Chưa xác minh' }
}

interface ExpandedTaskBodyProps {
  ctx: TimelineRouteContext
  authEpoch: number
  actorId?: string
  task: SurveyRecord
  operatorLabel: string
  auditEvents: TimelineItem[]
  auditLoading?: boolean
  navState?: Record<string, unknown>
}

/**
 * Section 14 (Bay Drone):
 * Merges submitted datasets inline inside the task panel (not a separate dropdown/flight block),
 * removes separate flight-schedule UI, and hides empty event history cleanly.
 */
const ExpandedTaskBody: React.FC<ExpandedTaskBodyProps> = ({
  ctx,
  authEpoch,
  actorId,
  task,
  operatorLabel,
  auditEvents,
  auditLoading,
  navState,
}) => {
  const datasetsQuery = useQuery({
    queryKey: ['timeline-task-datasets', authEpoch, actorId, ctx.role, ctx.projectId, task.id] as const,
    queryFn: () => surveyDatasetService.listDatasets(task.id, undefined, 25),
    staleTime: 60_000,
    retry: false,
  })

  const datasets = datasetsQuery.data?.items ?? []
  const datasetIds = new Set(datasets.map((d) => d.id))
  const relatedEvents = auditEvents.filter(
    (ev) => ev.source.id === task.id || datasetIds.has(ev.source.id),
  )

  return (
    <div className="pl-3 pt-2 pb-1 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[var(--text-secondary)]">
        <span>Người thực hiện: <strong className="text-[var(--foreground)] font-medium">{operatorLabel}</strong></span>
        <span>Trạng thái: <strong className="text-[var(--foreground)] font-medium">{surveyStatusLabel(task.status)}</strong></span>
        {task.dueAt && (
          <span>Hạn nộp: <strong className="font-mono tabular-nums text-[var(--foreground)] font-medium">{formatViDateTime(task.dueAt)}</strong></span>
        )}
      </div>

      {/* Inline submitted datasets (not a separate flight section) */}
      {datasetsQuery.isPending ? (
        <div className="h-8 rounded-lg bg-[var(--surface-muted)] animate-pulse" />
      ) : datasetsQuery.isError ? (
        <div className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-subtle)] px-3 py-2 text-[var(--danger)] flex items-center justify-between gap-2">
          <span>Không tải được dữ liệu khảo sát đã nộp.</span>
          <button
            type="button"
            onClick={() => void datasetsQuery.refetch()}
            className="rounded border border-[var(--danger-border)] bg-[var(--surface-raised)] px-2 py-0.5 font-semibold text-[var(--foreground)]"
          >
            Thử lại
          </button>
        </div>
      ) : datasets.length === 0 ? (
        <div className="text-[var(--text-muted)]">Chưa có dữ liệu nộp.</div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {datasets.map((ds) => {
            const vis = datasetVisual(ds.integrityStatus)
            const dsHref = timelineRoutes.surveyDataset(ctx, task.id, ds.id)
            return (
              <div key={ds.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <StatusBeacon tone={vis.tone} label={vis.label} size="sm" />
                  <TimelineRecordLink to={dsHref} state={navState} className="text-[13px]">
                    Dữ liệu khảo sát #{ds.versionNo}
                  </TimelineRecordLink>
                  <span className="text-[var(--text-secondary)]">· {vis.label}</span>
                </div>
                <span className="font-mono tabular-nums text-[11.5px] text-[var(--text-secondary)]">
                  {formatViDateTime(ds.submittedAt)}
                </span>
              </div>
            )
          })}
        </div>
      )}

      {/* Section 15: Only show event history if real events exist */}
      {!auditLoading && relatedEvents.length > 0 && (
        <div className="pt-1 border-t border-[var(--border-subtle)]">
          <TimelineEventHistory events={relatedEvents} />
        </div>
      )}
    </div>
  )
}

export const DroneStageDetail: React.FC<DroneStageDetailProps> = ({
  ctx,
  authEpoch,
  actorId,
  plans,
  tasks,
  loading,
  error,
  onRetry,
  expandedBranchId,
  onToggleBranch,
  auditEvents,
  auditLoading,
  navState,
}) => {
  const membersQuery = useQuery({
    ...projectMembersQuery([authEpoch, actorId, ctx.role ?? undefined], ctx.projectId, true),
    staleTime: 120_000,
  })

  const memberNameById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const m of membersQuery.data ?? []) {
      if (m.userId && m.displayName) map.set(m.userId, m.displayName)
    }
    return map
  }, [membersQuery.data])

  if (loading) {
    return (
      <div className="space-y-3" role="status">
        <div className="h-16 rounded-xl bg-[var(--surface-muted)] animate-pulse" />
        <div className="h-16 rounded-xl bg-[var(--surface-muted)] animate-pulse" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-subtle)] p-4 text-sm text-[var(--danger)] flex items-center justify-between gap-3" role="alert">
        <span>Không tải được danh sách kế hoạch và nhiệm vụ khảo sát từ máy chủ.</span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="shrink-0 rounded-lg border border-[var(--danger-border)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)]"
          >
            Thử lại
          </button>
        )}
      </div>
    )
  }

  const allPlans = plans ?? []
  const allTasks = tasks ?? []

  if (allPlans.length === 0 && allTasks.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 py-2">
        <span className="text-sm text-[var(--text-secondary)]">
          Chưa có đợt khảo sát Drone nào trong dự án.
        </span>
        <TimelineRecordLink to={timelineRoutes.surveyList(ctx)} state={navState} className="text-sm">
          Danh sách khảo sát
        </TimelineRecordLink>
      </div>
    )
  }

  const tasksByPlan = new Map<string, SurveyRecord[]>()
  const standaloneTasks: SurveyRecord[] = []
  for (const task of allTasks) {
    if (task.planId && allPlans.some((p) => p.id === task.planId)) {
      const bucket = tasksByPlan.get(task.planId)
      if (bucket) bucket.push(task)
      else tasksByPlan.set(task.planId, [task])
    } else {
      standaloneTasks.push(task)
    }
  }

  const renderTaskTree = (planTasks: SurveyRecord[]) => {
    const byId = new Map(planTasks.map((t) => [t.id, t]))
    const childrenByParent = new Map<string, SurveyRecord[]>()
    const rootTasks: SurveyRecord[] = []

    for (const t of planTasks) {
      const parentId =
        t.parentTaskId && byId.has(t.parentTaskId)
          ? t.parentTaskId
          : planTasks.find((p) => p.supplementTaskId === t.id)?.id
      if (parentId) {
        const list = childrenByParent.get(parentId)
        if (list) list.push(t)
        else childrenByParent.set(parentId, [t])
      } else {
        rootTasks.push(t)
      }
    }

    const renderBranch = (task: SurveyRecord, index: number, isSupplement: boolean): React.ReactNode => {
      const isExpanded = expandedBranchId === task.id
      const wire = taskWireState(task.status)
      const beacon = taskBeaconTone(task.status)
      const taskHref = timelineRoutes.surveyTask(ctx, task.id)
      const operatorLabel = task.operatorId
        ? memberNameById.get(task.operatorId) || `Operator ${task.operatorId.slice(0, 8)}`
        : 'Chưa phân công'
      const supplements = childrenByParent.get(task.id) ?? []

      return (
        <WorkflowBranch key={task.id} state={wire}>
          <div className="pt-task-row" data-expanded={isExpanded ? 'true' : 'false'}>
            <StatusBeacon tone={beacon} label={surveyStatusLabel(task.status)} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] leading-snug">
                <TimelineRecordLink to={taskHref} state={navState}>
                  {isSupplement
                    ? `Nhiệm vụ bổ sung ${String(index + 1).padStart(2, '0')}`
                    : `Nhiệm vụ khảo sát ${String(index + 1).padStart(2, '0')}`}
                </TimelineRecordLink>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px] text-[var(--text-secondary)]">
                <span>{operatorLabel}</span>
                <span>·</span>
                <span>{surveyStatusLabel(task.status)}</span>
              </div>
            </div>
            <button
              type="button"
              className="pt-disclosure-btn"
              aria-expanded={isExpanded}
              aria-controls={`pt-task-panel-${task.id}`}
              aria-label={isExpanded ? 'Thu gọn chi tiết nhiệm vụ' : 'Mở chi tiết nhiệm vụ'}
              onClick={() => onToggleBranch(task.id)}
            >
              <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <div id={`pt-task-panel-${task.id}`} hidden={!isExpanded}>
            {isExpanded && (
              <ExpandedTaskBody
                ctx={ctx}
                authEpoch={authEpoch}
                actorId={actorId}
                task={task}
                operatorLabel={operatorLabel}
                auditEvents={auditEvents}
                auditLoading={auditLoading}
                navState={navState}
              />
            )}
          </div>

          {supplements.length > 0 && (
            <div className="pt-branch-list mt-1.5">
              {supplements.map((sup, supIdx) => renderBranch(sup, supIdx, true))}
            </div>
          )}
        </WorkflowBranch>
      )
    }

    return (
      <div className="pt-branch-list mt-2.5">
        {rootTasks.map((t, idx) => renderBranch(t, idx, false))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {allPlans.map((plan, planIdx) => {
        const planTasks = tasksByPlan.get(plan.id) ?? []
        const completed = isSurveyPlanComplete(plan, planTasks)
        const hasBlocked = planTasks.some((t) => t.status === 'SUPPLEMENT_REQUIRED' || t.status === 'REJECTED')
        const planBeacon: BeaconTone = hasBlocked ? 'blocked' : completed ? 'done' : 'active'
        const planHref = timelineRoutes.surveyPlan(ctx, plan.id)

        return (
          <section key={plan.id} className="pt-section">
            <div className="flex items-center gap-2.5">
              <StatusBeacon
                tone={planBeacon}
                label={completed ? 'Hoàn thành' : surveyStatusLabel(plan.status)}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <h3 className="text-[14.5px] leading-snug">
                  <TimelineRecordLink to={planHref} state={navState}>
                    Đợt khảo sát {String(planIdx + 1).padStart(2, '0')} · {surveyTypeLabel(plan.surveyType)}
                  </TimelineRecordLink>
                </h3>
                <div className="text-xs text-[var(--text-secondary)]">
                  {planTasks.length} nhiệm vụ
                </div>
              </div>
            </div>

            {planTasks.length > 0 ? (
              renderTaskTree(planTasks)
            ) : (
              <p className="mt-2 text-xs text-[var(--text-secondary)] pl-5">
                Chưa phát sinh nhiệm vụ bay.
              </p>
            )}
          </section>
        )
      })}

      {standaloneTasks.length > 0 && (
        <section className="pt-section">
          <h3 className="text-[14px] font-semibold text-[var(--foreground)]">
            Nhiệm vụ khảo sát độc lập
          </h3>
          {renderTaskTree(standaloneTasks)}
        </section>
      )}
    </div>
  )
}
