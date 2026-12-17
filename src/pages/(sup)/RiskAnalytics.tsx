import {ReportingMetricsPanel,useProjectReporting} from './risk-analytics/ReportingMetricsPanel'
// @refresh reset
import React from 'react'
import { useSearchParams } from 'react-router-dom'
import './risk-analytics/officeReporting.css'
import { useRiskAnalyticsState } from './risk-analytics/useRiskAnalyticsState'
import { RiskHeader } from './risk-analytics/RiskHeader'
import { AsyncExportWorkerCard } from './risk-analytics/AsyncExportWorkerCard'
import { ExportRecordRow } from './risk-analytics/ExportRecordRow'
import { LegalAuditStrip } from './risk-analytics/LegalAuditStrip'
import { RiskDeteriorationSection } from './risk-analytics/RiskDeteriorationSection'
import { RiskModals } from './risk-analytics/RiskModals'
import { DefectStatisticsPanel } from './risk-analytics/DefectStatisticsPanel'
import { SortableTh, TablePagination } from '../../components/ui/DataTable'
import { BackgroundRefreshPill, EmptyState, ErrorState } from '../../components/ui/StateBlocks'
import { Button as ArcButton } from '@/components/arc/button/button'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'

export function RiskAnalytics() {
  const [params] = useSearchParams()
  const project = params.get('projectId') || 'ALL'
  return <RiskAnalyticsPage key={project} requestedProject={project} />
}

function RiskAnalyticsPage({ requestedProject }: { requestedProject: string }) {
  const isPM = useAuthStore((s) => s.user?.role) === RoleCode.PROJECT_MANAGER
  const {
    bindReportingGeometry,apiError,detailError,exportBusy,held,journalError,
    projects,
    projectsConfig,
    projectUnavailable,
    selectedProject,
    setSelectedProject,
    selectedTimeRange,
    setSelectedTimeRange,
    statusFilter,
    setStatusFilter,
    searchQuery,
    setSearchQuery,
    sortField,
    setSortField,
    sortAsc,
    setSortAsc,
    isRefreshing,
    currentProject,
    activeJob,
    exportRecords,
    isExportModalOpen,
    setIsExportModalOpen,
    isPreviewModalOpen,
    setIsPreviewModalOpen,
    isTimeRangeModalOpen,
    setIsTimeRangeModalOpen,
    selectedRecordForDetail,
    setSelectedRecordForDetail,
    exportForm,
    setExportForm,
    showToast,
    processedRecords,
    rpt06Segments,
    activeSegmentId,
    activeSegment,
    mapContainerRef,
    mapLayer,
    setMapLayer,
    handleFocusSegment,
    handleZoomIn,
    handleZoomOut,
    handleFitBounds,
    handleToggleSort,
    handleCreateExportJob,
    handleCancelActiveJob,
    handleDeleteRecord,
    handleRetryRecord,
    handleDownloadFile,
    handleRefresh,
    resetFilters
  } = useRiskAnalyticsState(requestedProject)
  const reporting=useProjectReporting(selectedProject)
  React.useEffect(()=>{const g=reporting.geometry.value,f=reporting.filters;bindReportingGeometry(g?{...g,routes:g.routes.filter(r=>!f.routeVersionId||r.id===f.routeVersionId),segments:g.segments.filter(s=>(!f.routeVersionId||s.routeVersionId===f.routeVersionId)&&(!f.segmentSetId||s.segmentSetId===f.segmentSetId)&&(!f.segmentIds?.length||f.segmentIds.includes(s.id)))}:null)},[reporting.geometry.value,reporting.filters,bindReportingGeometry])

  const [exportPage, setExportPage] = React.useState(1)
  const exportPageSize = 10
  const exportTotalPages = Math.max(1, Math.ceil(processedRecords.length / exportPageSize))
  const safeExportPage = Math.min(exportPage, exportTotalPages)
  const pagedExports = processedRecords.slice((safeExportPage - 1) * exportPageSize, safeExportPage * exportPageSize)

  return (
    <div className="space-y-6 pb-16">
      {isRefreshing && (
        <div className="flex justify-end">
          <BackgroundRefreshPill label="Đang đồng bộ hồ sơ xuất & phân tích rủi ro..." />
        </div>
      )}

      {/* Header & Filter Controls */}
      {projectUnavailable && <ErrorState title="Dự án nằm ngoài phạm vi tài khoản" message="Chọn dự án được cấp quyền để xem báo cáo." />}
      {(apiError || journalError) && (
        <ErrorState
          title="Không tải được dữ liệu phân tích rủi ro"
          message={apiError || journalError}
          onRetry={handleRefresh}
        />
      )}
      <RiskHeader
        currentProject={currentProject}
        isRefreshing={isRefreshing}
        handleRefresh={handleRefresh}
        setIsTimeRangeModalOpen={setIsTimeRangeModalOpen}
        setIsExportModalOpen={setIsExportModalOpen}
        selectedProject={selectedProject}
        setSelectedProject={setSelectedProject}
        selectedTimeRange={selectedTimeRange}
        setSelectedTimeRange={setSelectedTimeRange}
        sortField={sortField}
        setSortField={setSortField}
        sortAsc={sortAsc}
        setSortAsc={setSortAsc}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        resetFilters={resetFilters}
        showToast={showToast}
        projects={projects}
        projectsConfig={projectsConfig}
      />

      {/* KPI METRICS (BỘ 4 THẺ CÓ ĐIỂM NHẤN THEO SPEC B2) */}
      <div className="space-y-5">
        <ReportingMetricsPanel project={selectedProject} data={reporting} />
        {isPM && selectedProject && selectedProject !== 'ALL' && <DefectStatisticsPanel projectId={selectedProject} />}
        {/* ASYNC EXPORT WORKER QUEUE CARD */}
        <AsyncExportWorkerCard
          currentProject={currentProject}
          activeJob={activeJob}
          handleCancelActiveJob={handleCancelActiveJob}
          handleDownloadFile={handleDownloadFile}
          processedRecords={processedRecords}
          exportRecords={exportRecords}
          setSelectedRecordForDetail={setSelectedRecordForDetail}
          setIsPreviewModalOpen={setIsPreviewModalOpen}
        />
      </div>

      {/* RPT-06: GIS Risk Map & Deterioration Progression by Chainage Km */}
      <RiskDeteriorationSection
        loading={reporting.geometry.loading}
        error={reporting.geometry.error}
        warnings={reporting.geometry.value?.warnings}
        hasMapGeometry={!!reporting.geometry.value?.routes.some(r=>(!reporting.filters.routeVersionId||r.id===reporting.filters.routeVersionId)&&r.coordinates.length>1)}
        segments={rpt06Segments}
        activeSegmentId={activeSegmentId}
        activeSegment={activeSegment}
        mapContainerRef={mapContainerRef}
        mapLayer={mapLayer}
        setMapLayer={setMapLayer}
        onFocusSegment={handleFocusSegment}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onFitBounds={handleFitBounds}
        projectName={currentProject.name}
      />

      {/* DANH MỤC HỒ SƠ GIẢI TRÌNH ĐÃ KẾT XUẤT */}
      <div className="space-y-4">
        <div className="office-reporting-panel overflow-hidden flex flex-col">

          {/* Table Header & Controls */}
          <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[var(--border)]">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="font-headline text-lg font-bold">
                  Danh mục hồ sơ giải trình đã kết xuất
                </h2>
                <span className="px-3 py-0.5 rounded-full bg-orange-500/15 text-orange-400 text-xs font-bold border border-orange-500/30">
                  {processedRecords.length} / {exportRecords.length} gói
                </span>
              </div>
              <p className="text-xs opacity-75">
                Hồ sơ hoàn công, biên bản đối chứng nghiệm thu và gói bằng chứng số
              </p>
            </div>

            <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
              <ArcButton
                onClick={handleRefresh}
                type="button"
                variant="secondary"
                size="sm"
                className="gap-1.5"
              >
                <span className={`material-symbols-outlined text-[15px] ${isRefreshing ? 'animate-spin text-orange-400' : ''}`}>
                  refresh
                </span>
                <span>Làm mới danh sách</span>
              </ArcButton>
            </div>
          </div>

          {/* Data Table */}
          <div className="rg-table-wrap overflow-x-auto w-full">
            <table className="rg-table w-full text-left text-xs">
              <thead>
                <tr>
                  <th className="w-12 text-center">STT</th>
                  <SortableTh
                    label="Mã hồ sơ"
                    active={sortField === 'code'}
                    direction={sortAsc ? 'asc' : 'desc'}
                    onSort={() => handleToggleSort('code')}
                  />
                  <th>Loại chứng từ</th>
                  <SortableTh
                    label="Lý trình đoạn tuyến"
                    active={sortField === 'scope_display'}
                    direction={sortAsc ? 'asc' : 'desc'}
                    onSort={() => handleToggleSort('scope_display')}
                  />
                  <SortableTh
                    label="Thời gian chốt"
                    active={sortField === 'as_of_timestamp'}
                    direction={sortAsc ? 'asc' : 'desc'}
                    onSort={() => handleToggleSort('as_of_timestamp')}
                  />
                  <SortableTh
                    label="Dung lượng & Định dạng"
                    active={sortField === 'file_size_mb'}
                    direction={sortAsc ? 'asc' : 'desc'}
                    onSort={() => handleToggleSort('file_size_mb')}
                  />
                  <SortableTh
                    label="Trạng thái"
                    active={sortField === 'status'}
                    direction={sortAsc ? 'asc' : 'desc'}
                    onSort={() => handleToggleSort('status')}
                  />
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {processedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6">
                      <EmptyState
                        title={apiError ? 'Không tải được danh mục export' : selectedProject === 'ALL' ? 'Chọn dự án để đọc hồ sơ' : 'Không tìm thấy hồ sơ phù hợp với bộ lọc hiện tại'}
                        description='Hãy thử đổi dự án, điều chỉnh kỳ báo cáo hoặc nhấn "Đặt lại".'
                        icon="folder_open"
                      />
                    </td>
                  </tr>
                ) : (
                  pagedExports.map((record, i) => (
                    <ExportRecordRow
                      key={record.id}
                      index={(safeExportPage - 1) * exportPageSize + i}
                      record={record}
                      onDownloadFile={handleDownloadFile}
                      onSelectDetail={setSelectedRecordForDetail}
                      onRetry={handleRetryRecord}
                      onDelete={handleDeleteRecord}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            currentPage={safeExportPage}
            totalPages={exportTotalPages}
            totalItems={processedRecords.length}
            onPageChange={setExportPage}
            unitLabel="gói"
          />
        </div>

        {/* LEGAL & SECURITY AUDIT STRIP */}
        <LegalAuditStrip />
      </div>

      {/* All Modal Windows */}
      <RiskModals
        busy={exportBusy} pending={!!held} received={!!held?.received} journalKey={held?.key} error={apiError||journalError} detailError={detailError}
        isExportModalOpen={isExportModalOpen}
        setIsExportModalOpen={setIsExportModalOpen}
        exportForm={exportForm}
        setExportForm={setExportForm}
        handleCreateExportJob={handleCreateExportJob}
        isPreviewModalOpen={isPreviewModalOpen}
        setIsPreviewModalOpen={setIsPreviewModalOpen}
        selectedRecordForDetail={selectedRecordForDetail}
        handleDownloadFile={handleDownloadFile}
        isTimeRangeModalOpen={isTimeRangeModalOpen}
        setIsTimeRangeModalOpen={setIsTimeRangeModalOpen}
        showToast={showToast}
      />
    </div>
  )
}

