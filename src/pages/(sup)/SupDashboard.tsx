import React from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckSquare, ClipboardCheck, AlarmClock } from 'lucide-react'

import type { SupDashboardData } from '../../api/services/supDashboardService'
import { readRepairItemCounts } from './risk-analytics/reportOverviewMetrics'
import { useSupDashboardState } from './dashboard/useSupDashboardState'
import { DashboardHeader } from './dashboard/DashboardHeader'
import { DashboardTopMetrics } from './dashboard/DashboardTopMetrics'
import { DashboardRightCards } from './dashboard/DashboardRightCards'
import { Button as ArcButton } from '@/components/arc/button/button'
import { BackgroundRefreshPill, EmptyState, ErrorState, PartialFailureBanner, SkeletonLayout } from '../../components/ui/StateBlocks'
import { TruncatedText } from '../../components/ui/TruncatedText'
import { truncateKmDisplay } from '../../utils/projectDistanceDisplay'

export const SupDashboard: React.FC = () => {
  const navigate = useNavigate()

  const {
    dashboardData,
    workQueue,
    workQueueLoading,
    workQueueError,
    isLoading,
    loadError,
    selectedProject,
    isRefreshing,
    handleRefresh,
  } = useSupDashboardState()

  // Toàn bộ số liệu lấy từ BE, lọc theo dự án đang chọn.
  const projects = dashboardData?.projects ?? []
  const scopedProjects =
    selectedProject === 'ALL' ? projects : projects.filter((p) => p.projectId === selectedProject)
  const scopedIds = new Set(scopedProjects.map((p) => p.projectId))
  const totalActiveProjects = dashboardData
    ? scopedProjects.filter((p) => p.status === 'ACTIVE').length
    : null

  const scopedApprovals = workQueue && !workQueue.errors.repairs
    ? workQueue.pendingNormalApprovals.filter((it) => scopedIds.has(it.projectId))
    : null
  const scopedAcceptances = workQueue && !workQueue.errors.repairs
    ? workQueue.pendingNormalAcceptances.filter((it) => scopedIds.has(it.projectId))
    : null
  const scopedOverdueClocks = workQueue && !workQueue.errors.clocks
    ? workQueue.overdueSupClocks.filter((c) => scopedIds.has(c.projectId))
    : null

  const repairCounts = dashboardData && !dashboardData.errors.summaries
    ? scopedProjects.map((p) => {
        const metrics = dashboardData.summaries[p.projectId]?.metrics
        return metrics ? readRepairItemCounts(metrics.filter((m) => m.code === 'repairItemsByStatus')) : null
      })
    : null
  const repairItems = repairCounts && repairCounts.every((counts) => counts !== null)
    ? repairCounts.reduce(
        (sum, counts) => ({ confirmed: sum.confirmed + counts!.confirmed, other: sum.other + counts!.other }),
        { confirmed: 0, other: 0 },
      )
    : null

  const activities = (dashboardData?.activities ?? [])
    .filter((a) => scopedIds.has(a.projectId))
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
    .slice(0, 5)

  const overviews = scopedProjects
    .map((p) => dashboardData?.overviews[p.projectId])
    .filter(Boolean) as NonNullable<SupDashboardData['overviews'][string]>[]
  const overviewsReady =
    !!dashboardData && !dashboardData.errors.overviews && overviews.length === scopedProjects.length
  const lengths = overviews.filter(
    (o) => o.lengthAvailability === 'AVAILABLE' && typeof o.totalLengthMeters === 'number',
  )
  const totalLengthMeters =
    overviewsReady && lengths.length > 0
      ? lengths.reduce((s, o) => s + (o.totalLengthMeters as number), 0)
      : null
  const defectMetrics = overviews.map((o) => o.openDefects)
  const openDefects =
    overviewsReady &&
    defectMetrics.every((m) => m?.availability === 'AVAILABLE' && typeof m.value === 'number')
      ? defectMetrics.reduce((s, m) => s + (m!.value as number), 0)
      : null
  const soon = Date.now() + 30 * 86400000
  const expiringSoon = overviewsReady
    ? overviews.filter((o) =>
        (o.warranties || []).some(
          (w) => w.endDate && Date.parse(w.endDate) >= Date.now() && Date.parse(w.endDate) <= soon,
        ),
      ).length
    : null

  const asOfText = dashboardData?.asOf
    ? new Date(dashboardData.asOf).toLocaleString('vi-VN', { hour12: false })
    : null

  const dashboardErrors = [
    loadError && `Không tải được dữ liệu tổng quan: ${loadError}`,
    dashboardData?.errors.projects && `Danh sách dự án: ${dashboardData.errors.projects}`,
    dashboardData?.errors.overviews && `Tổng quan dự án: ${dashboardData.errors.overviews}`,
    dashboardData?.errors.summaries && `Báo cáo tổng hợp: ${dashboardData.errors.summaries}`,
    dashboardData?.errors.timeline && `Hoạt động gần đây: ${dashboardData.errors.timeline}`,
    workQueueError && `Hồ sơ chờ Giám sát xử lý: ${workQueueError}`,
    workQueue?.errors.repairs,
    workQueue?.errors.clocks,
  ].filter(Boolean) as string[]

  if (isLoading && !dashboardData) {
    return <SkeletonLayout variant="dashboard" />
  }

  const projectQuery = selectedProject === 'ALL' ? '' : `?projectId=${encodeURIComponent(selectedProject)}`
  const totalActionItems =
    (scopedApprovals?.length ?? 0) + (scopedAcceptances?.length ?? 0) + (scopedOverdueClocks?.length ?? 0)

  return (
    <div className="space-y-6 pb-12 text-[var(--rg-text)]">
      {isRefreshing && (
        <div className="flex justify-end">
          <BackgroundRefreshPill label="Đang cập nhật dữ liệu tổng quan..." />
        </div>
      )}

      {dashboardErrors.length > 0 && (
        dashboardData ? (
          <PartialFailureBanner
            title="Một số nguồn dữ liệu Dashboard chưa phản hồi"
            message={dashboardErrors.join(' · ')}
            onRetry={handleRefresh}
          />
        ) : (
          <ErrorState
            title="Một số nguồn dữ liệu Dashboard chưa phản hồi"
            message={dashboardErrors.join(' · ')}
            onRetry={handleRefresh}
          />
        )
      )}

      <DashboardHeader
        asOfText={asOfText}
        isLoading={isLoading}
        selectedProject={selectedProject}
        isRefreshing={isRefreshing}
        handleRefresh={handleRefresh}
      />

      <div className="space-y-5">
        <DashboardTopMetrics
          pendingNormalApprovals={scopedApprovals ? scopedApprovals.length : null}
          pendingNormalAcceptances={scopedAcceptances ? scopedAcceptances.length : null}
          totalActiveProjects={totalActiveProjects}
          overdueSupClocks={scopedOverdueClocks ? scopedOverdueClocks.length : null}
          isLoading={isLoading}
          workQueueLoading={workQueueLoading}
          onNavigateProposals={() => navigate(`/sup/proposals${projectQuery}`)}
          onNavigateAcceptance={() => navigate(`/sup/acceptance${projectQuery}`)}
          onNavigateProjects={() => navigate('/sup/projects')}
          onScrollToActionQueue={() => document.getElementById('sup-action-queue')?.scrollIntoView({ behavior: 'smooth' })}
        />

        {/* Ưu tiên hàng đầu: Hồ sơ cần Giám sát xử lý */}
        <section id="sup-action-queue" data-testid="sup-action-queue" className="rg-holo-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rg-border)] pb-3">
            <div>
              <h2 className="font-display font-bold text-sm text-[var(--rg-text)]">
                Hồ sơ cần Giám sát xử lý
              </h2>
              <p className="text-xs text-[var(--rg-text-muted)]">
                Phê duyệt hạng mục Normal, xác nhận nghiệm thu Normal và nghĩa vụ quá hạn thuộc trách nhiệm Giám sát
              </p>
            </div>
            {!workQueueLoading && (
              <span className="px-2.5 py-1 text-xs font-mono font-bold rounded-lg bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] text-[var(--rg-text)]">
                {totalActionItems} việc
              </span>
            )}
          </div>

          {workQueueLoading ? (
            <div className="space-y-2.5" aria-label="Đang tải hồ sơ chờ Giám sát">
              <div className="h-12 rounded-xl bg-[var(--surface-sunken)] animate-pulse" />
              <div className="h-12 rounded-xl bg-[var(--surface-sunken)] animate-pulse" />
            </div>
          ) : totalActionItems === 0 ? (
            <EmptyState
              embedded
              title="Không có hồ sơ tồn đọng cần Giám sát xử lý"
              description="Các đề xuất Normal chờ phê duyệt, hồ sơ Normal chờ nghiệm thu và nghĩa vụ quá hạn đều đã hoàn tất."
            />
          ) : (
            <div className="rg-list-divide text-xs -mx-2">
              {(scopedApprovals ?? []).slice(0, 5).map((item) => (
                <div
                  key={`approve-${item.itemId}`}
                  className="px-3 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[var(--rg-row-hover)] transition-colors rounded-lg"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <CheckSquare className="w-4 h-4 text-[#f97316] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[var(--rg-text)]">
                        Phê duyệt hạng mục sửa chữa thông thường
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--rg-text-muted)] min-w-0">
                        <div className="min-w-0 flex-1">
                          <TruncatedText text={item.projectName} compactName className="text-[11px] text-[var(--rg-text-muted)]" />
                        </div>
                        <span className="font-mono shrink-0">{item.projectCode}</span>
                      </div>
                    </div>
                  </div>
                  <ArcButton
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      navigate(
                        `/sup/proposals?${new URLSearchParams({
                          projectId: item.projectId,
                          repairPackageId: item.packageId,
                        }).toString()}`,
                      )
                    }
                  >
                    Phê duyệt
                  </ArcButton>
                </div>
              ))}

              {(scopedAcceptances ?? []).slice(0, 5).map((item) => (
                <div
                  key={`accept-${item.itemId}`}
                  className="px-3 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[var(--rg-row-hover)] transition-colors rounded-lg"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <ClipboardCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[var(--rg-text)]">
                        Xác nhận nghiệm thu cuối (Normal)
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--rg-text-muted)] min-w-0">
                        <div className="min-w-0 flex-1">
                          <TruncatedText text={item.projectName} compactName className="text-[11px] text-[var(--rg-text-muted)]" />
                        </div>
                        <span className="font-mono shrink-0">{item.projectCode}</span>
                      </div>
                    </div>
                  </div>
                  <ArcButton
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      navigate(
                        `/sup/acceptance/${encodeURIComponent(item.packageId)}?${new URLSearchParams({
                          projectId: item.projectId,
                          itemId: item.itemId,
                        }).toString()}`,
                      )
                    }
                  >
                    Nghiệm thu
                  </ArcButton>
                </div>
              ))}

              {(scopedOverdueClocks ?? []).slice(0, 5).map((clock) => (
                <div
                  key={`clock-${clock.id}`}
                  className="px-3 py-3 bg-rose-500/8 flex flex-wrap items-center justify-between gap-3 rounded-lg"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <AlarmClock className="w-4 h-4 text-rose-500 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[var(--rg-text)]">
                        {clock.kind === 'SupervisorInitialApproval'
                          ? 'Quá hạn phê duyệt ban đầu (Normal)'
                          : 'Quá hạn xác nhận nghiệm thu cuối (Normal)'}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--rg-text-muted)] min-w-0">
                        <div className="min-w-0 flex-1">
                          <TruncatedText text={clock.projectName} compactName className="text-[11px] text-[var(--rg-text-muted)]" />
                        </div>
                        <span className="font-mono shrink-0">Hạn: {new Date(clock.currentDueAt).toLocaleString('vi-VN', { hour12: false })}</span>
                      </div>
                    </div>
                  </div>
                  <ArcButton
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      navigate(
                        clock.kind === 'SupervisorInitialApproval'
                          ? `/sup/proposals?projectId=${encodeURIComponent(clock.projectId)}`
                          : `/sup/acceptance?projectId=${encodeURIComponent(clock.projectId)}`,
                      )
                    }
                  >
                    Kiểm tra hồ sơ
                  </ArcButton>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Tiến độ sửa chữa & Hoạt động gần đây */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          <DashboardRightCards
            repairItems={dashboardData && !isLoading ? repairItems : null}
            activities={activities}
            isLoading={isLoading}
            onNavigateAuditTrail={() => navigate('/sup/audit-trail')}
            onNavigateAcceptance={() => navigate(`/sup/acceptance${projectQuery}`)}
          />
        </div>

        {/* Thống kê tổng quan phụ (không điều hướng sai đích) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs" data-testid="sup-secondary-stats">
          <div className="rg-holo-card p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rg-text-muted)] block">
              Khiếm khuyết đang mở
            </span>
            <span className="font-display text-2xl font-extrabold text-[var(--rg-text)] tabular-nums mt-1 block">
              {openDefects != null ? openDefects : isLoading ? '…' : '—'}
            </span>
            <span className="text-[11px] text-[var(--rg-text-muted)]">
              Tổng khiếm khuyết đang mở trên phạm vi dự án chọn
            </span>
          </div>
          <div className="rg-holo-card p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rg-text-muted)] block">
              Dự án sắp hết hạn (≤30 ngày)
            </span>
            <span className="font-display text-2xl font-extrabold text-[var(--rg-text)] tabular-nums mt-1 block">
              {expiringSoon != null ? expiringSoon : isLoading ? '…' : '—'}
            </span>
            <span className="text-[11px] text-[var(--rg-text-muted)]">
              Theo ngày kết thúc hiệu lực bảo hành
            </span>
          </div>
          <div className="rg-holo-card p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rg-text-muted)] block">
              Tổng chiều dài tuyến hiện hành
            </span>
            <span className="font-display text-2xl font-extrabold text-[var(--rg-text)] tabular-nums mt-1 block">
              {totalLengthMeters != null ? `${truncateKmDisplay(totalLengthMeters / 1000)} km` : isLoading ? '…' : '—'}
            </span>
            <span className="text-[11px] text-[var(--rg-text-muted)]">
              {overviewsReady && lengths.length < scopedProjects.length ? 'Một số dự án chưa có dữ liệu tuyến' : 'Theo dữ liệu tim tuyến hiện hành'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
