import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Bug,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  ExternalLink,
  FileText,
  Inbox,
  Package,
  PlaneTakeoff,
  PlusCircle,
  Users,
  Wrench,
} from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { TruncatedText } from '../../components/ui/TruncatedText'
import { PageHeader } from '../../components/ui/PageHeader'
import {
  BackgroundRefreshPill,
  CountUpNumber,
  EmptyState,
  ErrorState,
  SkeletonLayout,
  StaggerReveal,
} from '../../components/ui/StateBlocks'
import { useAuthStore } from '../../store/authStore'
import { dashboardService, type DashboardRepairRow, type H6ClockItem } from '../../api/services/dashboardService'
import { roleDashboardActionService, type PmWorkQueueData } from '../../api/services/roleDashboardActionService'
import { projectCatalogQuery, projectOverviewsQuery } from '../../api/services/projectQueries'
import type { TriageCase } from '../../types/domain'
import { OperationalClocksWidget } from './dashboard/OperationalClocksWidget'

export const PMDashboard: React.FC = () => {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const [expandedInbox, setExpandedInbox] = useState(false)
  const [expandedRepairs, setExpandedRepairs] = useState(false)

  const enabled = !!user
  const scopeKey = ['pm-dashboard', authEpoch, user?.id, user?.role] as const

  const catalogQuery = useQuery({
    ...projectCatalogQuery(authEpoch, user?.id, user?.role),
    enabled,
  })
  const sourceProjects = catalogQuery.data
  const hasCatalog = !!sourceProjects

  const surveysQuery = useQuery<number>({
    queryKey: [...scopeKey, 'surveys'],
    enabled: enabled && hasCatalog,
    queryFn: ({ signal }) => dashboardService.getPMSurveysCount(sourceProjects!, authEpoch, signal),
  })

  const citizenCasesQuery = useQuery<TriageCase[]>({
    queryKey: [...scopeKey, 'citizen-cases'],
    enabled: enabled && (hasCatalog || catalogQuery.isError),
    queryFn: ({ signal }) => dashboardService.getPMCitizenCases(authEpoch, sourceProjects, signal),
  })

  const repairBatchesQuery = useQuery<DashboardRepairRow[]>({
    queryKey: [...scopeKey, 'repair-batches'],
    enabled: enabled && hasCatalog,
    queryFn: ({ signal }) => dashboardService.getPMRepairBatches(sourceProjects!, authEpoch, signal),
  })

  const clocksQuery = useQuery<{ clocks: H6ClockItem[]; clocksTruncated: boolean }>({
    queryKey: [...scopeKey, 'clocks'],
    enabled: enabled && hasCatalog,
    queryFn: ({ signal }) => dashboardService.getPMClocks(sourceProjects!, authEpoch, signal),
  })

  const projectIds = (sourceProjects ?? []).map((p) => p.id)
  const overviewsQuery = useQuery({
    ...projectOverviewsQuery(authEpoch, user?.id, user?.role, projectIds),
    enabled: enabled && hasCatalog && projectIds.length > 0,
  })

  const workQueueQuery = useQuery<PmWorkQueueData>({
    queryKey: [...scopeKey, 'work-queue'],
    enabled: enabled && hasCatalog,
    queryFn: ({ signal }) =>
      roleDashboardActionService.loadPmWorkQueue(
        (sourceProjects ?? []).map((p) => ({ id: p.id, code: p.code, name: p.name })),
        signal,
      ),
  })

  const isFetchingAny =
    catalogQuery.isFetching ||
    surveysQuery.isFetching ||
    overviewsQuery.isFetching ||
    workQueueQuery.isFetching ||
    citizenCasesQuery.isFetching ||
    repairBatchesQuery.isFetching ||
    clocksQuery.isFetching

  const isInitialLoading =
    catalogQuery.isLoading &&
    citizenCasesQuery.isLoading

  const refetchAll = () => {
    void catalogQuery.refetch()
    void citizenCasesQuery.refetch()
    if (hasCatalog) {
      void surveysQuery.refetch()
      void overviewsQuery.refetch()
      void workQueueQuery.refetch()
      void repairBatchesQuery.refetch()
      void clocksQuery.refetch()
    }
  }

  const renderSeverityBadge = (severity: string) => {
    if (severity === 'CRITICAL') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 text-rose-500 border border-rose-500/35">
          Đặc biệt khẩn cấp
        </span>
      )
    }
    if (severity === 'HIGH') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/35">
          Nghiêm trọng
        </span>
      )
    }
    return <StatusBadge status={severity} />
  }

  const renderBatchStatusBadge = (status: string) => {
    if (status === 'APPROVED' || status === 'DECIDED') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/35">
          Đã phê duyệt
        </span>
      )
    }
    if (status === 'IN_PROGRESS' || status === 'ASSIGNED') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#f97316]/15 text-[#f97316] border border-[#f97316]/35">
          Đang thi công
        </span>
      )
    }
    return <StatusBadge status={status} />
  }

  if (isInitialLoading) {
    return <SkeletonLayout variant="dashboard" />
  }

  if (catalogQuery.isError && citizenCasesQuery.isError && !sourceProjects && !citizenCasesQuery.data) {
    return (
      <ErrorState
        title="Không thể tải dữ liệu Dashboard"
        message="Đã xảy ra lỗi khi kết nối tới máy chủ. Vui lòng thử lại."
        onRetry={refetchAll}
        retryLabel="Tải lại dữ liệu"
      />
    )
  }

  const catalogErrorMsg = catalogQuery.isError ? 'Vui lòng thử lại.' : undefined
  const surveysCount = surveysQuery.data ?? 0
  const overviewsMap = overviewsQuery.data ?? {}
  const overviewList = projectIds.map((pid) => overviewsMap[pid]).filter(Boolean)
  const openDefectsCount =
    hasCatalog && projectIds.length === 0
      ? 0
      : hasCatalog &&
          !overviewsQuery.isError &&
          overviewList.length === projectIds.length &&
          overviewList.every((o) => o.openDefects?.availability === 'AVAILABLE' && typeof o.openDefects.value === 'number')
        ? overviewList.reduce((sum, o) => sum + (o.openDefects!.value as number), 0)
        : null
  const citizenCases = citizenCasesQuery.data ?? []
  const repairBatches = repairBatchesQuery.data ?? []
  const clocks = clocksQuery.data?.clocks ?? []
  const clocksTruncated = clocksQuery.data?.clocksTruncated ?? false
  const workQueue = workQueueQuery.data
  const pendingReviewCount =
    workQueue && !workQueue.errors.tasks && !workQueue.errors.repairs && !workQueue.errors.observations
      ? workQueue.pendingMeasureReviews.length +
        workQueue.pendingRepairReviews.length +
        workQueue.pendingObservations.length
      : null

  const errors = {
    surveys: catalogErrorMsg ?? (surveysQuery.isError ? 'Vui lòng thử lại.' : undefined),
    defects: catalogErrorMsg ?? (overviewsQuery.isError ? 'Vui lòng thử lại.' : undefined),
    workQueue: catalogErrorMsg ?? (workQueueQuery.isError ? 'Vui lòng thử lại.' : undefined),
    citizenCases: citizenCasesQuery.isError ? 'Vui lòng thử lại.' : undefined,
    repairBatches: catalogErrorMsg ?? (repairBatchesQuery.isError ? 'Vui lòng thử lại.' : undefined),
    clocks: catalogErrorMsg ?? (clocksQuery.isError ? 'Vui lòng thử lại.' : undefined),
  }

  const retrySection = (section: keyof typeof errors) => {
    if (catalogQuery.isError) {
      void catalogQuery.refetch()
      return
    }
    if (section === 'surveys') void surveysQuery.refetch()
    else if (section === 'defects') void overviewsQuery.refetch()
    else if (section === 'workQueue') void workQueueQuery.refetch()
    else if (section === 'citizenCases') void citizenCasesQuery.refetch()
    else if (section === 'repairBatches') void repairBatchesQuery.refetch()
    else if (section === 'clocks') void clocksQuery.refetch()
  }

  const kpis: Array<{
    label: string
    value: number | null
    loading: boolean
    sub: React.ReactNode
    icon: React.ReactNode
    tone: string
    onClick?: () => void
  }> = [
    {
      label: 'Phản ánh chờ xử lý',
      value: errors.citizenCases || citizenCasesQuery.isLoading ? null : citizenCases.length,
      loading: citizenCasesQuery.isLoading,
      sub: errors.citizenCases ? (
        <button
          type="button"
          className="underline text-rose-500 cursor-pointer"
          onClick={(e) => {
            e.stopPropagation()
            retrySection('citizenCases')
          }}
        >
          Không tải được · Thử lại
        </button>
      ) : (
        <span className="flex items-center gap-1 text-[var(--rg-text-secondary)]">
          <Users className="w-3.5 h-3.5 shrink-0" />
          <span>Đã gán dự án · Chờ kết luận</span>
        </span>
      ),
      icon: <Inbox className="w-5 h-5" />,
      tone: 'bg-[var(--rg-surface-subtle)] border-[var(--rg-border)] text-[var(--rg-text-secondary)]',
      onClick: () => navigate('/pm/ai-inbox'),
    },
    {
      label: 'Khiếm khuyết đang mở',
      value:
        errors.defects || (hasCatalog && overviewsQuery.isLoading) || catalogQuery.isLoading
          ? null
          : openDefectsCount,
      loading: catalogQuery.isLoading || (hasCatalog && overviewsQuery.isLoading),
      sub: errors.defects ? (
        <button
          type="button"
          className="underline text-rose-500 cursor-pointer"
          onClick={(e) => {
            e.stopPropagation()
            retrySection('defects')
          }}
        >
          Không tải được · Thử lại
        </button>
      ) : (
        <span className="flex items-center gap-1 text-[var(--rg-text-secondary)]">
          <Bug className="w-3.5 h-3.5 shrink-0" />
          <span>{openDefectsCount === null ? 'Chưa có số liệu tổng hợp' : 'Tổng trên các dự án quản lý'}</span>
        </span>
      ),
      icon: <Bug className="w-5 h-5" />,
      tone: 'bg-[var(--rg-surface-subtle)] border-[var(--rg-border)] text-[var(--rg-text-secondary)]',
    },
    {
      label: 'Nhiệm vụ đang xử lý',
      value:
        errors.workQueue || (hasCatalog && workQueueQuery.isLoading) || catalogQuery.isLoading
          ? null
          : (workQueue?.activeTasksCount ?? null),
      loading: catalogQuery.isLoading || (hasCatalog && workQueueQuery.isLoading),
      sub: errors.workQueue || workQueue?.errors.tasks ? (
        <button
          type="button"
          className="underline text-rose-500 cursor-pointer"
          onClick={(e) => {
            e.stopPropagation()
            retrySection('workQueue')
          }}
        >
          Không tải được · Thử lại
        </button>
      ) : (
        <span className="flex items-center gap-1 text-[var(--rg-text-secondary)]">
          <Wrench className="w-3.5 h-3.5 shrink-0" />
          <span>Đo đạc &amp; thi công hiện trường</span>
        </span>
      ),
      icon: <Wrench className="w-5 h-5" />,
      tone: 'bg-[var(--rg-surface-subtle)] border-[var(--rg-border)] text-[var(--rg-text-secondary)]',
      onClick: () => navigate('/pm/field-tasks'),
    },
    {
      label: 'Hồ sơ chờ xem xét',
      value:
        errors.workQueue || (hasCatalog && workQueueQuery.isLoading) || catalogQuery.isLoading
          ? null
          : pendingReviewCount,
      loading: catalogQuery.isLoading || (hasCatalog && workQueueQuery.isLoading),
      sub: errors.workQueue || workQueue?.errors.repairs || workQueue?.errors.observations ? (
        <button
          type="button"
          className="underline text-rose-500 cursor-pointer"
          onClick={(e) => {
            e.stopPropagation()
            retrySection('workQueue')
          }}
        >
          Không tải được · Thử lại
        </button>
      ) : (
        <span className="flex items-center gap-1 text-[var(--accent-ink)]">
          <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Đo đạc · Sửa chữa · Lỗi phát sinh</span>
        </span>
      ),
      icon: <ClipboardCheck className="w-5 h-5" />,
      tone: 'bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--accent-ink)]',
      onClick: () => document.getElementById('pm-action-queue')?.scrollIntoView({ behavior: 'smooth' }),
    },
  ]

  return (
    <div className="pm-dashboard min-w-0 space-y-5 break-words pb-10">
      <PageHeader
        title="Tổng quan Chỉ huy trưởng (PM)"
        subtitle="Điều hành bay khảo sát, thẩm định AI và điều phối đợt sửa chữa."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {isFetchingAny && !isInitialLoading && (
              <BackgroundRefreshPill label="Đang cập nhật dữ liệu..." />
            )}
            <ArcButton variant="secondary" size="sm" onClick={() => navigate('/pm/surveys/create')}>
              <PlaneTakeoff className="w-4 h-4" />
              <span>Lập kế hoạch bay</span>
            </ArcButton>
            <ArcButton variant="primary" size="sm" onClick={() => navigate('/pm/proposals')}>
              <PlusCircle className="w-4 h-4" />
              <span>Gom đợt sửa chữa mới</span>
            </ArcButton>
          </div>
        }
      />

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, idx) => (
          <StaggerReveal key={kpi.label} index={idx}>
            <div
              role={kpi.onClick ? 'button' : undefined}
              tabIndex={kpi.onClick ? 0 : undefined}
              onClick={kpi.onClick}
              onKeyDown={
                kpi.onClick
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        kpi.onClick!()
                      }
                    }
                  : undefined
              }
              className={`rg-holo-card p-5 h-full flex items-center justify-between gap-3 transition-all text-left ${
                kpi.onClick ? 'cursor-pointer hover:border-[#f97316]/60' : ''
              }`}
            >
              <div className="space-y-1.5 min-w-0">
                <span className="text-[11px] font-bold text-[var(--rg-text-muted)] uppercase tracking-wider block">
                  {kpi.label}
                </span>
                <div className="font-display text-3xl leading-tight font-extrabold text-[var(--rg-text)]">
                  {kpi.value != null ? (
                    <CountUpNumber value={kpi.value} />
                  ) : kpi.loading ? (
                    <span className="inline-block h-8 w-14 rounded-lg bg-[var(--surface-sunken)] animate-pulse align-middle" aria-label="Đang tải số liệu" />
                  ) : (
                    '—'
                  )}
                </div>
                <div className="text-[11px] font-medium pt-0.5">{kpi.sub}</div>
              </div>
              <div
                className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${kpi.tone}`}
              >
                {kpi.icon}
              </div>
            </div>
          </StaggerReveal>
        ))}
      </div>

      {/* Công việc cần PM xử lý & Tiến độ sửa chữa */}
      <div id="pm-action-queue" className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch min-w-0">
        <StaggerReveal index={4} className="min-w-0">
          <div className="rg-holo-card overflow-hidden h-full flex flex-col">
            <div className="px-5 py-4 border-b border-[var(--rg-border)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#f97316]/12 border border-[#f97316]/30 text-[#f97316] flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-sm text-[var(--rg-text)]">
                    Công việc cần PM thẩm định
                  </h3>
                  <p className="text-xs text-[var(--rg-text-muted)] mt-0.5">
                    Kết quả đo đạc, hồ sơ sửa chữa và lỗi phát sinh hiện trường đang chờ xử lý
                  </p>
                </div>
              </div>
              {pendingReviewCount != null && (
                <span className="px-2.5 py-1 text-xs font-mono font-bold rounded-lg bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] text-[var(--rg-text)]">
                  {pendingReviewCount} việc
                </span>
              )}
            </div>

            <div className="p-4 sm:p-5 flex-1 space-y-3 text-xs">
              {catalogQuery.isLoading || (hasCatalog && workQueueQuery.isLoading) ? (
                <div className="space-y-2.5" aria-label="Đang tải công việc cần xử lý">
                  <div className="h-12 rounded-xl bg-[var(--surface-sunken)] animate-pulse" />
                  <div className="h-12 rounded-xl bg-[var(--surface-sunken)] animate-pulse" />
                </div>
              ) : errors.workQueue ? (
                <ErrorState
                  title="Không tải được công việc cần thẩm định"
                  message={errors.workQueue}
                  onRetry={() => retrySection('workQueue')}
                />
              ) : (workQueue?.pendingMeasureReviews.length ?? 0) === 0 &&
                (workQueue?.pendingRepairReviews.length ?? 0) === 0 &&
                (workQueue?.pendingObservations.length ?? 0) === 0 ? (
                <EmptyState
                  embedded
                  title="Không có hồ sơ tồn đọng chờ PM thẩm định"
                  description="Tất cả kết quả đo đạc, hồ sơ sửa chữa và lỗi phát sinh hiện trường đã được xử lý."
                />
              ) : (
                <div className="rg-list-divide -mx-2">
                  {(workQueue?.pendingRepairReviews ?? []).slice(0, 4).map((item) => (
                    <div
                      key={item.itemId}
                      className="px-3 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-[var(--rg-row-hover)] transition-colors rounded-lg"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-[var(--rg-text)]">
                          Hồ sơ sửa chữa chờ PM thẩm định ({item.mode === 'FastTrack' ? 'Xử lý nhanh' : 'Thông thường'})
                        </div>
                        <TruncatedText text={item.projectName} compactName className="text-[11px] text-[var(--rg-text-muted)]" />
                      </div>
                      <ArcButton
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          navigate(
                            `/pm/acceptance/${encodeURIComponent(item.packageId)}?${new URLSearchParams({
                              projectId: item.projectId,
                              itemId: item.itemId,
                            }).toString()}`,
                          )
                        }
                      >
                        Mở nghiệm thu
                      </ArcButton>
                    </div>
                  ))}
                  {(workQueue?.pendingMeasureReviews ?? []).slice(0, 4).map((task) => (
                    <div
                      key={task.taskId}
                      className="px-3 py-3 flex items-center justify-between gap-3 hover:bg-[var(--rg-row-hover)] transition-colors rounded-lg"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-[var(--rg-text)] truncate" title={task.taskCode}>
                          Kết quả đo đạc chờ thẩm định ·{' '}
                          <span className="font-mono text-[#f97316]">
                            {task.taskCode.length > 18 ? `${task.taskCode.slice(0, 14)}…` : task.taskCode}
                          </span>
                        </div>
                        <TruncatedText text={task.projectName} compactName className="text-[11px] text-[var(--rg-text-muted)]" />
                      </div>
                      <ArcButton
                        variant="secondary"
                        size="sm"
                        className="shrink-0"
                        onClick={() =>
                          navigate(
                            `/pm/field-tasks?${new URLSearchParams({
                              projectId: task.projectId,
                              highlightCode: task.taskId,
                            }).toString()}`,
                          )
                        }
                      >
                        Thẩm định đo
                      </ArcButton>
                    </div>
                  ))}
                  {(workQueue?.pendingObservations ?? []).slice(0, 4).map((obs) => (
                    <div
                      key={obs.id}
                      className="px-3 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-[var(--rg-row-hover)] transition-colors rounded-lg"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-[var(--rg-text)]">
                          Lỗi phát sinh hiện trường chờ xem xét
                        </div>
                        <TruncatedText text={obs.projectName} compactName className="text-[11px] text-[var(--rg-text-muted)]" />
                      </div>
                      <ArcButton
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          navigate(
                            `/pm/defect-stock?${new URLSearchParams({
                              tab: 'pending',
                              projectId: obs.projectId,
                              observationId: obs.id,
                            }).toString()}`,
                          )
                        }
                      >
                        Xem hồ sơ
                      </ArcButton>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </StaggerReveal>

        <StaggerReveal index={5} className="min-w-0">
          {catalogQuery.isLoading || (hasCatalog && clocksQuery.isLoading) ? (
            <div className="rg-holo-card p-5 h-full space-y-3" aria-label="Đang tải đồng hồ điều hành">
              <div className="h-5 w-48 rounded bg-[var(--surface-sunken)] animate-pulse" />
              <div className="h-16 rounded-xl bg-[var(--surface-sunken)] animate-pulse" />
              <div className="h-16 rounded-xl bg-[var(--surface-sunken)] animate-pulse" />
            </div>
          ) : (
            <OperationalClocksWidget
              clocks={clocks}
              loading={clocksQuery.isLoading}
              error={errors.clocks}
              truncated={clocksTruncated}
              onRetry={() => retrySection('clocks')}
              onChanged={() => retrySection('clocks')}
            />
          )}
        </StaggerReveal>
      </div>

      {/* Tiến độ sửa chữa (theo hạng mục, tách biệt với số gói) */}
      <StaggerReveal index={6}>
        <div className="rg-holo-card p-5 space-y-3" data-testid="pm-repair-progress">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-sm text-[var(--rg-text)]">
                Tiến độ hạng mục sửa chữa
              </h3>
              <p className="text-xs text-[var(--rg-text-muted)]">
                Thống kê theo hạng mục đang hiệu lực (không tính hạng mục đã hủy)
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-[var(--rg-text-muted)]">
              <span>Đợt bay khảo sát: <strong className="text-[var(--rg-text)]">{errors.surveys ? '—' : surveysCount}</strong></span>
              <ArcButton variant="ghost" size="sm" onClick={() => navigate('/pm/surveys')}>
                <span>Mở Đợt bay</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </ArcButton>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Chờ phân công', value: workQueue?.repairProgress?.waitingAssign ?? null },
              { label: 'Đang thực hiện', value: workQueue?.repairProgress?.inProgress ?? null },
              { label: 'Chờ nghiệm thu', value: workQueue?.repairProgress?.waitingAcceptance ?? null },
              { label: 'Đã nghiệm thu', value: workQueue?.repairProgress?.confirmed ?? null },
            ].map((stage) => (
              <div
                key={stage.label}
                className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-3.5"
              >
                <span className="text-[11px] font-semibold text-[var(--rg-text-muted)] block">{stage.label}</span>
                <span className="font-display text-2xl font-extrabold text-[var(--rg-text)] tabular-nums mt-1 block">
                  {stage.value != null ? stage.value : workQueueQuery.isLoading ? '…' : '—'}
                </span>
                <span className="text-[11px] text-[var(--rg-text-muted)]">hạng mục</span>
              </div>
            ))}
          </div>
        </div>
      </StaggerReveal>

      {/* Main Grid: Phản ánh & Hồ sơ gói sửa chữa */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch min-w-0">
        {/* Hộp thư tiếp nhận */}
        <StaggerReveal index={7} className="min-w-0">
          <div className="rg-holo-card overflow-hidden h-full flex flex-col">
            <div className="px-5 py-4 border-b border-[var(--rg-border)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#f97316]/12 border border-[#f97316]/30 text-[#f97316] flex items-center justify-center shrink-0">
                  <Inbox className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display font-bold text-sm text-[var(--rg-text)]">
                    Hộp thư tiếp nhận &amp; Thẩm định
                  </h3>
                  <p className="text-xs text-[var(--rg-text-muted)] mt-0.5">
                    Phản ánh từ công dân để phân loại và xử lý trùng lặp
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!errors.citizenCases && (
                  <span className="px-2.5 py-1 text-xs font-mono font-bold rounded-lg bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] text-[var(--rg-text)]">
                    {citizenCases.length} ca
                  </span>
                )}
                <ArcButton variant="ghost" size="sm" onClick={() => navigate('/pm/ai-inbox')}>
                  <span>Xem tất cả</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </ArcButton>
              </div>
            </div>

            <div className="p-4 sm:p-5 flex-1">
              {citizenCasesQuery.isLoading ? (
                <div className="space-y-3" aria-label="Đang tải phản ánh">
                  <div className="h-14 rounded-xl bg-[var(--surface-sunken)] animate-pulse" />
                  <div className="h-14 rounded-xl bg-[var(--surface-sunken)] animate-pulse" />
                </div>
              ) : errors.citizenCases ? (
                <ErrorState
                  title="Không tải được phản ánh"
                  message={errors.citizenCases}
                  onRetry={() => retrySection('citizenCases')}
                />
              ) : citizenCases.length === 0 ? (
                <EmptyState
                  embedded
                  title="Không có ca phản ánh nào"
                  description="Hiện chưa có phản ánh mới cần chỉ huy trưởng kết luận."
                />
              ) : (
                <div className="rg-list-divide">
                  {citizenCases.slice(0, expandedInbox ? undefined : 3).map((item) => (
                    <div
                      key={item.id}
                      className="py-3.5 flex flex-wrap items-center justify-between gap-3 px-1.5 rounded-xl hover:bg-[var(--rg-row-hover)] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {item.image_url && (
                          <img
                            src={item.image_url}
                            alt=""
                            loading="lazy"
                            className="w-12 h-12 rounded-xl object-cover border border-[var(--rg-border)] shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#f97316]">
                              {item.code}
                            </span>
                            {renderSeverityBadge(item.severity)}
                          </div>
                          <div className="mt-1 space-y-0.5 text-xs min-w-0">
                            <TruncatedText
                              text={item.reporter_name}
                              compactName
                              className="font-medium text-[var(--foreground)]"
                            />
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                              {item.stationing && item.stationing !== 'Chưa có dữ liệu lý trình' && (
                                <span>Lý trình: {item.stationing}</span>
                              )}
                              {item.defect_title && <span className="truncate">{item.defect_title}</span>}
                            </div>
                          </div>
                        </div>
                      </div>

                      <ArcButton
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/pm/ai-inbox?caseId=${encodeURIComponent(item.id)}`)}
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>Xử lý</span>
                      </ArcButton>
                    </div>
                  ))}
                </div>
              )}

              {citizenCases.length > 3 && (
                <div className="pt-3">
                  <ArcButton
                    variant="ghost"
                    size="sm"
                    aria-expanded={expandedInbox}
                    onClick={() => setExpandedInbox((prev) => !prev)}
                  >
                    {expandedInbox ? 'Thu gọn' : `Xem thêm (${citizenCases.length - 3})`}
                  </ArcButton>
                </div>
              )}
            </div>
          </div>
        </StaggerReveal>

        {/* Đợt sửa chữa đang xử lý */}
        <StaggerReveal index={8} className="min-w-0">
          <div className="rg-holo-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--rg-border)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] text-[var(--rg-text-secondary)] flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-sm text-[var(--rg-text)]">
                    Hồ sơ đợt sửa chữa đang xử lý
                  </h3>
                  <p className="text-xs text-[var(--rg-text-muted)] mt-0.5">
                    Theo dõi trạng thái trình duyệt và khối lượng kỹ thuật thi công
                  </p>
                </div>
              </div>
              <ArcButton variant="ghost" size="sm" onClick={() => navigate('/pm/proposals')}>
                <span>Xem tất cả</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </ArcButton>
            </div>

            <div className="p-4 sm:p-5">
              {catalogQuery.isLoading || (hasCatalog && repairBatchesQuery.isLoading) ? (
                <div className="space-y-3" aria-label="Đang tải đợt sửa chữa">
                  <div className="h-16 rounded-xl bg-[var(--surface-sunken)] animate-pulse" />
                  <div className="h-16 rounded-xl bg-[var(--surface-sunken)] animate-pulse" />
                </div>
              ) : errors.repairBatches ? (
                <ErrorState
                  title="Không tải được đợt sửa chữa"
                  message={errors.repairBatches}
                  onRetry={() => retrySection('repairBatches')}
                />
              ) : repairBatches.length === 0 ? (
                <EmptyState
                  embedded
                  title="Chưa có đợt sửa chữa đang xử lý"
                  description="Tạo hoặc trình duyệt gói đề xuất để theo dõi tiến độ tại đây."
                />
              ) : (
                <div className="rg-list-divide">
                  {repairBatches.slice(0, expandedRepairs ? undefined : 3).map((batch) => (
                    <div
                      key={batch.id}
                      className="py-3.5 px-2 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-3 items-center hover:bg-[var(--rg-row-hover)] transition-colors rounded-lg"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0 xl:col-span-2">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-[#f97316] shrink-0" />
                          <span className="font-semibold text-sm text-[var(--rg-text)] font-mono break-all">
                            {batch.code}
                          </span>
                        </div>
                        {renderBatchStatusBadge(batch.status)}
                      </div>
                      <div className="text-sm text-[var(--rg-text)] font-medium min-w-0">
                        <TruncatedText text={batch.name} compactName />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--rg-text-secondary)]">
                        <span>Quy mô kỹ thuật:</span>
                        <span className="font-semibold text-[#f97316] font-mono">
                          {batch.item_count != null
                            ? `${batch.defect_count} khiếm khuyết · ${batch.item_count} hạng mục`
                            : batch.defect_count > 0
                            ? `${batch.defect_count} khiếm khuyết · Xem chi tiết`
                            : 'Xem chi tiết hạng mục'}
                        </span>
                      </div>
                      <div className="xl:col-start-3 xl:row-start-1 xl:row-span-2">
                        <ArcButton
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            const params = new URLSearchParams({ repairPackageId: batch.id })
                            if (batch.projectId) params.set('projectId', batch.projectId)
                            navigate(`/pm/proposals?${params.toString()}`)
                          }}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>
                            {batch.status === 'APPROVED' || batch.status === 'DECIDED'
                              ? 'Xem hồ sơ đã duyệt'
                              : batch.status === 'IN_PROGRESS' || batch.status === 'DISPATCHED'
                              ? 'Xem tiến độ thi công'
                              : batch.status === 'PENDING_APPROVAL' || batch.status === 'SUBMITTED'
                              ? 'Xem hồ sơ chờ duyệt'
                              : 'Xem chi tiết'}
                          </span>
                        </ArcButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {repairBatches.length > 3 && (
                <div className="pt-3">
                  <ArcButton
                    variant="ghost"
                    size="sm"
                    aria-expanded={expandedRepairs}
                    onClick={() => setExpandedRepairs((prev) => !prev)}
                  >
                    {expandedRepairs ? 'Thu gọn' : `Xem thêm (${repairBatches.length - 3})`}
                  </ArcButton>
                </div>
              )}
            </div>
          </div>
        </StaggerReveal>
      </div>
    </div>
  )
}

export default PMDashboard
