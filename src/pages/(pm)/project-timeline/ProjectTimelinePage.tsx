import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { useAuthStore } from '../../../store/authStore'
import { projectService } from '../../../api/services/projectService'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { projectSummaryOptions } from '../../../api/services/projectSummaryQuery'
import { projectReportingService } from '../../../api/services/projectReportingService'
import { surveyPlanningService } from '../../../api/services/surveyPlanningService'
import { projectClosureLabel, projectClosureQuery } from '../projects/projectClosureQuery'
import { useRecordProject } from '../../../components/layout/OfficeProject'
import { PageHeader } from '../../../components/ui/PageHeader'
import { ErrorState, PartialFailureBanner, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { hasWarrantyData } from '../../../utils/projectWarranty'
import { FlowConnector } from './FlowConnector'
import { TimelineNodeIcon } from './TimelineNodeIcon'
import { TimelineDetailDialog } from './TimelineDetailDialog'
import { StatusBeacon, type BeaconTone } from './StatusBeacon'
import {
  deriveClosureStatus,
  deriveConnectorState,
  deriveTimelineStages,
  formatViDateOnly,
  statusCssClass,
  statusLabelVi,
} from './timelineStatusAdapter'
import type { TimelineStageId, TimelineStageViewModel, TimelineStatus } from './types'
import './projectTimeline.css'

const VALID_STAGES = new Set<TimelineStageId>([
  'handover',
  'alignment',
  'drone',
  'analysis',
  'repair',
  'acceptance',
  'closure',
])

function statusToBeaconTone(status: TimelineStatus): BeaconTone {
  if (status === 'completed') return 'done'
  if (status === 'in_progress' || status === 'waiting') return 'active'
  if (status === 'blocked' || status === 'supplement_required' || status === 'rejected') return 'blocked'
  if (status === 'unknown') return 'unknown'
  return 'idle'
}

export const ProjectTimelinePage: React.FC = () => {
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const [searchParams, setSearchParams] = useSearchParams()

  const catalogQuery = useQuery({
    ...projectCatalogQuery(authEpoch, user?.id, user?.role),
    enabled: !!user?.id,
  })
  const projects = catalogQuery.data ?? []

  const urlProjectId = searchParams.get('projectId') || ''
  const selectedProject = useMemo(
    () => projects.find((p) => p.id === urlProjectId) ?? null,
    [projects, urlProjectId],
  )
  const projectId = selectedProject?.id || ''
  useRecordProject(projectId || null)

  const rawStage = searchParams.get('stage') as TimelineStageId | null
  const activeStageId: TimelineStageId | null = rawStage && VALID_STAGES.has(rawStage) ? rawStage : null
  const expandedBranchId = searchParams.get('branch') || null

  const setActiveStage = useCallback(
    (stageId: TimelineStageId | null) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (stageId) {
            next.set('stage', stageId)
          } else {
            next.delete('stage')
            next.delete('branch')
          }
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const toggleBranch = useCallback(
    (branchId: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (next.get('branch') === branchId) next.delete('branch')
          else next.set('branch', branchId)
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const [isVisible, setIsVisible] = useState(true)
  const panelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const onVis = () => setIsVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    let observer: IntersectionObserver | null = null
    if (panelRef.current && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0]
          if (entry) setIsVisible(!document.hidden && entry.isIntersecting)
        },
        { threshold: 0.05 },
      )
      observer.observe(panelRef.current)
    }
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      observer?.disconnect()
    }
  }, [])

  const actorScope = [authEpoch, user?.id, user?.role] as const

  const detailQuery = useQuery({
    queryKey: ['project-detail', ...actorScope, projectId] as const,
    queryFn: async ({ signal }) => (await projectService.fetchProjectById(projectId, signal)) ?? null,
    enabled: !!user && !!projectId,
    staleTime: 60_000,
  })

  const closureQuery = useQuery({
    ...projectClosureQuery(authEpoch, projectId),
    enabled: !!user && !!projectId,
  })

  const surveysQuery = useQuery({
    queryKey: ['survey-records', ...actorScope, projectId, 'timeline-overview'] as const,
    queryFn: async ({ signal }) => {
      const [plans, tasks] = await Promise.all([
        surveyPlanningService.records(projectId, 'PLAN', signal),
        surveyPlanningService.records(projectId, 'TASK', signal),
      ])
      return { plans, tasks }
    },
    enabled: !!user && !!projectId,
    staleTime: 60_000,
    retry: false,
  })

  const summaryQuery = useQuery({
    ...projectSummaryOptions(projectId, {}),
    enabled: !!user && !!projectId,
    staleTime: 60_000,
    retry: false,
  })

  const auditQuery = useQuery({
    queryKey: ['project-timeline-audit', ...actorScope, projectId] as const,
    queryFn: ({ signal }) => projectReportingService.timeline(projectId, {}, signal),
    enabled: !!user && !!projectId && !!activeStageId,
    staleTime: 60_000,
    retry: false,
  })

  const project = detailQuery.data ?? null
  const submission = project?.server_facts?.submission ?? null

  const stages = useMemo(
    () =>
      deriveTimelineStages({
        project,
        projectLoading: detailQuery.isPending,
        projectError: detailQuery.isError,
        submission,
        submissionError: !!project?.server_facts?.submissionError,
        plans: surveysQuery.data?.plans,
        tasks: surveysQuery.data?.tasks,
        surveysLoading: surveysQuery.isPending,
        surveysError: surveysQuery.isError,
        summary: summaryQuery.data,
        summaryLoading: summaryQuery.isPending,
        summaryError: summaryQuery.isError,
      }),
    [
      project,
      detailQuery.isPending,
      detailQuery.isError,
      submission,
      surveysQuery.data,
      surveysQuery.isPending,
      surveysQuery.isError,
      summaryQuery.data,
      summaryQuery.isPending,
      summaryQuery.isError,
    ],
  )

  const closureStatus = useMemo(
    () =>
      deriveClosureStatus({
        project,
        closure: closureQuery.data?.data ?? null,
        closureLoading: closureQuery.isPending,
        closureError: closureQuery.isError,
      }),
    [project, closureQuery.data, closureQuery.isPending, closureQuery.isError],
  )

  const closureStageModel: TimelineStageViewModel = useMemo(
    () => ({
      id: 'closure',
      index: 6,
      numberLabel: 'VH',
      title: 'Đóng vận hành',
      icon: 'flag',
      status: closureStatus,
      hasError: closureQuery.isError,
    }),
    [closureStatus, closureQuery.isError],
  )

  const activeStage = useMemo(() => {
    if (!activeStageId) return null
    if (activeStageId === 'closure') return closureStageModel
    return stages.find((s) => s.id === activeStageId) ?? null
  }, [activeStageId, stages, closureStageModel])

  const handleRefreshAll = () => {
    void detailQuery.refetch()
    void closureQuery.refetch()
    void surveysQuery.refetch()
    void summaryQuery.refetch()
    if (activeStageId) void auditQuery.refetch()
  }

  const isRefreshing =
    detailQuery.isRefetching ||
    closureQuery.isRefetching ||
    surveysQuery.isRefetching ||
    summaryQuery.isRefetching

  if (catalogQuery.isPending) {
    return <SkeletonLayout variant="detail" />
  }

  if (catalogQuery.isError) {
    return (
      <ErrorState
        title="Không tải được danh mục dự án"
        message="Hệ thống chưa xác minh được danh sách dự án trong phạm vi quyền của tài khoản."
        onRetry={() => void catalogQuery.refetch()}
      />
    )
  }

  if (!projectId) {
    return (
      <div className="space-y-4 font-body" data-testid="project-timeline-empty-scope">
        <PageHeader title="Tiến trình dự án" />
        <div className="pt-panel p-6 text-sm text-[var(--text-secondary)]">
          {projects.length === 0
            ? 'Tài khoản hiện chưa được phân quyền xem dự án nào.'
            : 'Vui lòng chọn một dự án hợp lệ ở thanh chọn dự án phía trên để xem tiến trình.'}
        </div>
      </div>
    )
  }

  if (detailQuery.isError && !project) {
    return (
      <ErrorState
        title="Không thể tải tiến trình dự án"
        message="Không đọc được hồ sơ dự án từ máy chủ. Vui lòng thử lại."
        onRetry={() => void detailQuery.refetch()}
      />
    )
  }

  const partialErrors: string[] = []
  if (surveysQuery.isError) partialErrors.push('khảo sát Drone')
  if (summaryQuery.isError) partialErrors.push('tổng hợp xử lý/sửa chữa')
  if (closureQuery.isError) partialErrors.push('trạng thái đóng vận hành')

  const warrantyReady = project ? hasWarrantyData(project) : false
  const closureText =
    projectClosureLabel(closureQuery.data?.data?.operationalClosure ?? project?.operationalClosure) ||
    'Chưa đóng vận hành'

  const stageMicroCue = (id: TimelineStageId, fallback?: string): string | undefined => {
    if (fallback) return fallback
    if (id === 'handover' && project?.handover_date) return formatViDateOnly(project.handover_date)
    if (id === 'alignment' && submission?.confirmedRouteVersionId) return 'Đã xác nhận'
    return undefined
  }

  const routeCtx = { role: user?.role, projectId }
  const navState = { fromTimeline: true, projectId, stage: activeStageId, branch: expandedBranchId }

  return (
    <div
      className={`space-y-4 pb-8 font-body ${!isVisible ? 'pt-paused' : ''}`}
      data-testid="project-timeline-page"
    >
      <PageHeader
        title="Tiến trình dự án"
        actions={
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={isRefreshing}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 text-xs font-semibold text-[var(--foreground)] hover:border-[var(--accent)] hover:text-[var(--accent-ink)] disabled:opacity-50 transition-colors"
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} aria-hidden="true" />
            <span>Tải lại</span>
          </button>
        }
      />

      {partialErrors.length > 0 && (
        <PartialFailureBanner
          title="Chưa xác minh đầy đủ một phần dữ liệu"
          message={`Không tải được nguồn: ${partialErrors.join(', ')}.`}
          onRetry={handleRefreshAll}
        />
      )}

      <div ref={panelRef} className="pt-panel">
        <div className="pt-toolbar">
          <div className="pt-legend" aria-label="Chú giải trạng thái">
            <span className="pt-legend-item">
              <StatusBeacon tone="idle" label="Chưa thực hiện" size="sm" />
              Chưa thực hiện
            </span>
            <span className="pt-legend-item">
              <StatusBeacon tone="active" label="Đang thực hiện" size="sm" />
              Đang thực hiện
            </span>
            <span className="pt-legend-item">
              <StatusBeacon tone="done" label="Đã hoàn thành" size="sm" />
              Đã hoàn thành
            </span>
            <span className="pt-legend-item">
              <StatusBeacon tone="blocked" label="Cần bổ sung / Chặn" size="sm" />
              Cần bổ sung / Chặn
            </span>
          </div>
        </div>

        {/* 6-Stage Living Project Timeline V3 */}
        <div className="pt-flow" role="list" aria-label="Sáu mốc tiến trình dự án">
          {stages.map((stage, index) => {
            const nextStage = stages[index + 1]
            const wireState = nextStage ? deriveConnectorState(stage.status, nextStage.status) : null
            const stepCss = statusCssClass(stage.status)
            const statusText = statusLabelVi(stage.status)
            const microCue = stageMicroCue(stage.id, stage.summaryLine)

            return (
              <div
                key={stage.id}
                role="listitem"
                className={`pt-step ${stepCss}`}
                data-stage-id={stage.id}
                data-stage-status={stage.status}
              >
                <button
                  type="button"
                  className="pt-card"
                  onClick={() => setActiveStage(stage.id)}
                  aria-label={`${stage.numberLabel} ${stage.title}, ${statusText}`}
                >
                  <span className="pt-card-num">{stage.numberLabel}</span>
                  <span className="pt-card-title">{stage.title}</span>
                  {microCue && <span className="pt-card-summary">{microCue}</span>}
                </button>

                <div className="pt-rail">
                  {wireState && <FlowConnector state={wireState} variant="main" />}
                  <button
                    type="button"
                    className="pt-node"
                    onClick={() => setActiveStage(stage.id)}
                    aria-label={`Mở chi tiết ${stage.title}, ${statusText}`}
                  >
                    <TimelineNodeIcon icon={stage.icon} status={stage.status} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        {/* Warranty & Operational Closure — outside the 6-stage chain (Section 13.3) */}
        {project && (
          <div className="pt-lifecycle-strip" aria-label="Theo dõi bảo hành và đóng vận hành">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[var(--text-secondary)]">
              <span>
                Bảo hành:{' '}
                <strong className="font-mono tabular-nums text-[var(--foreground)]">
                  {warrantyReady
                    ? `Còn ${project.days_remaining} ngày (đến ${formatViDateOnly(project.warranty_end_date)})`
                    : 'Chưa có hồ sơ'}
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveStage('closure')}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--foreground)] hover:text-[var(--accent-ink)] cursor-pointer transition-colors"
            >
              <StatusBeacon tone={statusToBeaconTone(closureStatus)} label={closureText} size="sm" />
              <span>Đóng vận hành: {closureText}</span>
            </button>
          </div>
        )}
      </div>

      {project && (
        <TimelineDetailDialog
          open={!!activeStage}
          onOpenChange={(open) => {
            if (!open) setActiveStage(null)
          }}
          stage={activeStage}
          ctx={routeCtx}
          authEpoch={authEpoch}
          actorId={user?.id}
          project={project}
          submission={submission}
          submissionError={!!project.server_facts?.submissionError}
          onRetrySubmission={() => void detailQuery.refetch()}
          plans={surveysQuery.data?.plans}
          tasks={surveysQuery.data?.tasks}
          surveysLoading={surveysQuery.isPending}
          surveysError={surveysQuery.isError}
          onRetrySurveys={() => void surveysQuery.refetch()}
          closure={closureQuery.data?.data ?? null}
          closureLoading={closureQuery.isPending}
          closureError={closureQuery.isError}
          onRetryClosure={() => void closureQuery.refetch()}
          auditEvents={auditQuery.data?.items ?? []}
          auditLoading={auditQuery.isPending}
          auditError={auditQuery.isError ? 'Không tải được lịch sử sự kiện từ máy chủ.' : undefined}
          onRetryAudit={() => void auditQuery.refetch()}
          expandedBranchId={expandedBranchId}
          onToggleBranch={toggleBranch}
          paused={!isVisible}
          navState={navState}
        />
      )}
    </div>
  )
}

export default ProjectTimelinePage
