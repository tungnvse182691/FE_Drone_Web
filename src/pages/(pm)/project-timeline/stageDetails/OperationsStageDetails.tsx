import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import type { HubProject } from '../../../../types/domain'
import { surveyDatasetService } from '../../../../api/services/surveyDatasetService'
import { triageService } from '../../../../api/services/triageService'
import { repairWorkflowService, type RepairItem } from '../../../../api/services/repairWorkflowService'
import { repairPackageRowsQuery } from '../../../../api/services/proposalReadModel'
import {
  fieldObservationService,
  FIELD_OBSERVATION_STATE_LABEL,
} from '../../../../api/services/fieldObservationService'
import { fieldTaskService, fieldTaskStatusLabel } from '../../../../api/services/fieldTaskService'
import { WorkflowBranch } from '../FlowConnector'
import { StatusBeacon, type BeaconTone } from '../StatusBeacon'
import { TimelineRecordLink } from '../TimelineRecordLink'
import { timelineRoutes, type TimelineRouteContext } from '../timelineRouteMap'
import { formatViDateTime } from '../timelineStatusAdapter'
import type { WireState } from '../types'

interface OperationsStageProps {
  ctx: TimelineRouteContext
  authEpoch: number
  actorId?: string
  project: HubProject
  expandedBranchId: string | null
  onToggleBranch: (id: string) => void
  navState?: Record<string, unknown>
}

function repairItemVisual(state: string): { wire: WireState; tone: BeaconTone } {
  const s = state.toLowerCase()
  if (s === 'confirmed' || s === 'completed' || s === 'passed') return { wire: 'filled', tone: 'done' }
  if (s === 'correctionrequired' || s === 'correction_required' || s === 'rejected' || s === 'cancelled') {
    return { wire: 'blocked', tone: 'blocked' }
  }
  if (['assigned', 'inprogress', 'in_progress', 'submitted', 'reviewed', 'approved', 'proposed'].includes(s)) {
    return { wire: 'moving', tone: 'active' }
  }
  return { wire: 'idle', tone: 'idle' }
}

function repairItemStateVi(state: string): string {
  const map: Record<string, string> = {
    Draft: 'Bản nháp',
    Proposed: 'Đã đề xuất · Chờ Giám sát duyệt',
    Approved: 'Giám sát đã duyệt',
    Assigned: 'Đã giao thi công',
    InProgress: 'Đang thi công sửa chữa',
    Submitted: 'Đã nộp kết quả sửa chữa',
    Reviewed: 'PM đã kiểm tra · Chờ Giám sát xác nhận',
    CorrectionRequired: 'Yêu cầu sửa lại / bổ sung',
    Confirmed: 'Đã nghiệm thu hoàn tất',
    Cancelled: 'Đã hủy',
    Rejected: 'Bị từ chối',
  }
  return map[state] || state
}

function repairModeVi(mode: string): string {
  if (mode === 'FastTrack') return 'Fast Track'
  if (mode === 'Normal') return 'Normal'
  return mode
}

/* ==========================================================================
   04. PHÂN TÍCH VÀ THẨM ĐỊNH
   ========================================================================== */
export const AnalysisStageDetail: React.FC<OperationsStageProps> = ({
  ctx,
  authEpoch,
  actorId,
  project,
  navState,
}) => {
  const actorScope = `${authEpoch}:${actorId}:${ctx.role}`

  const jobsQuery = useQuery({
    queryKey: ['timeline-ai-jobs', actorScope, project.id] as const,
    queryFn: () => surveyDatasetService.jobs(project.id),
    staleTime: 60_000,
    retry: false,
  })

  const casesQuery = useQuery({
    queryKey: ['timeline-cases', actorScope, project.id] as const,
    queryFn: ({ signal }) =>
      triageService.getCases(
        { projectId: project.id, status: 'ALL' },
        signal,
        [{ id: project.id, name: project.name, code: project.code }],
        false,
      ),
    staleTime: 60_000,
    retry: false,
  })

  const defectsQuery = useQuery({
    queryKey: ['timeline-defects', actorScope, project.id] as const,
    queryFn: ({ signal }) => repairWorkflowService.defects(project.id, signal),
    staleTime: 60_000,
    retry: false,
  })

  const obsQuery = useQuery({
    queryKey: ['timeline-field-observations', actorScope, project.id] as const,
    queryFn: ({ signal }) => fieldObservationService.list(project.id, { limit: 50 }, signal),
    staleTime: 60_000,
    retry: false,
  })

  const jobs = jobsQuery.data ?? []
  const cases = casesQuery.data ?? []
  const defects = defectsQuery.data ?? []
  const observations = obsQuery.data?.items ?? []

  return (
    <div className="space-y-3.5">
      {/* Primary Quick Entry */}
      <div className="pt-primary-card flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <TimelineRecordLink to={timelineRoutes.caseList(ctx)} state={navState}>
            Hồ sơ phản ánh ({casesQuery.isSuccess ? cases.length : '—'})
          </TimelineRecordLink>
          <TimelineRecordLink to={timelineRoutes.surveyList(ctx)} state={navState}>
            Lượt xử lý AI ({jobsQuery.isSuccess ? jobs.length : '—'})
          </TimelineRecordLink>
        </div>
        <TimelineRecordLink to={timelineRoutes.fieldObservationList(ctx)} state={navState} className="text-xs">
          Phát hiện hiện trường ({obsQuery.isSuccess ? observations.length : '—'})
        </TimelineRecordLink>
      </div>

      {/* Collapsible Group: Defects */}
      <details className="pt-details-disclosure" open={defects.length > 0}>
        <summary className="pt-details-summary">
          <span>Khiếm khuyết đã ghi nhận ({defectsQuery.isSuccess ? defects.length : '—'})</span>
          <ChevronDown size={15} className="pt-details-chevron" aria-hidden="true" />
        </summary>
        <div className="px-3.5 pb-3 pt-1">
          {defectsQuery.isPending ? (
            <div className="h-10 rounded-lg bg-[var(--surface-muted)] animate-pulse" />
          ) : defectsQuery.isError ? (
            <div className="text-xs text-[var(--danger)] flex items-center justify-between gap-2 py-1">
              <span>Chưa tải được danh sách khiếm khuyết.</span>
              <button type="button" onClick={() => void defectsQuery.refetch()} className="rounded border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-0.5 font-semibold text-[var(--foreground)]">Thử lại</button>
            </div>
          ) : defects.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-1">Chưa có khiếm khuyết nào được ghi nhận.</p>
          ) : (
            <div className="pt-branch-list">
              {defects.slice(0, 15).map((defect) => {
                const defectHref = timelineRoutes.defectDetail(ctx, defect.id)
                const st = String(defect.status || '').toUpperCase()
                const tone: BeaconTone =
                  st === 'CLOSED' || st === 'RESOLVED' || st === 'REPAIRED'
                    ? 'done'
                    : st === 'REJECTED'
                      ? 'blocked'
                      : 'active'
                const wire: WireState = tone === 'done' ? 'filled' : tone === 'blocked' ? 'blocked' : 'moving'
                return (
                  <WorkflowBranch key={defect.id} state={wire}>
                    <div className="pt-task-row">
                      <StatusBeacon tone={tone} label={defect.status || 'Đang xử lý'} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px]">
                          <TimelineRecordLink to={defectHref} state={navState}>
                            Khiếm khuyết #{defect.id.slice(0, 8)}
                            {defect.defectTypeCode ? ` · ${defect.defectTypeCode}` : ''}
                          </TimelineRecordLink>
                        </div>
                        {defect.severity && (
                          <div className="text-[11.5px] text-[var(--text-secondary)]">Mức độ {defect.severity}</div>
                        )}
                      </div>
                    </div>
                  </WorkflowBranch>
                )
              })}
            </div>
          )}
        </div>
      </details>

      {/* Collapsible Group: Reporter Cases */}
      <details className="pt-details-disclosure" open={cases.length > 0 && defects.length === 0}>
        <summary className="pt-details-summary">
          <span>Hồ sơ phản ánh ({casesQuery.isSuccess ? cases.length : '—'})</span>
          <ChevronDown size={15} className="pt-details-chevron" aria-hidden="true" />
        </summary>
        <div className="px-3.5 pb-3 pt-1">
          {casesQuery.isPending ? (
            <div className="h-10 rounded-lg bg-[var(--surface-muted)] animate-pulse" />
          ) : casesQuery.isError ? (
            <div className="text-xs text-[var(--danger)] flex items-center justify-between gap-2 py-1">
              <span>Chưa tải được hồ sơ phản ánh.</span>
              <button type="button" onClick={() => void casesQuery.refetch()} className="rounded border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-0.5 font-semibold text-[var(--foreground)]">Thử lại</button>
            </div>
          ) : cases.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-1">Chưa có phản ánh hiện trường nào.</p>
          ) : (
            <div className="pt-branch-list">
              {cases.slice(0, 12).map((item) => {
                const st = String(item.status || '').toUpperCase()
                const tone: BeaconTone =
                  st === 'VERIFIED' || st === 'MERGED'
                    ? 'done'
                    : st === 'REJECTED' || st === 'AWAITING_EVIDENCE'
                      ? 'blocked'
                      : 'active'
                const wire: WireState = tone === 'done' ? 'filled' : tone === 'blocked' ? 'blocked' : 'moving'
                const caseHref = timelineRoutes.caseDetail(ctx, item.id)
                return (
                  <WorkflowBranch key={item.id} state={wire}>
                    <div className="pt-task-row">
                      <StatusBeacon tone={tone} label={item.status_label || item.status} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px]">
                          <TimelineRecordLink to={caseHref} state={navState}>
                            {item.code || `Hồ sơ ${item.id.slice(0, 8)}`}
                            {item.defect_title ? ` · ${item.defect_title}` : ''}
                          </TimelineRecordLink>
                        </div>
                        <div className="text-[11.5px] text-[var(--text-secondary)] font-mono tabular-nums">
                          {formatViDateTime(item.created_at)}
                        </div>
                      </div>
                    </div>
                  </WorkflowBranch>
                )
              })}
            </div>
          )}
        </div>
      </details>

      {/* Collapsible Group: AI Jobs */}
      <details className="pt-details-disclosure">
        <summary className="pt-details-summary">
          <span>Lượt xử lý AI ({jobsQuery.isSuccess ? jobs.length : '—'})</span>
          <ChevronDown size={15} className="pt-details-chevron" aria-hidden="true" />
        </summary>
        <div className="px-3.5 pb-3 pt-1">
          {jobsQuery.isPending ? (
            <div className="h-10 rounded-lg bg-[var(--surface-muted)] animate-pulse" />
          ) : jobsQuery.isError ? (
            <div className="text-xs text-[var(--danger)] flex items-center justify-between gap-2 py-1">
              <span>Chưa tải được lượt xử lý AI.</span>
              <button type="button" onClick={() => void jobsQuery.refetch()} className="rounded border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-0.5 font-semibold text-[var(--foreground)]">Thử lại</button>
            </div>
          ) : jobs.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-1">Chưa có lượt xử lý AI nào.</p>
          ) : (
            <div className="pt-branch-list">
              {jobs.slice(0, 12).map((job, idx) => {
                const st = String(job.status || '').toUpperCase()
                const tone: BeaconTone =
                  st === 'SUCCEEDED' || st === 'COMPLETED'
                    ? 'done'
                    : st === 'FAILED' || st === 'CANCELLED'
                      ? 'blocked'
                      : 'active'
                const wire: WireState = tone === 'done' ? 'filled' : tone === 'blocked' ? 'blocked' : 'moving'
                const label = st === 'SUCCEEDED' ? 'AI đã xử lý xong · Chờ PM thẩm định' : job.status
                return (
                  <WorkflowBranch key={job.id} state={wire}>
                    <div className="pt-task-row">
                      <StatusBeacon tone={tone} label={label} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-[var(--foreground)]">
                          Lượt phân tích AI {String(idx + 1).padStart(2, '0')}
                          {job.jobType ? ` · ${job.jobType}` : ''}
                        </div>
                        <div className="text-[11.5px] text-[var(--text-secondary)]">{label}</div>
                      </div>
                    </div>
                  </WorkflowBranch>
                )
              })}
            </div>
          )}
        </div>
      </details>

      {/* Collapsible Group: Field Observations */}
      <details className="pt-details-disclosure">
        <summary className="pt-details-summary">
          <span>Phát hiện hiện trường từ Crew ({obsQuery.isSuccess ? observations.length : '—'})</span>
          <ChevronDown size={15} className="pt-details-chevron" aria-hidden="true" />
        </summary>
        <div className="px-3.5 pb-3 pt-1">
          {obsQuery.isPending ? (
            <div className="h-10 rounded-lg bg-[var(--surface-muted)] animate-pulse" />
          ) : obsQuery.isError ? (
            <div className="text-xs text-[var(--danger)] flex items-center justify-between gap-2 py-1">
              <span>Chưa tải được phát hiện hiện trường.</span>
              <button type="button" onClick={() => void obsQuery.refetch()} className="rounded border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-0.5 font-semibold text-[var(--foreground)]">Thử lại</button>
            </div>
          ) : observations.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-1">Chưa có hồ sơ phát hiện hiện trường nào.</p>
          ) : (
            <div className="pt-branch-list">
              {observations.slice(0, 12).map((obs) => {
                const tone: BeaconTone =
                  obs.state === 'KEEP_NEW' || obs.state === 'LINK_EXISTING'
                    ? 'done'
                    : obs.state === 'SUPPLEMENT_REQUIRED' || obs.state === 'REJECTED'
                      ? 'blocked'
                      : 'active'
                const wire: WireState = tone === 'done' ? 'filled' : tone === 'blocked' ? 'blocked' : 'moving'
                const obsHref = obs.defectId
                  ? timelineRoutes.defectDetail(ctx, obs.defectId)
                  : timelineRoutes.fieldObservationList(ctx)
                return (
                  <WorkflowBranch key={obs.id} state={wire}>
                    <div className="pt-task-row">
                      <StatusBeacon tone={tone} label={FIELD_OBSERVATION_STATE_LABEL[obs.state] || obs.state} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px]">
                          <TimelineRecordLink to={obsHref} state={navState}>
                            Phát hiện #{obs.id.slice(0, 8)}
                            {obs.defectTypeCode ? ` · ${obs.defectTypeCode}` : ''}
                          </TimelineRecordLink>
                        </div>
                        <div className="text-[11.5px] text-[var(--text-secondary)] font-mono tabular-nums">
                          {formatViDateTime(obs.observedAt || obs.createdAt)}
                        </div>
                      </div>
                    </div>
                  </WorkflowBranch>
                )
              })}
            </div>
          )}
        </div>
      </details>
    </div>
  )
}

/* ==========================================================================
   05. ĐIỀU PHỐI VÀ SỬA CHỮA
   ========================================================================== */
export const RepairStageDetail: React.FC<OperationsStageProps> = ({
  ctx,
  authEpoch,
  actorId,
  project,
  expandedBranchId,
  onToggleBranch,
  navState,
}) => {
  const actorScope = `${authEpoch}:${actorId}:${ctx.role}`
  const singleProject = React.useMemo(() => [{ id: project.id, name: project.name }], [project.id, project.name])

  const packagesQuery = useQuery({
    ...repairPackageRowsQuery(actorScope, project.id, singleProject),
    staleTime: 60_000,
    retry: false,
  })

  const fieldTasksQuery = useQuery({
    queryKey: ['timeline-field-tasks', actorScope, project.id] as const,
    queryFn: ({ signal }) => fieldTaskService.getTaskPage(project, {}, signal),
    staleTime: 60_000,
    retry: false,
  })

  const packageRows = packagesQuery.data ?? []
  const fieldTasks = fieldTasksQuery.data?.items ?? []

  return (
    <div className="space-y-4">
      <div className="pt-primary-card flex flex-wrap items-center justify-between gap-3">
        <TimelineRecordLink to={timelineRoutes.repairPackageList(ctx)} state={navState} className="text-sm">
          Gói sửa chữa ({packagesQuery.isSuccess ? packageRows.length : '—'})
        </TimelineRecordLink>
        <TimelineRecordLink to={timelineRoutes.fieldTaskList(ctx)} state={navState} className="text-xs">
          Nhiệm vụ đo đạc FIELD ({fieldTasksQuery.isSuccess ? fieldTasks.length : '—'})
        </TimelineRecordLink>
      </div>

      {/* Repair Packages */}
      {packagesQuery.isPending ? (
        <div className="h-14 rounded-xl bg-[var(--surface-muted)] animate-pulse" />
      ) : packagesQuery.isError ? (
        <div className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-subtle)] px-3.5 py-2.5 text-xs text-[var(--danger)] flex items-center justify-between gap-2">
          <span>Không tải được danh sách gói sửa chữa.</span>
          <button type="button" onClick={() => void packagesQuery.refetch()} className="rounded border border-[var(--danger-border)] bg-[var(--surface-raised)] px-2 py-0.5 font-semibold text-[var(--foreground)]">Thử lại</button>
        </div>
      ) : packageRows.length === 0 ? (
        <p className="text-xs text-[var(--text-secondary)]">
          Chưa phát sinh gói sửa chữa cho dự án này.
        </p>
      ) : (
        <div className="space-y-2.5">
          {packageRows.map(({ pkg, items }) => {
            const isExpanded = expandedBranchId === pkg.id
            const pkgHref = timelineRoutes.repairPackageDetail(ctx, pkg.id)
            const hasBlocked = items.some((i) => i.state === 'CorrectionRequired' || i.state === 'Rejected')
            const allDone = items.length > 0 && items.every((i) => i.state === 'Confirmed')
            const pkgTone: BeaconTone = hasBlocked ? 'blocked' : allDone ? 'done' : 'active'

            return (
              <div key={pkg.id} className="pt-primary-card">
                <div className="flex items-center gap-3">
                  <StatusBeacon
                    tone={pkgTone}
                    label={allDone ? 'Đã hoàn tất' : hasBlocked ? 'Có hạng mục cần sửa lại' : 'Đang triển khai'}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[14.5px]">
                      <TimelineRecordLink to={pkgHref} state={navState}>
                        Gói sửa chữa #{pkg.id.slice(0, 8)}
                      </TimelineRecordLink>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {items.length} hạng mục
                    </div>
                  </div>
                  <button
                    type="button"
                    className="pt-disclosure-btn"
                    aria-expanded={isExpanded}
                    aria-controls={`pt-pkg-${pkg.id}`}
                    aria-label={isExpanded ? 'Thu gọn hạng mục sửa chữa' : 'Mở hạng mục sửa chữa'}
                    onClick={() => onToggleBranch(pkg.id)}
                  >
                    <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>

                <div id={`pt-pkg-${pkg.id}`} hidden={!isExpanded}>
                  {isExpanded && (
                    <div className="pt-branch-list mt-3">
                      {items.map((item) => {
                        const vis = repairItemVisual(item.state)
                        const itemHref =
                          item.mode === 'FastTrack'
                            ? timelineRoutes.fastTrack(ctx, item.defectId)
                            : timelineRoutes.defectDetail(ctx, item.defectId)
                        return (
                          <WorkflowBranch key={item.id} state={vis.wire}>
                            <div className="pt-task-row">
                              <StatusBeacon tone={vis.tone} label={repairItemStateVi(item.state)} size="sm" />
                              <div className="min-w-0 flex-1">
                                <div className="text-[13px]">
                                  <TimelineRecordLink to={itemHref} state={navState}>
                                    Hạng mục #{item.id.slice(0, 8)} · {repairModeVi(item.mode)}
                                  </TimelineRecordLink>
                                </div>
                              </div>
                            </div>
                          </WorkflowBranch>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Collapsible Field Measurement Tasks */}
      <details className="pt-details-disclosure">
        <summary className="pt-details-summary">
          <span>Công việc đo đạc hiện trường ({fieldTasksQuery.isSuccess ? fieldTasks.length : '—'})</span>
          <ChevronDown size={15} className="pt-details-chevron" aria-hidden="true" />
        </summary>
        <div className="px-3.5 pb-3 pt-1">
          {fieldTasksQuery.isPending ? (
            <div className="h-10 rounded-lg bg-[var(--surface-muted)] animate-pulse" />
          ) : fieldTasksQuery.isError ? (
            <div className="text-xs text-[var(--danger)] flex items-center justify-between gap-2 py-1">
              <span>Không tải được nhiệm vụ đo đạc.</span>
              <button type="button" onClick={() => void fieldTasksQuery.refetch()} className="rounded border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-0.5 font-semibold text-[var(--foreground)]">Thử lại</button>
            </div>
          ) : fieldTasks.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-1">Chưa có nhiệm vụ đo đạc hiện trường.</p>
          ) : (
            <div className="pt-branch-list">
              {fieldTasks.slice(0, 12).map((task) => {
                const st = String(task.status || '').toUpperCase()
                const tone: BeaconTone =
                  st === 'COMPLETED' || st === 'VERIFIED' || st === 'APPROVED'
                    ? 'done'
                    : st === 'REJECTED' || st === 'SUPPLEMENT_REQUIRED' || st === 'CANCELLED'
                      ? 'blocked'
                      : 'active'
                const wire: WireState = tone === 'done' ? 'filled' : tone === 'blocked' ? 'blocked' : 'moving'
                const taskHref = timelineRoutes.fieldTaskDetail(ctx, task.id)
                return (
                  <WorkflowBranch key={task.id} state={wire}>
                    <div className="pt-task-row">
                      <StatusBeacon tone={tone} label={fieldTaskStatusLabel(task.status)} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px]">
                          <TimelineRecordLink to={taskHref} state={navState}>
                            {task.code || `Đo đạc #${task.id.slice(0, 8)}`}
                          </TimelineRecordLink>
                        </div>
                        <div className="text-[11.5px] text-[var(--text-secondary)] flex flex-wrap gap-x-2">
                          {task.technician_name && <span>{task.technician_name}</span>}
                          {task.due_at && <span className="font-mono tabular-nums">· Hạn {formatViDateTime(task.due_at)}</span>}
                        </div>
                      </div>
                    </div>
                  </WorkflowBranch>
                )
              })}
            </div>
          )}
        </div>
      </details>
    </div>
  )
}

/* ==========================================================================
   06. NGHIỆM THU
   ========================================================================== */
const AcceptanceItemHistory: React.FC<{
  authEpoch: number
  actorId?: string
  role?: string | null
  projectId: string
  packageId: string
  item: RepairItem
}> = ({ authEpoch, actorId, role, projectId, packageId, item }) => {
  const historyQuery = useQuery({
    queryKey: ['timeline-repair-item-history', authEpoch, actorId, role, projectId, packageId, item.id] as const,
    queryFn: ({ signal }) => repairWorkflowService.history(projectId, packageId, item.id, signal),
    staleTime: 60_000,
    retry: false,
  })

  if (historyQuery.isPending) {
    return <div className="h-10 rounded-lg bg-[var(--surface-muted)] animate-pulse mt-2" />
  }
  if (historyQuery.isError) {
    return (
      <div className="mt-2 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-subtle)] px-3 py-2 text-xs text-[var(--danger)] flex items-center justify-between gap-2">
        <span>Chưa tải được lịch sử đánh giá nghiệm thu.</span>
        <button type="button" onClick={() => void historyQuery.refetch()} className="rounded border border-[var(--danger-border)] bg-[var(--surface-raised)] px-2 py-0.5 font-semibold text-[var(--foreground)]">Thử lại</button>
      </div>
    )
  }

  const decisions = historyQuery.data?.decisions ?? []
  const attempts = historyQuery.data?.attempts ?? []

  return (
    <div className="mt-2 pl-3 space-y-2 text-xs">
      {attempts.length > 0 && (
        <div className="text-[var(--text-secondary)]">
          Số lần nộp thi công: <strong className="font-mono text-[var(--foreground)]">{attempts.length}</strong>
        </div>
      )}
      {decisions.length === 0 ? (
        <p className="text-[var(--text-secondary)]">Chưa có quyết định kiểm tra/nghiệm thu ghi nhận.</p>
      ) : (
        <div className="space-y-1.5">
          {decisions.map((d) => (
            <div key={d.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[var(--foreground)]">
                  {d.role} · {d.result}
                </span>
                <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                  {formatViDateTime(d.at)}
                </span>
              </div>
              {d.reason && <p className="mt-0.5 text-[var(--text-secondary)]">{d.reason}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export const AcceptanceStageDetail: React.FC<OperationsStageProps> = ({
  ctx,
  authEpoch,
  actorId,
  project,
  expandedBranchId,
  onToggleBranch,
  navState,
}) => {
  const actorScope = `${authEpoch}:${actorId}:${ctx.role}`
  const singleProject = React.useMemo(() => [{ id: project.id, name: project.name }], [project.id, project.name])

  const packagesQuery = useQuery({
    ...repairPackageRowsQuery(actorScope, project.id, singleProject),
    staleTime: 60_000,
    retry: false,
  })

  const packageRows = packagesQuery.data ?? []

  if (packagesQuery.isPending) {
    return <div className="h-20 rounded-xl bg-[var(--surface-muted)] animate-pulse" role="status" />
  }

  if (packagesQuery.isError) {
    return (
      <div className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-subtle)] p-4 text-sm text-[var(--danger)] flex items-center justify-between gap-2" role="alert">
        <span>Không tải được danh sách gói nghiệm thu từ máy chủ.</span>
        <button type="button" onClick={() => void packagesQuery.refetch()} className="rounded-lg border border-[var(--danger-border)] bg-[var(--surface-raised)] px-3 py-1 text-xs font-semibold text-[var(--foreground)]">
          Thử lại
        </button>
      </div>
    )
  }

  if (packageRows.length === 0) {
    return (
      <div className="pt-primary-card flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-[var(--text-secondary)]">
          Chưa có gói sửa chữa nào chuyển sang bước nghiệm thu.
        </span>
        <TimelineRecordLink to={timelineRoutes.acceptanceList(ctx)} state={navState} className="text-sm">
          Danh sách nghiệm thu
        </TimelineRecordLink>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {packageRows.map(({ pkg, items }) => {
        const confirmed = items.filter((i) => i.state === 'Confirmed').length
        const rework = items.filter((i) => i.state === 'CorrectionRequired').length
        const batchTone: BeaconTone = rework > 0 ? 'blocked' : confirmed === items.length && items.length > 0 ? 'done' : 'active'
        const batchHref = timelineRoutes.acceptanceBatch(ctx, pkg.id)

        return (
          <section key={pkg.id} className="pt-primary-card">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <StatusBeacon
                  tone={batchTone}
                  label={`${confirmed}/${items.length} đạt${rework > 0 ? ` · ${rework} cần sửa lại` : ''}`}
                  size="md"
                />
                <div className="min-w-0">
                  <h3 className="text-[15px]">
                    <TimelineRecordLink to={batchHref} state={navState}>
                      Hồ sơ nghiệm thu gói #{pkg.id.slice(0, 8)}
                    </TimelineRecordLink>
                  </h3>
                  <div className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                    {confirmed}/{items.length} hạng mục đạt{rework > 0 ? ` · ${rework} cần sửa lại` : ''}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-branch-list mt-3">
              {items.map((item) => {
                const isExpanded = expandedBranchId === item.id
                const vis = repairItemVisual(item.state)

                return (
                  <WorkflowBranch key={item.id} state={vis.wire}>
                    <div className="pt-task-row" data-expanded={isExpanded ? 'true' : 'false'}>
                      <StatusBeacon tone={vis.tone} label={repairItemStateVi(item.state)} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px]">
                          <TimelineRecordLink to={batchHref} state={navState}>
                            Hạng mục #{item.id.slice(0, 8)} · {repairModeVi(item.mode)}
                          </TimelineRecordLink>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="pt-disclosure-btn"
                        aria-expanded={isExpanded}
                        aria-controls={`pt-acc-item-${item.id}`}
                        aria-label={isExpanded ? 'Thu gọn lịch sử đánh giá' : 'Mở lịch sử đánh giá'}
                        onClick={() => onToggleBranch(item.id)}
                      >
                        <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </div>

                    <div id={`pt-acc-item-${item.id}`} hidden={!isExpanded}>
                      {isExpanded && (
                        <AcceptanceItemHistory
                          authEpoch={authEpoch}
                          actorId={actorId}
                          role={ctx.role}
                          projectId={project.id}
                          packageId={pkg.id}
                          item={item}
                        />
                      )}
                    </div>
                  </WorkflowBranch>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
