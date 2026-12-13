import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { ArrowRight, MapPin, RefreshCw } from 'lucide-react'
import { useAuthStore } from '../../../store/authStore'
import { projectService } from '../../../api/services/projectService'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { projectSummaryOptions } from '../../../api/services/projectSummaryQuery'
import { projectReportingService } from '../../../api/services/projectReportingService'
import { surveyPlanningService } from '../../../api/services/surveyPlanningService'
import { projectClosureQuery } from '../projects/projectClosureQuery'
import { useRecordProject } from '../../../components/layout/OfficeProject'
import { PageHeader } from '../../../components/ui/PageHeader'
import { ErrorState, PartialFailureBanner, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { hasWarrantyData } from '../../../utils/projectWarranty'
import { displayKm } from '../../../utils/projectDistanceDisplay'
import { FlowConnector } from './FlowConnector'
import { TimelineNodeIcon } from './TimelineNodeIcon'
import { TimelineDetailDialog } from './TimelineDetailDialog'
import { StatusBeacon, type BeaconTone } from './StatusBeacon'
import {
  deriveConnectorState,
  deriveTimelineStages,
  formatViDateOnly,
  statusCssClass,
  statusLabelVi,
} from './timelineStatusAdapter'
import type { TimelineStageId, TimelineStatus } from './types'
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

const AUDIT_LIMIT_LABELS: Record<string, string> = {
  CASE_CANDIDATE_HISTORY_NOT_INCLUDED: 'Nguồn lịch sử báo cáo chưa bao gồm lịch sử phản ánh và ứng viên AI.',
  REAL_AI_NONTERMINAL_HISTORY_NOT_RECORDED: 'Nguồn AI thực chỉ ghi nhận kết quả kết thúc lượt xử lý.',
}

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

  // Sync open stage & branch in URL so Browser Back restores exact state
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

  // Automatic silent pause when tab/viewport is hidden (respects prefers-reduced-motion via CSS)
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

  // Tier 1 Queries: scoped by session/actor/role/projectId; reuse shared cache keys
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

  // Tier 2 Lazy Query: real audit timeline fetched ONLY when a stage popup is opened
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
        closure: closureQuery.data?.data ?? null,
        closureLoading: closureQuery.isPending,
        closureError: closureQuery.isError,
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
      closureQuery.data,
      closureQuery.isPending,
      closureQuery.isError,
    ],
  )

  const activeStage = useMemo(
    () => (activeStageId ? stages.find((s) => s.id === activeStageId) ?? null : null),
    [activeStageId, stages],
  )

  const auditWarning = useMemo(() => {
    const avail = auditQuery.data?.availability
    if (!avail || avail.availability === 'AVAILABLE') return undefined
    const reasons = avail.reasonCodes
      .map((code) => AUDIT_LIMIT_LABELS[code] || code)
      .filter(Boolean)
    return reasons.length > 0
      ? reasons.join(' ')
      : `Nguồn lịch sử ở trạng thái ${avail.availability}.`
  }, [auditQuery.data])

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

  const completedStagesCount = stages.filter((s) => s.status === 'completed').length
  const activeStagesCount = stages.filter((s) => s.status === 'in_progress' || s.status === 'waiting').length
  const blockedStagesCount = stages.filter((s) => s.status === 'blocked' || s.status === 'supplement_required' || s.status === 'rejected').length
  const progressPercent = Math.round((completedStagesCount / stages.length) * 100)
  const warrantyReady = project ? hasWarrantyData(project) : false

  // Factual 1-line real micro-cue per stage (zero invented data)
  const stageMicroCue = (id: TimelineStageId, fallback?: string): string | undefined => {
    if (fallback) return fallback
    if (id === 'handover' && project?.handover_date) return `Bàn giao ${formatViDateOnly(project.handover_date)}`
    if (id === 'alignment' && submission?.confirmedRouteVersionId) return 'Tim tuyến đã xác nhận'
    if (id === 'closure' && project?.closed_at) return `Đóng ngày ${formatViDateOnly(project.closed_at)}`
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
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 text-xs font-semibold text-[var(--foreground)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50 transition-colors"
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} aria-hidden="true" />
            <span>Tải lại</span>
          </button>
        }
      />

      {partialErrors.length > 0 && (
        <PartialFailureBanner
          title="Chưa xác minh đầy đủ một phần dữ liệu"
          message={`Không tải được nguồn: ${partialErrors.join(', ')}. Các mốc chưa xác minh được giữ ở trạng thái chưa xác minh.`}
          onRetry={handleRefreshAll}
        />
      )}

      {/* Real-data Project Telemetry Context Strip (eliminates barren empty look, 0 extra API calls) */}
      {project && (
        <section className="pt-telemetry-strip" aria-label="Tóm tắt dự án">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                {project.code && (
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-[var(--accent-subtle)] text-[var(--accent-ink)] border border-[var(--accent-border)]">
                    {project.code}
                  </span>
                )}
                <h2 className="text-base font-bold text-[var(--foreground)] truncate">
                  {project.name}
                </h2>
              </div>
              {project.region && (
                <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                  <MapPin size={13} className="text-[var(--accent)] shrink-0" aria-hidden="true" />
                  <span className="truncate">{project.region}</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3 sm:gap-5 shrink-0">
              <div className="min-w-0">
                <div className="text-[11px] text-[var(--text-muted)]">Chiều dài tuyến</div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[var(--foreground)]">
                  {Number.isFinite(project.length_km) ? displayKm(project.length_km!) : '—'}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-[var(--text-muted)]">Bảo hành</div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[var(--foreground)]">
                  {warrantyReady ? `Còn ${project.days_remaining} ngày` : '—'}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-[var(--text-muted)]">Tiến độ mốc</div>
                <div className="mt-0.5 flex items-center gap-2">
                  <span className="font-mono text-sm font-bold tabular-nums text-[var(--foreground)]">
                    {completedStagesCount}/{stages.length}
                  </span>
                  {activeStagesCount > 0 && (
                    <StatusBeacon tone="active" label={`${activeStagesCount} mốc đang thực hiện`} size="sm" />
                  )}
                  {blockedStagesCount > 0 && (
                    <StatusBeacon tone="blocked" label={`${blockedStagesCount} mốc cần chú ý`} size="sm" />
                  )}
                </div>
              </div>
            </div>
          </div>

          <div
            className="pt-progress-track mt-3.5"
            role="progressbar"
            aria-label="Tỷ lệ hoàn tất các mốc dự án"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent}
          >
            <div className="pt-progress-fill" style={{ width: `${progressPercent}%` }} />
          </div>
        </section>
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

        <div className="pt-flow" role="list" aria-label="Bảy mốc tiến trình dự án">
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
                  <div className="pt-card-top">
                    <span className="pt-card-num">{stage.numberLabel}</span>
                    <StatusBeacon tone={statusToBeaconTone(stage.status)} label={statusText} size="sm" />
                  </div>
                  <div className="pt-card-title-row">
                    <span className="pt-card-title">{stage.title}</span>
                    <ArrowRight size={14} strokeWidth={2.2} className="pt-card-arrow" aria-hidden="true" />
                  </div>
                  {microCue && (
                    <span className="pt-card-summary">{microCue}</span>
                  )}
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
          auditWarning={auditWarning}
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
