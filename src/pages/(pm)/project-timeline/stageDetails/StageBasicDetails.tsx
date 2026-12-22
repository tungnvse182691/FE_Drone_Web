import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import type { HubProject } from '../../../../types/domain'
import type { GeometrySubmission } from '../../../../api/services/geometrySubmissionService'
import type { ProjectClosureView } from '../../../../api/services/projectService'
import { alignmentService } from '../../../../api/services/alignmentService'
import { projectClosureLabel } from '../../projects/projectClosureQuery'
import { hasWarrantyData } from '../../../../utils/projectWarranty'
import { StatusBeacon, type BeaconTone } from '../StatusBeacon'
import { TimelineRecordLink } from '../TimelineRecordLink'
import { timelineRoutes, type TimelineRouteContext } from '../timelineRouteMap'
import { formatViDateOnly, formatViDateTime } from '../timelineStatusAdapter'

interface BasicStageProps {
  ctx: TimelineRouteContext
  project: HubProject
  navState?: Record<string, unknown>
}

export const HandoverStageDetail: React.FC<BasicStageProps> = ({ ctx, project, navState }) => {
  const warrantyReady = hasWarrantyData(project)
  const primaryPmName = project.server_facts?.primary?.displayName || null
  const projectHref = timelineRoutes.projectDetail(ctx)
  const beaconTone: BeaconTone =
    project.status === 'CLOSED'
      ? 'idle'
      : project.status === 'RESTRICTED'
        ? 'blocked'
        : 'done'

  return (
    <div className="space-y-4">
      <div className="pt-primary-card">
        <div className="flex items-start gap-2.5">
          <StatusBeacon
            tone={beaconTone}
            label={project.status_label || project.status || 'Đang hoạt động'}
            size="md"
            className="mt-1"
          />
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] leading-snug">
              <TimelineRecordLink to={projectHref} state={navState}>
                {project.code ? `${project.code} · ${project.name}` : project.name}
              </TimelineRecordLink>
            </h3>
            {project.region && (
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{project.region}</p>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5">
          <div className="text-[11px] text-[var(--text-muted)]">Ngày bàn giao</div>
          <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--foreground)]">
            {formatViDateOnly(project.handover_date)}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5">
          <div className="text-[11px] text-[var(--text-muted)]">PM phụ trách chính</div>
          <div className="mt-1 text-sm font-semibold text-[var(--foreground)]">
            {primaryPmName || 'Chưa phân công'}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5 sm:col-span-2">
          <div className="text-[11px] text-[var(--text-muted)]">Thời hạn bảo hành</div>
          <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-mono text-sm font-semibold tabular-nums text-[var(--foreground)]">
              {warrantyReady
                ? `${formatViDateOnly(project.warranty_start_date)} → ${formatViDateOnly(project.warranty_end_date)}`
                : '—'}
            </span>
            <span className="text-xs text-[var(--text-secondary)]">
              {warrantyReady
                ? `Còn ${project.days_remaining} ngày (${project.warranty_passed_percent}% đã qua)`
                : project.warranty_message || 'Chưa có hồ sơ bảo hành cấp dự án từ máy chủ.'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

interface AlignmentStageProps extends BasicStageProps {
  authEpoch: number
  actorId?: string
  submission?: GeometrySubmission | null
  submissionError?: boolean
  onRetrySubmission?: () => void
}

export const AlignmentStageDetail: React.FC<AlignmentStageProps> = ({
  ctx,
  project,
  navState,
  authEpoch,
  actorId,
  submission,
  submissionError,
  onRetrySubmission,
}) => {
  const contextQuery = useQuery({
    queryKey: ['timeline-alignment-context', authEpoch, actorId, ctx.role, project.id] as const,
    queryFn: ({ signal }) => alignmentService.readProjectContext(project.id, signal),
    staleTime: 60_000,
    retry: false,
  })

  const alignmentHref = timelineRoutes.alignment(
    ctx,
    submission?.status === 'CONFIRMED'
      ? {
          draftId: submission.draftId,
          roadSectionId: submission.roadSectionId,
          routeVersionId: submission.confirmedRouteVersionId,
        }
      : submission?.draftId
        ? { draftId: submission.draftId }
        : undefined,
  )

  const geoState = submission?.status ?? project.server_facts?.geometryState ?? null
  const geoTone: BeaconTone =
    geoState === 'CONFIRMED'
      ? 'done'
      : geoState === 'SUBMITTED'
        ? 'active'
        : geoState === 'REJECTED'
          ? 'blocked'
          : 'idle'
  const geoLabel =
    geoState === 'CONFIRMED'
      ? 'Đã xác nhận hình học'
      : geoState === 'SUBMITTED'
        ? 'Chờ Giám sát xác nhận'
        : geoState === 'REJECTED'
          ? 'Bị từ chối · Cần chỉnh sửa'
          : 'Chưa nộp hồ sơ tim tuyến'

  const roadSections = contextQuery.data?.roadSections ?? []

  return (
    <div className="space-y-4">
      {submissionError && (
        <div className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-subtle)] px-3.5 py-2.5 text-xs text-[var(--danger)] flex items-center justify-between gap-2" role="alert">
          <span>Chưa đọc được trạng thái trình duyệt tim tuyến từ máy chủ.</span>
          {onRetrySubmission && (
            <button
              type="button"
              onClick={onRetrySubmission}
              className="shrink-0 rounded-lg border border-[var(--danger-border)] bg-[var(--surface-raised)] px-2.5 py-1 font-semibold text-[var(--foreground)]"
            >
              Thử lại
            </button>
          )}
        </div>
      )}

      <div className="pt-primary-card space-y-3">
        <div className="flex items-start gap-2.5">
          <StatusBeacon tone={geoTone} label={geoLabel} size="md" className="mt-1" />
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] leading-snug">
              <TimelineRecordLink to={alignmentHref} state={navState}>
                Hồ sơ hình học tim tuyến
              </TimelineRecordLink>
            </h3>
            {submission && (
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                <span>Trình: {formatViDateTime(submission.submittedAt)}</span>
                {submission.currentReview?.decidedAt && (
                  <span>· Quyết định: {formatViDateTime(submission.currentReview.decidedAt)}</span>
                )}
                {submission.currentReview && <span>· Lần {submission.currentReview.number}</span>}
              </div>
            )}
          </div>
        </div>
      </div>

      {(submission?.currentReview?.rejectionReason || submission?.previousRejection?.rejectionReason) && (
        <div className="rounded-xl border border-[var(--warning-border)] bg-[var(--warning-subtle)] p-3.5 space-y-1">
          <div className="text-xs font-semibold text-[var(--warning)]">
            {submission.status === 'REJECTED' ? 'Lý do từ chối hiện tại' : 'Lịch sử bị từ chối trước đó'}
          </div>
          <p className="text-xs text-[var(--foreground)] leading-relaxed">
            {submission.status === 'REJECTED'
              ? submission.currentReview?.rejectionReason
              : submission.previousRejection?.rejectionReason}
          </p>
        </div>
      )}

      <details className="pt-details-disclosure" open={roadSections.length > 0 && roadSections.length <= 4}>
        <summary className="pt-details-summary">
          <span>Các tuyến đường trong dự án ({contextQuery.isSuccess ? roadSections.length : '—'})</span>
          <ChevronDown size={15} className="pt-details-chevron" aria-hidden="true" />
        </summary>
        <div className="px-3.5 pb-3 pt-1">
          {contextQuery.isPending ? (
            <div className="h-12 rounded-lg bg-[var(--surface-muted)] animate-pulse" />
          ) : contextQuery.isError ? (
            <div className="text-xs text-[var(--danger)] flex items-center justify-between gap-2 py-1">
              <span>Chưa tải được danh sách tuyến đường.</span>
              <button
                type="button"
                onClick={() => void contextQuery.refetch()}
                className="rounded border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-0.5 font-semibold text-[var(--foreground)]"
              >
                Thử lại
              </button>
            </div>
          ) : roadSections.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-1">Chưa có tuyến đường được xác nhận.</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {roadSections.map((road) => {
                const roadHref = timelineRoutes.alignment(ctx, {
                  roadSectionId: road.roadSectionId,
                  routeVersionId: road.currentVersionId,
                })
                return (
                  <div key={road.roadSectionId} className="py-2.5 flex items-center gap-2.5">
                    <StatusBeacon
                      tone={road.currentVersionId ? 'done' : 'idle'}
                      label={road.currentVersionId ? 'Đã xác nhận phiên bản' : 'Chưa xác nhận phiên bản'}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px]">
                        <TimelineRecordLink to={roadHref} state={navState}>
                          {road.name || road.code}
                        </TimelineRecordLink>
                      </div>
                      <div className="text-[11.5px] text-[var(--text-secondary)] font-mono">
                        {road.code}
                        {road.currentVersionId ? ` · v.${road.currentVersionId.slice(0, 8)}` : ''}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </details>
    </div>
  )
}

interface ClosureStageProps extends BasicStageProps {
  closure?: ProjectClosureView | null
  closureLoading?: boolean
  closureError?: boolean
  onRetryClosure?: () => void
}

export const ClosureStageDetail: React.FC<ClosureStageProps> = ({
  ctx,
  project,
  navState,
  closure,
  closureLoading,
  closureError,
  onRetryClosure,
}) => {
  const projectHref = timelineRoutes.projectDetail(ctx)
  const opClosure = closure?.operationalClosure ?? project.operationalClosure
  const closureText = projectClosureLabel(opClosure) || 'Chưa xác nhận đóng vận hành'
  const closureTone: BeaconTone =
    opClosure === 'CONFIRMED' || project.status === 'CLOSED'
      ? 'done'
      : opClosure === 'BASIS_INVALIDATED'
        ? 'blocked'
        : 'idle'

  if (closureLoading) {
    return (
      <div className="space-y-3" role="status">
        <div className="h-16 rounded-xl bg-[var(--surface-muted)] animate-pulse" />
        <div className="h-20 rounded-xl bg-[var(--surface-muted)] animate-pulse" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {closureError && (
        <div className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-subtle)] px-3.5 py-2.5 text-xs text-[var(--danger)] flex items-center justify-between gap-2" role="alert">
          <span>Hệ thống chưa xác minh được trạng thái đóng vận hành từ máy chủ.</span>
          {onRetryClosure && (
            <button
              type="button"
              onClick={onRetryClosure}
              className="shrink-0 rounded-lg border border-[var(--danger-border)] bg-[var(--surface-raised)] px-2.5 py-1 font-semibold text-[var(--foreground)]"
            >
              Thử lại
            </button>
          )}
        </div>
      )}

      <div className="pt-primary-card">
        <div className="flex items-start gap-2.5">
          <StatusBeacon tone={closureTone} label={closureText} size="md" className="mt-1" />
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] leading-snug">
              <TimelineRecordLink to={projectHref} state={navState}>
                Hồ sơ đóng vận hành · {project.code || project.name}
              </TimelineRecordLink>
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{closureText}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5">
          <div className="text-[11px] text-[var(--text-muted)]">Ngày đóng vận hành</div>
          <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--foreground)]">
            {formatViDateTime(project.closed_at)}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5">
          <div className="text-[11px] text-[var(--text-muted)]">Người xác nhận</div>
          <div className="mt-1 text-sm font-semibold text-[var(--foreground)]">
            {project.closed_by || '—'}
          </div>
        </div>

        {closure && (
          <>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5">
              <div className="text-[11px] text-[var(--text-muted)]">Điều kiện máy chủ</div>
              <div className="mt-1 text-sm font-semibold text-[var(--foreground)]">
                {closure.operationalClosureEligibility || '—'}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5">
              <div className="text-[11px] text-[var(--text-muted)]">Nghĩa vụ bắt buộc còn lại</div>
              <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--foreground)]">
                {closure.outstandingMandatoryObligationIds?.length ?? 0} nghĩa vụ
              </div>
            </div>
          </>
        )}
      </div>

      {closure && closure.missingReasons && closure.missingReasons.length > 0 && (
        <div className="rounded-xl border border-[var(--warning-border)] bg-[var(--warning-subtle)] p-3.5 space-y-1.5">
          <div className="text-xs font-semibold text-[var(--warning)]">
            Rào cản chưa đạt để đóng vận hành
          </div>
          <ul className="list-disc pl-4 space-y-1 text-xs text-[var(--foreground)]">
            {closure.missingReasons.map((reason, idx) => (
              <li key={idx}>{reason}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
