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

function datasetVisual(status?: string | null): { tone: BeaconTone; wire: WireState; label: string } {
  const upper = String(status || '').toUpperCase()
  if (upper === 'VERIFIED' || upper === 'PASSED') return { tone: 'done', wire: 'filled', label: 'Đã xác minh' }
  if (upper === 'FAILED' || upper === 'REJECTED') return { tone: 'blocked', wire: 'blocked', label: 'Không đạt' }
  if (upper === 'SUPPLEMENT_REQUIRED') return { tone: 'blocked', wire: 'blocked', label: 'Cần bổ sung' }
  if (upper === 'PENDING') return { tone: 'active', wire: 'moving', label: 'Chờ xác minh' }
  return { tone: 'unknown', wire: 'idle', label: 'Chưa xác minh' }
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
    <div className="pl-3 pt-2.5 pb-1 space-y-3">
      {/* Compact real task metadata */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs">
        <div>
          <span className="text-[11px] text-[var(--text-muted)] block">Người thực hiện</span>
          <span className="font-medium text-[var(--foreground)]">{operatorLabel}</span>
        </div>
        <div>
          <span className="text-[11px] text-[var(--text-muted)] block">Hạn nộp</span>
          <span className="font-mono tabular-nums text-[var(--foreground)]">{formatViDateTime(task.dueAt)}</span>
        </div>
        <div>
          <span className="text-[11px] text-[var(--text-muted)] block">Lịch bay</span>
          <span className="font-mono tabular-nums text-[var(--foreground)]">{formatViDateTime(task.plannedAt)}</span>
        </div>
      </div>

      {/* Datasets for this task */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Bộ dữ liệu ({datasetsQuery.isSuccess ? datasets.length : '—'})
        </div>
        {datasetsQuery.isPending ? (
          <div className="h-10 rounded-lg bg-[var(--surface-muted)] animate-pulse" />
        ) : datasetsQuery.isError ? (
          <div className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-subtle)] px-3 py-2 text-xs text-[var(--danger)] flex items-center justify-between gap-2">
            <span>Không tải được danh sách dataset.</span>
            <button
              type="button"
              onClick={() => void datasetsQuery.refetch()}
              className="rounded border border-[var(--danger-border)] bg-[var(--surface-raised)] px-2 py-0.5 font-semibold text-[var(--foreground)]"
            >
              Thử lại
            </button>
          </div>
        ) : datasets.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">Chưa có bộ dữ liệu nộp cho nhiệm vụ này.</p>
        ) : (
          <div className="pt-branch-list">
            {datasets.map((ds) => {
              const vis = datasetVisual(ds.integrityStatus)
              const dsHref = timelineRoutes.surveyDataset(ctx, task.id, ds.id)
              return (
                <WorkflowBranch key={ds.id} state={vis.wire}>
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2.5 flex items-center justify-between gap-3 hover:border-[var(--accent-border)] transition-colors">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <StatusBeacon tone={vis.tone} label={vis.label} size="sm" />
                      <div className="min-w-0">
                        <div className="text-[13px]">
                          <TimelineRecordLink to={dsHref} state={navState}>
                            Dataset phiên bản #{ds.versionNo}
                          </TimelineRecordLink>
                        </div>
                        <div className="text-[11.5px] text-[var(--text-secondary)] font-mono tabular-nums">
                          {formatViDateTime(ds.submittedAt)}
                        </div>
                      </div>
                    </div>
                  </div>
                </WorkflowBranch>
              )
            })}
          </div>
        )}
      </div>

      {/* Collapsible event history for this task */}
      <details className="pt-details-disclosure">
        <summary className="pt-details-summary">
          <span>
            Lịch sử sự kiện nhiệm vụ
            {!auditLoading && ` (${relatedEvents.length})`}
          </span>
          <ChevronDown size={14} className="pt-details-chevron" aria-hidden="true" />
        </summary>
        <div className="px-3.5 pb-3 pt-1">
          <TimelineEventHistory
            events={relatedEvents}
            loading={auditLoading}
            emptyText="Chưa có sự kiện chi tiết của nhiệm vụ trong nguồn lịch sử."
          />
        </div>
      </details>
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
        <div className="h-20 rounded-xl bg-[var(--surface-muted)] animate-pulse" />
        <div className="h-20 rounded-xl bg-[var(--surface-muted)] animate-pulse" />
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
      <div className="pt-primary-card flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-[var(--text-secondary)]">
          Chưa có kế hoạch hoặc nhiệm vụ khảo sát Drone nào trong dự án.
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
                    ? `Nhánh bổ sung · ${task.id.slice(0, 8)}`
                    : `Nhiệm vụ khảo sát ${String(index + 1).padStart(2, '0')} · ${task.id.slice(0, 8)}`}
                </TimelineRecordLink>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px] text-[var(--text-secondary)]">
                <span>{operatorLabel}</span>
                {task.dueAt && (
                  <>
                    <span>·</span>
                    <span className="font-mono tabular-nums">Hạn {formatViDateTime(task.dueAt)}</span>
                  </>
                )}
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
            <div className="pt-branch-list mt-2">
              {supplements.map((sup, supIdx) => renderBranch(sup, supIdx, true))}
            </div>
          )}
        </WorkflowBranch>
      )
    }

    return (
      <div className="pt-branch-list mt-3">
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
        const scheduleSpan =
          plan.firstPlannedAt && plan.lastPlannedAt && plan.firstPlannedAt !== plan.lastPlannedAt
            ? `${formatViDateTime(plan.firstPlannedAt)} → ${formatViDateTime(plan.lastPlannedAt)}`
            : formatViDateTime(plan.plannedAt || plan.firstPlannedAt)

        return (
          <section key={plan.id} className="pt-primary-card">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <StatusBeacon
                  tone={planBeacon}
                  label={completed ? 'Hoàn thành' : surveyStatusLabel(plan.status)}
                  size="md"
                  className="mt-1"
                />
                <div className="min-w-0">
                  <h3 className="text-[15px] leading-snug">
                    <TimelineRecordLink to={planHref} state={navState}>
                      Đợt khảo sát {String(planIdx + 1).padStart(2, '0')} · {surveyTypeLabel(plan.surveyType)}
                    </TimelineRecordLink>
                  </h3>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[var(--text-secondary)]">
                    <span className="font-mono tabular-nums">{scheduleSpan}</span>
                    <span>·</span>
                    <span>{planTasks.length} nhiệm vụ</span>
                  </div>
                </div>
              </div>
            </div>

            {planTasks.length > 0 ? (
              renderTaskTree(planTasks)
            ) : (
              <p className="mt-2.5 text-xs text-[var(--text-secondary)] pl-5">
                Chưa phát sinh nhiệm vụ bay cho đợt này.
              </p>
            )}
          </section>
        )
      })}

      {standaloneTasks.length > 0 && (
        <section className="pt-primary-card">
          <h3 className="text-[14px] font-semibold text-[var(--foreground)]">
            Nhiệm vụ khảo sát độc lập
          </h3>
          {renderTaskTree(standaloneTasks)}
        </section>
      )}
    </div>
  )
}
