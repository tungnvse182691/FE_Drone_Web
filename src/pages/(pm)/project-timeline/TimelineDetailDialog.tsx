import React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { ChevronDown, X } from 'lucide-react'
import type { HubProject } from '../../../types/domain'
import type { GeometrySubmission } from '../../../api/services/geometrySubmissionService'
import type { SurveyRecord } from '../../../api/services/surveyPlanningService'
import type { TimelineItem } from '../../../api/services/projectReportingService'
import type { ProjectClosureView } from '../../../api/services/projectService'
import type { TimelineRouteContext } from './timelineRouteMap'
import type { TimelineStageViewModel, TimelineStatus } from './types'
import { StatusBeacon, type BeaconTone } from './StatusBeacon'
import { TimelineEventHistory } from './TimelineEventHistory'
import { mapAuditEventToStage, statusLabelVi } from './timelineStatusAdapter'
import {
  AlignmentStageDetail,
  ClosureStageDetail,
  HandoverStageDetail,
} from './stageDetails/StageBasicDetails'
import { DroneStageDetail } from './stageDetails/DroneStageDetail'
import {
  AcceptanceStageDetail,
  AnalysisStageDetail,
  RepairStageDetail,
} from './stageDetails/OperationsStageDetails'

interface TimelineDetailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  stage: TimelineStageViewModel | null
  ctx: TimelineRouteContext
  authEpoch: number
  actorId?: string
  project: HubProject
  submission?: GeometrySubmission | null
  submissionError?: boolean
  onRetrySubmission?: () => void
  plans?: SurveyRecord[]
  tasks?: SurveyRecord[]
  surveysLoading?: boolean
  surveysError?: boolean
  onRetrySurveys?: () => void
  closure?: ProjectClosureView | null
  closureLoading?: boolean
  closureError?: boolean
  onRetryClosure?: () => void
  auditEvents: TimelineItem[]
  auditLoading?: boolean
  auditError?: string
  auditWarning?: string
  onRetryAudit?: () => void
  expandedBranchId: string | null
  onToggleBranch: (id: string) => void
  paused?: boolean
  navState?: Record<string, unknown>
}

function stageBeaconTone(status: TimelineStatus): BeaconTone {
  if (status === 'completed') return 'done'
  if (status === 'in_progress' || status === 'waiting') return 'active'
  if (status === 'blocked' || status === 'supplement_required' || status === 'rejected') return 'blocked'
  if (status === 'unknown') return 'unknown'
  return 'idle'
}

/**
 * Centered V2.7 Detail Dialog (max 920x720px, independent body scroll, luminous status beacon in header).
 */
export const TimelineDetailDialog: React.FC<TimelineDetailDialogProps> = ({
  open,
  onOpenChange,
  stage,
  ctx,
  authEpoch,
  actorId,
  project,
  submission,
  submissionError,
  onRetrySubmission,
  plans,
  tasks,
  surveysLoading,
  surveysError,
  onRetrySurveys,
  closure,
  closureLoading,
  closureError,
  onRetryClosure,
  auditEvents,
  auditLoading,
  auditError,
  auditWarning,
  onRetryAudit,
  expandedBranchId,
  onToggleBranch,
  paused,
  navState,
}) => {
  const stageAuditEvents = React.useMemo(() => {
    if (!stage) return []
    return auditEvents.filter((ev) => mapAuditEventToStage(ev) === stage.id)
  }, [auditEvents, stage])

  return (
    <DialogPrimitive.Root open={open && !!stage} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="pt-modal-overlay" />
        <DialogPrimitive.Content
          className={`pt-modal-content ${paused ? 'pt-paused' : ''}`}
          aria-describedby={undefined}
          data-testid="timeline-detail-dialog"
        >
          <div className="pt-modal-header">
            <div className="flex items-center gap-3 min-w-0">
              {stage && (
                <span className="font-mono text-xs font-bold tracking-widest text-[var(--accent-ink)] shrink-0">
                  {stage.numberLabel}
                </span>
              )}
              <DialogPrimitive.Title className="text-[17px] font-bold text-[var(--foreground)] truncate">
                {stage?.title ?? ''}
              </DialogPrimitive.Title>
              {stage && (
                <StatusBeacon
                  tone={stageBeaconTone(stage.status)}
                  label={statusLabelVi(stage.status)}
                  size="md"
                />
              )}
            </div>
            <DialogPrimitive.Close
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)] transition-colors shrink-0"
              aria-label="Đóng chi tiết mốc"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>

          <div className="pt-modal-body space-y-5">
            {stage?.id === 'handover' && (
              <HandoverStageDetail ctx={ctx} project={project} navState={navState} />
            )}

            {stage?.id === 'alignment' && (
              <AlignmentStageDetail
                ctx={ctx}
                project={project}
                authEpoch={authEpoch}
                actorId={actorId}
                submission={submission}
                submissionError={submissionError}
                onRetrySubmission={onRetrySubmission}
                navState={navState}
              />
            )}

            {stage?.id === 'drone' && (
              <DroneStageDetail
                ctx={ctx}
                authEpoch={authEpoch}
                actorId={actorId}
                plans={plans}
                tasks={tasks}
                loading={surveysLoading}
                error={surveysError}
                onRetry={onRetrySurveys}
                expandedBranchId={expandedBranchId}
                onToggleBranch={onToggleBranch}
                auditEvents={stageAuditEvents}
                auditLoading={auditLoading}
                navState={navState}
              />
            )}

            {stage?.id === 'analysis' && (
              <AnalysisStageDetail
                ctx={ctx}
                authEpoch={authEpoch}
                actorId={actorId}
                project={project}
                expandedBranchId={expandedBranchId}
                onToggleBranch={onToggleBranch}
                navState={navState}
              />
            )}

            {stage?.id === 'repair' && (
              <RepairStageDetail
                ctx={ctx}
                authEpoch={authEpoch}
                actorId={actorId}
                project={project}
                expandedBranchId={expandedBranchId}
                onToggleBranch={onToggleBranch}
                navState={navState}
              />
            )}

            {stage?.id === 'acceptance' && (
              <AcceptanceStageDetail
                ctx={ctx}
                authEpoch={authEpoch}
                actorId={actorId}
                project={project}
                expandedBranchId={expandedBranchId}
                onToggleBranch={onToggleBranch}
                navState={navState}
              />
            )}

            {stage?.id === 'closure' && (
              <ClosureStageDetail
                ctx={ctx}
                project={project}
                closure={closure}
                closureLoading={closureLoading}
                closureError={closureError}
                onRetryClosure={onRetryClosure}
                navState={navState}
              />
            )}

            {/* Section 15: Only render event history when real events exist or an error/loading state requires attention */}
            {stage && stage.id !== 'drone' && (auditLoading || !!auditError || stageAuditEvents.length > 0) && (
              <details className="pt-details-disclosure" open={!!auditError}>
                <summary className="pt-details-summary">
                  <span>
                    Lịch sử sự kiện
                    {!auditLoading && stageAuditEvents.length > 0 ? ` (${stageAuditEvents.length})` : ''}
                  </span>
                  <ChevronDown size={15} className="pt-details-chevron" aria-hidden="true" />
                </summary>
                <div className="px-1 pb-2 pt-1">
                  <TimelineEventHistory
                    events={stageAuditEvents}
                    loading={auditLoading}
                    error={auditError}
                    onRetry={onRetryAudit}
                  />
                </div>
              </details>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
