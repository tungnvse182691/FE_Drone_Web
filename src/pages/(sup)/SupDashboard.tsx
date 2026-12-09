import React from 'react'
import { useNavigate } from 'react-router-dom'

import type { SupDashboardData } from '../../api/services/supDashboardService'
import { readRepairItemCounts } from './risk-analytics/reportOverviewMetrics'
import { useSupDashboardState } from './dashboard/useSupDashboardState'
import { DashboardHeader } from './dashboard/DashboardHeader'
import { DashboardTopMetrics } from './dashboard/DashboardTopMetrics'
import { DashboardRightCards } from './dashboard/DashboardRightCards'
import { BackgroundRefreshPill, ErrorState, PartialFailureBanner, SkeletonLayout } from '../../components/ui/StateBlocks'

export const SupDashboard: React.FC = () => {
  const navigate = useNavigate()

  const {
    dashboardData,
    isLoading,
    loadError,
    selectedProject,
    setSelectedProject,
    isRefreshing,
    handleRefresh,
    resetFilters,
  } = useSupDashboardState()

  // Toàn bộ số liệu lấy từ BE (GET /projects, /projects/{id}/reports/summary|timeline), lọc theo dự án đang chọn.
  const projects = dashboardData?.projects ?? []
  const scopedProjects =
    selectedProject === 'ALL' ? projects : projects.filter((p) => p.projectId === selectedProject)
  const scopedIds = new Set(scopedProjects.map((p) => p.projectId))
  const totalActiveProjects = dashboardData
    ? scopedProjects.filter((p) => p.status === 'ACTIVE').length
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
  ].filter(Boolean) as string[]

  if (isLoading && !dashboardData) {
    return <SkeletonLayout variant="dashboard" />
  }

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
        projects={projects}
        asOfText={asOfText}
        isLoading={isLoading}
        onResetFilters={resetFilters}
        selectedProject={selectedProject}
        setSelectedProject={setSelectedProject}
        isRefreshing={isRefreshing}
        handleRefresh={handleRefresh}
      />

      <div className="space-y-5">
        <DashboardTopMetrics
          totalActiveProjects={totalActiveProjects}
          totalLengthMeters={totalLengthMeters}
          lengthIncomplete={overviewsReady && lengths.length < scopedProjects.length}
          expiringSoon={expiringSoon}
          openDefects={openDefects}
          isLoading={isLoading}
          onNavigateProjects={() => navigate('/sup/projects')}
          onNavigateProposals={() =>
            navigate(selectedProject === 'ALL' ? '/sup/proposals' : `/sup/proposals?projectId=${encodeURIComponent(selectedProject)}`)
          }
        />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          <DashboardRightCards
            repairItems={dashboardData && !isLoading ? repairItems : null}
            activities={activities}
            isLoading={isLoading}
            onNavigateAuditTrail={() => navigate('/sup/audit-trail')}
            onNavigateAcceptance={() =>
              navigate(selectedProject === 'ALL' ? '/sup/acceptance' : `/sup/acceptance?projectId=${encodeURIComponent(selectedProject)}`)
            }
          />
        </div>
      </div>
    </div>
  )
}
