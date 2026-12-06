import {projectListMetrics,nearWarrantyEnd,pendingRouteReview} from '../../utils/projectListMetrics'
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  projectCatalogQuery,
  projectListKey,
  projectOverviewsQuery,
} from '../../api/services/projectQueries'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { projectService, personnelService } from '../../api/services'
import { useToastStore } from '../../store/toastStore'
import {
  BackgroundRefreshPill,
  EmptyState,
  ErrorState,
  NoSearchResultsState,
  PartialFailureBanner,
  SkeletonLayout,
} from '../../components/ui/StateBlocks'
import {
  HubProject,
  ProjectFilterTab,
  ProjectViewMode,
  ProjectKpiStats
} from './projects/types'
import { ProjectListHeader } from './projects/ProjectListHeader'
import { ProjectListKpis } from './projects/ProjectListKpis'
import { ProjectListFilters } from './projects/ProjectListFilters'
import { ProjectGridView } from './projects/ProjectGridView'
import { ProjectTableView } from './projects/ProjectTableView'
import { CreateProjectModal, PmOption } from './projects/CreateProjectModal'
import { CloseProjectModal } from './projects/CloseProjectModal'
import { projectClosureQuery } from './projects/projectClosureQuery'
import { EditProjectModal } from './projects/EditProjectModal'

export type { HubProject }

export const ProjectList: React.FC = () => {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)

  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'

  const queryClient = useQueryClient()
  const projectKey = projectListKey(authEpoch, user?.id, user?.role)

  // 1. Instant lightweight project catalog (shared cache with Dashboard, Proposals, AI Inbox, Prefetch)
  const catalogQuery = useQuery({
    ...projectCatalogQuery(authEpoch, user?.id, user?.role),
    enabled: !!user,
  })
  const catalogIds = useMemo(
    () => (catalogQuery.data ?? []).map((p) => p.id),
    [catalogQuery.data],
  )

  // 2. Shared batch project overviews (1 request for up to 100 projects; shared with SupDashboard)
  const overviewsQuery = useQuery({
    ...projectOverviewsQuery(authEpoch, user?.id, user?.role, catalogIds),
    enabled: !!user && catalogIds.length > 0,
  })

  // 3. Non-blocking background enrichment (work-package, geometry, PM, repair packages)
  // Never blocks initial project cards when catalogQuery is already available.
  const list = useQuery({
    queryKey: projectKey,
    queryFn: ({ signal }) => projectService.fetchProjectsUncached(undefined, signal),
    enabled: !!user && catalogQuery.data !== undefined,
  })

  const projects: HubProject[] = useMemo(() => {
    if (list.data) return list.data
    if (!catalogQuery.data) return []
    const overviews = overviewsQuery.data ?? {}
    return catalogQuery.data.map((base) => {
      const ov = overviews[base.id]
      if (!ov) return base
      const lengthKm =
        ov.lengthAvailability === 'AVAILABLE' && typeof ov.totalLengthMeters === 'number'
          ? Math.round((ov.totalLengthMeters / 1000) * 100) / 100
          : base.length_km
      const openDefects =
        ov.openDefects?.availability === 'AVAILABLE' && typeof ov.openDefects.value === 'number'
          ? ov.openDefects.value
          : base.open_defects
      const locality =
        typeof ov.locality === 'string' && ov.locality.trim() ? ov.locality.trim() : base.region
      const activeWarranty = (ov.warranties || []).find((w) => w.endDate)
      return {
        ...base,
        region: locality,
        engineering_utm_srid: ov.engineeringUtmSrid ?? base.engineering_utm_srid,
        length_km: lengthKm,
        open_defects: openDefects,
        handover_date: activeWarranty?.handoverDate || base.handover_date,
        warranty_start_date: activeWarranty?.startDate || base.warranty_start_date,
        warranty_end_date: activeWarranty?.endDate || base.warranty_end_date,
      }
    })
  }, [list.data, catalogQuery.data, overviewsQuery.data])

  const isLoading = catalogQuery.isPending && !list.data
  const loadError =
    catalogQuery.isError && !list.data
      ? 'Không thể tải danh sách dự án. Vui lòng thử lại.'
      : null
  const loadProjects = useCallback(() => {
    void catalogQuery.refetch()
    return list.refetch()
  }, [catalogQuery, list])
  const refreshCatalog = () => {
    const queryKey = ['project-catalog', authEpoch, user?.id, user?.role]
    void queryClient.cancelQueries({ queryKey })
    void queryClient.invalidateQueries({ queryKey })
    void queryClient.invalidateQueries({ queryKey: ['project-overviews', authEpoch, user?.id, user?.role] })
  }

  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])

  // Đồng bộ reactive qua Event Bus (invalidate có kiểm soát thay vì ép refetch liên tục)
  useEffect(() => {
    const handleStateChange = () => {
      void queryClient.invalidateQueries({ queryKey: ['project-catalog', authEpoch, user?.id, user?.role] })
      void queryClient.invalidateQueries({ queryKey: projectKey })
    }
    window.addEventListener('roadguard_state_change', handleStateChange)
    return () => window.removeEventListener('roadguard_state_change', handleStateChange)
  }, [queryClient, authEpoch, user?.id, user?.role, projectKey])

  const [filterTab, setFilterTab] = useState<ProjectFilterTab>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState<ProjectViewMode>('grid')

  // Toast feedback
  const showToast = useCallback((msg: string) => {
    useToastStore.getState().success(msg)
  }, [])

  // Danh mục PM thật lấy trực tiếp từ CSDL Backend Candidate3
  const [dbPms, setDbPms] = useState<PmOption[]>([])

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [pmLoading, setPmLoading] = useState(true)
  const [pmError, setPmError] = useState<string | null>(null)
  const pmRequest = useRef(0)
  const loadPms = useCallback(async () => {
    const request = ++pmRequest.current
    const current = () => request === pmRequest.current && useAuthStore.getState().authEpoch === authEpoch
    if (!isSupervisor) { setDbPms([]); return }
    setPmLoading(true)
    setPmError(null)
    try {
      const users = await personnelService.fetchStaffDirectory({ role: 'PM', status: 'ACTIVE' })
      if (current()) setDbPms(users.filter(u => (u.role === 'PM' || u.role === 'PROJECT_MANAGER') && u.status === 'ACTIVE').map(u => ({
        id: u.userId, name: u.displayName || 'Chưa cập nhật tên', email: u.email || '', status: u.status!
      })))
    } catch {
      if (current()) { setDbPms([]); setPmError('Không tải được danh sách PM đủ điều kiện. Vui lòng thử lại.') }
    } finally { if (current()) setPmLoading(false) }
  }, [authEpoch, isSupervisor])
  useEffect(() => {
    setDbPms([])
    if (!isModalOpen || !isSupervisor) return
    void loadPms()
    return () => { pmRequest.current++ }
  }, [isModalOpen, isSupervisor, loadPms])
  const availablePms = dbPms

  // Modal Khởi tạo dự án mới (Bước SUP-01: DA01, BR-01, FR-04)
  const [newProjectName, setNewProjectName] = useState('')
  const [newProjectCode, setNewProjectCode] = useState('')
  const [newProjectRegion, setNewProjectRegion] = useState('')
  const [newProjectPM, setNewProjectPM] = useState('')
  const [newStartDate, setNewStartDate] = useState(() => new Date().toISOString().split('T')[0])
  const [newEndDate, setNewEndDate] = useState(() => {
    const d = new Date()
    d.setFullYear(d.getFullYear() + 3)
    return d.toISOString().split('T')[0]
  })
  const [handoverFile, setHandoverFile] = useState<File | null>(null)
  const [stepLabel, setStepLabel] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [createErrorMessage, setCreateErrorMessage] = useState<string | null>(null)

  const [newEngineeringCrs, setNewEngineeringCrs] = useState('')
  const [pendingCreate, setPendingCreate] = useState(false)
  const [receivedCreate, setReceivedCreate] = useState(false)

  // Reset form sạch khi mở modal tạo mới (dứt khoát không để mock data)
  const handleOpenCreateModal = () => {
    let pending: ReturnType<typeof projectService.pendingProjectCreate>
    try { pending = projectService.pendingProjectCreate() }
    catch (error: any) { showToast(error.message || 'Chưa đối chiếu được yêu cầu tạo dự án trước.'); return }
    setPendingCreate(!!pending)
    setReceivedCreate(!!pending?.hasReceipt)
    if (pending) {
      setNewEngineeringCrs(pending.body.engineeringUtmSrid == null ? '' : String(pending.body.engineeringUtmSrid))
      setNewProjectName(pending.body.name)
      setNewProjectCode(pending.body.code)
      setNewProjectPM(pending.body.primaryPmId)
      setNewStartDate(pending.body.handoverDate)
      setNewEndDate(pending.body.warrantyEndDate)
      setNewProjectRegion(pending.body.description || '')
      setHandoverFile(null)
      setCreateErrorMessage(null)
      setIsModalOpen(true)
      return
    }
    setNewEngineeringCrs('')
    setNewProjectName('')
    setNewProjectCode('')
    setNewProjectRegion('')
    setNewProjectPM('')
    setNewStartDate(new Date().toISOString().split('T')[0])
    const d = new Date()
    d.setFullYear(d.getFullYear() + 3)
    setNewEndDate(d.toISOString().split('T')[0])
    setHandoverFile(null)
    setCreateErrorMessage(null)
    setIsModalOpen(true)
  }

  // Submit tạo dự án mới (Chỉ Supervisor mới có quyền - BR-01, FR-04)
  const handleCreateProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return
    const epoch = authEpoch
    const current = () => mounted.current && useAuthStore.getState().authEpoch === epoch
    setIsSubmitting(true)
    setCreateErrorMessage(null)
    try {
      if (!pendingCreate && !availablePms.some(pm => pm.id === newProjectPM && pm.status === 'ACTIVE')) {
        throw new Error('Hãy chọn PM đang hoạt động từ danh sách nhân sự đã tải.')
      }
      const created = await projectService.createProject({
        engineeringUtmSrid: newEngineeringCrs ? Number(newEngineeringCrs) : null,
        code: newProjectCode,
        name: newProjectName,
        primaryPmId: newProjectPM,
        handoverDate: newStartDate,
        warrantyEndDate: newEndDate,
        handoverFile,
        onStep: current() ? setStepLabel : undefined,
        region: newProjectRegion
      }, pendingCreate)
      if (!current()) return
      setPendingCreate(false)
      setReceivedCreate(false)
      void queryClient.cancelQueries({ queryKey: projectKey, exact: true })
      queryClient.setQueryData<HubProject[]>(projectKey, previous => previous && [...previous.filter(p => p.id !== created.id), created])
      refreshCatalog()
      setIsModalOpen(false)
      showToast(`Đã tạo dự án [${created.code}]. Phân công PM được đọc từ máy chủ.`)
      await loadProjects()
      if(current())navigate(`${basePath}/projects/${created.id}`)
    } catch (err: any) {
      if (!current()) return
      const pending = projectService.pendingProjectCreate()
      setPendingCreate(!!pending)
      setReceivedCreate(!!pending?.hasReceipt)
      // BE đã ghi dự án (có receipt 201) dù bước đọc lại lỗi: đọc lại danh sách thật để dự án hiện ra, không tạo lại.
      if (pending?.hasReceipt) void loadProjects()
      const msg = err.message || 'Lỗi khởi tạo dự án'
      setCreateErrorMessage(msg)
      showToast(msg)
    } finally {
      if (current()) setIsSubmitting(false)
    }
  }

  const [closingProject, setClosingProject] = useState<HubProject | null>(null)
  const [editingProjectId,setEditingProjectId]=useState('')

  // Lọc danh sách dự án dựa theo vai trò (Role-based Project Scope - BR-02)
  // GET /projects is scoped by server effective membership, not primary PM/name.
  const currentProjects = projects
  const closures = useQueries({ queries: currentProjects.map(project => projectClosureQuery(authEpoch, project.id)) })
  const scopedProjects = currentProjects.map((project, index) => ({
    ...project, operationalClosure: closures[index].data?.data.operationalClosure,
  }))
  const closureErrors = closures.filter(query => query.isError)
  const loadingClosures = closures.some(query => query.isPending)
  const statusFilterLoading = (filterTab === 'ACTIVE' || filterTab === 'CLOSED') && closures.some(query => query.isPending)

  // Filter projects logic
  const filteredProjects = useMemo(() => {
    return scopedProjects.filter((prj) => {
      // Filter tab
      if (filterTab === 'ACTIVE' && (prj.status !== 'ACTIVE' || prj.operationalClosure === 'CONFIRMED')) return false
      if (filterTab === 'NEAR_EXPIRY' && nearWarrantyEnd(prj)!==true) return false
      if (filterTab === 'PENDING_ALIGNMENT' && pendingRouteReview(prj)!==true) return false
      if (filterTab === 'CLOSED' && prj.operationalClosure !== 'CONFIRMED') return false

      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim()
        const matchName = prj.name.toLowerCase().includes(query)
        const matchCode = prj.code.toLowerCase().includes(query)
        const matchPM = prj.pm_name.toLowerCase().includes(query)
        const matchRegion = prj.region.toLowerCase().includes(query)
        if (!matchName && !matchCode && !matchPM && !matchRegion) return false
      }

      return true
    })
  }, [scopedProjects, filterTab, searchQuery])

  // KPI Metrics Calculation
  const kpiStats=useMemo(()=>projectListMetrics(scopedProjects),[scopedProjects])
  const {activeCount,nearExpiryCount,pendingAlignmentCount,closedCount}=kpiStats
  const showCounts = catalogQuery.data !== undefined || list.data !== undefined
  const showClosureCounts = showCounts && !loadingClosures && closureErrors.length === 0

  const handleNavigateHome = () => {
    navigate(`${basePath}/dashboard`)
  }

  const handleNavigateAlignment = (projectId: string) => {
    navigate(`${basePath}/projects/${projectId}/alignment`)
  }

  const handleNavigateDetail = (projectId: string) => {
    navigate(`${basePath}/projects/${projectId}`)
  }

  return (
    <div className="space-y-6">
      <ProjectListHeader
        isSupervisor={isSupervisor}
        onNavigateHome={handleNavigateHome}
        onOpenCreateModal={handleOpenCreateModal}
      />

      {showCounts && <ProjectListKpis kpiStats={kpiStats} showClosureCounts={showClosureCounts} />}

      <ProjectListFilters
        filterTab={filterTab}
        onSelectFilterTab={setFilterTab}
        scopedCount={showCounts ? scopedProjects.length : undefined}
        activeCount={showClosureCounts ? activeCount : undefined}
        nearExpiryCount={showCounts ? nearExpiryCount : undefined}
        pendingAlignmentCount={showCounts ? pendingAlignmentCount : undefined}
        closedCount={showClosureCounts ? closedCount : undefined}
        searchQuery={searchQuery}
        onChangeSearchQuery={setSearchQuery}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
      />

      {loadError && (
        <ErrorState
          title="Không tải được danh sách dự án"
          message={loadError}
          onRetry={() => { void loadProjects() }}
        />
      )}

      {(list.isFetching || catalogQuery.isFetching || overviewsQuery.isFetching) && !isLoading && projects.length > 0 && (
        <div className="flex justify-end">
          <BackgroundRefreshPill
            label={
              !list.data && list.isFetching
                ? 'Đang tải chi tiết tuyến & nhân sự...'
                : 'Đang cập nhật danh sách dự án...'
            }
          />
        </div>
      )}

      {!loadError && list.isError && projects.length > 0 && (
        <PartialFailureBanner
          title="Chưa tải đầy đủ chi tiết bổ sung của dự án"
          message="Danh mục dự án cơ bản đã hiển thị. Bấm thử lại để tải lại chi tiết tuyến và nhân sự."
          onRetry={() => { void list.refetch() }}
        />
      )}

      {!loadError && currentProjects.some((p) => p.stats_error) && (
        <PartialFailureBanner
          title="Thiếu một phần dữ liệu thống kê"
          message="Một phần thông tin nhân sự hoặc thống kê chưa tải được. Dữ liệu dự án đã tải vẫn được giữ."
          onRetry={() => { void loadProjects() }}
        />
      )}

      {closureErrors.length > 0 && (
        <PartialFailureBanner
          title="Chưa tải được trạng thái đóng vận hành của một số dự án"
          message="Một số yêu cầu đọc trạng thái đóng vận hành không thành công."
          onRetry={() => closureErrors.forEach((query) => { void query.refetch() })}
        />
      )}

      {!isLoading && !loadError && !statusFilterLoading && filteredProjects.length === 0 && (
        projects.length === 0 ? (
          <EmptyState
            title="Không có dự án trong phạm vi được cấp từ CSDL"
            description="Liên hệ Giám sát viên nếu bạn cần được cấp quyền truy cập dự án."
          />
        ) : (
          <NoSearchResultsState
            query={searchQuery}
            onReset={() => {
              setFilterTab('ALL')
              setSearchQuery('')
            }}
          />
        )
      )}

      {isLoading || statusFilterLoading ? (
        <div className="space-y-3">
          {statusFilterLoading && !isLoading && (
            <div className="flex justify-end">
              <BackgroundRefreshPill label="Đang đọc trạng thái đóng vận hành..." />
            </div>
          )}
          <SkeletonLayout variant={viewMode === 'table' ? 'table' : 'grid'} />
        </div>
      ) : viewMode === 'grid' ? (
        <ProjectGridView
          filteredProjects={filteredProjects}
          isSupervisor={isSupervisor}
          onOpenCreateModal={handleOpenCreateModal}
          onNavigateAlignment={handleNavigateAlignment}
          onNavigateDetail={handleNavigateDetail}
          onOpenCloseModal={(prj) => setClosingProject(prj)}
          onOpenEditModal={prj=>setEditingProjectId(prj.id)}
        />
      ) : (
        <ProjectTableView
          filteredProjects={filteredProjects}
          totalProjectsCount={projects.length}
          isSupervisor={isSupervisor}
          onNavigateDetail={handleNavigateDetail}
          onOpenCloseModal={(prj) => setClosingProject(prj)}
          onOpenEditModal={prj=>setEditingProjectId(prj.id)}
        />
      )}

      {/* MODAL KHỞI TẠO DỰ ÁN (BƯỚC SUP-01: DA01, BR-01, FR-04) */}
      {isSupervisor && editingProjectId && <EditProjectModal key={`${authEpoch}:${editingProjectId}`} projectId={editingProjectId} onClose={() => setEditingProjectId('')} onSaved={read => {
        void queryClient.cancelQueries({ queryKey: projectKey, exact: true })
        queryClient.setQueryData<HubProject[]>(projectKey, rows => rows?.map(p => p.id === read.projectId ? { ...p, name: read.name, region: read.description ?? '', location_detail: '' } : p))
        setEditingProjectId('')
        showToast('Đã cập nhật dự án')
        const queryKey = ['project-detail', authEpoch, user?.id, user?.role, read.projectId]
        void queryClient.cancelQueries({ queryKey, exact: true })
        void queryClient.invalidateQueries({ queryKey, exact: true })
        refreshCatalog()
        void loadProjects()
      }} />}
      <CreateProjectModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          setCreateErrorMessage(null)
        }}
        projectName={newProjectName}
        onChangeProjectName={(val) => {
          setNewProjectName(val)
          if (createErrorMessage) setCreateErrorMessage(null)
        }}
        projectCode={newProjectCode}
        onChangeProjectCode={(val) => {
          setNewProjectCode(val)
          if (createErrorMessage) setCreateErrorMessage(null)
        }}
        engineeringCrs={newEngineeringCrs}
        onChangeEngineeringCrs={setNewEngineeringCrs}
        projectRegion={newProjectRegion}
        onChangeProjectRegion={setNewProjectRegion}
        projectPM={newProjectPM}
        onChangeProjectPM={setNewProjectPM}
        pmOptions={availablePms}
        pmLoading={pmLoading}
        pmError={pmError}
        onRetryPms={() => { void loadPms() }}
        pendingCreate={pendingCreate}
        receivedCreate={receivedCreate}
        startDate={newStartDate}
        onChangeStartDate={setNewStartDate}
        endDate={newEndDate}
        onChangeEndDate={setNewEndDate}
        handoverFile={handoverFile}
        onChangeHandoverFile={setHandoverFile}
        stepLabel={stepLabel}
        isSubmitting={isSubmitting}
        errorMessage={createErrorMessage}
        onSubmit={handleCreateProjectSubmit}
      />

      {isSupervisor && closingProject && (
        <CloseProjectModal
          key={`${authEpoch}:${closingProject.id}`}
          project={closingProject}
          onClose={() => setClosingProject(null)}
          onConfirmed={() => showToast(`Đã xác nhận đóng vận hành dự án [${closingProject.code}].`)}
        />
      )}

    </div>
  )
}

export default ProjectList
