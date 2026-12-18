import { catalogDay } from '../../api/services/projectCatalog'
import {projectListMetrics,nearWarrantyEnd,pendingRouteReview} from '../../utils/projectListMetrics'
import React, { lazy, Suspense, useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  applyProjectOverviewToHub,
  projectCatalogQuery,
  projectListKey,
  projectOverviewsQuery,
} from '../../api/services/projectQueries'
import { staffDirectoryQuery } from '../../api/services/personnelQueries'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { projectService } from '../../api/services'
import type { ProjectCatalogStatus } from './projects/ProjectListFilters'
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
} from './projects/types'
import { ProjectListHeader } from './projects/ProjectListHeader'
import { ProjectListFilters } from './projects/ProjectListFilters'
import { ProjectGridView } from './projects/ProjectGridView'
import { ProjectTableView } from './projects/ProjectTableView'
import { ProjectDetailsDialog } from './projects/ProjectDetailsDialog'
import { CreateProjectModal, PmOption } from './projects/CreateProjectModal'
import { CloseProjectModal } from './projects/CloseProjectModal'
import { projectClosureQuery } from './projects/projectClosureQuery'
import { projectSubmissionQuery } from './projects/projectSubmissionQuery'
import { EditProjectModal } from './projects/EditProjectModal'

import './projects/officeProjects.css'
import './projects/projectCatalog.css'

const CatalogMap = lazy(() => import('./project-overview/ProjectMapPreviewCard')
  .then(module => ({ default: module.ProjectMapPreviewCard })))

export type { HubProject }

export const ProjectList: React.FC = () => {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const [params, setParams] = useSearchParams()
  const catalogReturn = pathname + search
  const scopedProjectId = params.get('projectId')?.toLowerCase()

  function updateCatalog(values: Record<string, string>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    if (next.toString() !== params.toString()) setParams(next, { replace: true, preventScrollReset: true })
  }
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)

  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'

  const queryClient = useQueryClient()
  const projectKey = projectListKey(authEpoch, user?.id, user?.role)
  const catalogKey = ['project-catalog', authEpoch, user?.id, user?.role] as const

  const requestedTab = params.get('tab')
  const filterTab: ProjectFilterTab = requestedTab === 'ACTIVE' || requestedTab === 'NEAR_EXPIRY' ||
    requestedTab === 'PENDING_ALIGNMENT' || requestedTab === 'CLOSED' ? requestedTab : 'ALL'
  const searchQuery = (params.get('search') ?? '').slice(0, 255)
  const requestedStatus = params.get('status')
  const catalogStatus: ProjectCatalogStatus = requestedStatus === 'PLANNING' || requestedStatus === 'ACTIVE' ||
    requestedStatus === 'CLOSED' ? requestedStatus : ''
  const mapProjectId = params.get('mapProjectId') ?? ''
  const [detailsId, setDetailsId] = useState('')
  const detailsTrigger = useRef<HTMLButtonElement>(null)
  const requestedView = params.get('view')
  const viewMode: ProjectViewMode = requestedView === 'table' || requestedView === 'grid'
    ? requestedView : 'grid'
  const catalogSearchKey = ['pm12-project-list', authEpoch, user?.id, user?.role] as const
  const directory = useQuery({
    queryKey: [...catalogSearchKey, searchQuery.trim(), catalogStatus],
    queryFn: ({ signal }) => projectService.searchProjectCatalog({
      search: searchQuery.trim(),
      status: catalogStatus || undefined,
    }, signal),
    enabled: !!user,
    retry: false,
  })

  // 1. Danh mục dự án nhẹ dùng chung cache toàn ứng dụng
  const catalogQuery = useQuery({
    ...projectCatalogQuery(authEpoch, user?.id, user?.role),
    enabled: !!user,
  })
  const catalogIds = useMemo(
    () => (catalogQuery.data ?? []).map((p) => p.id),
    [catalogQuery.data],
  )

  // 2. Tổng quan dự án theo lô (1 request cho tối đa 100 dự án; không gọi N+1 work-package/geometry/users)
  const overviewsQuery = useQuery({
    ...projectOverviewsQuery(authEpoch, user?.id, user?.role, catalogIds),
    enabled: !!user && catalogIds.length > 0,
  })

  const projects: HubProject[] = useMemo(() => {
    if (!catalogQuery.data) return []
    const overviews = overviewsQuery.data ?? {}
    return catalogQuery.data.map((base) => applyProjectOverviewToHub(base, overviews[base.id]))
  }, [catalogQuery.data, overviewsQuery.data])

  const isLoading = directory.isPending
  const loadError =
    directory.isError
      ? 'Không thể tải danh sách dự án. Vui lòng thử lại.'
      : null
  const loadProjects = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: projectKey, refetchType: 'none' })
    await Promise.all([catalogQuery.refetch(), directory.refetch()])
    return overviewsQuery.refetch()
  }, [queryClient, projectKey, catalogQuery, directory, overviewsQuery])
  const refreshCatalog = useCallback(() => {
    void queryClient.cancelQueries({ queryKey: catalogSearchKey })
    void queryClient.invalidateQueries({ queryKey: catalogSearchKey })
    void queryClient.cancelQueries({ queryKey: catalogKey })
    void queryClient.invalidateQueries({ queryKey: catalogKey })
    void queryClient.invalidateQueries({ queryKey: ['project-overviews', authEpoch, user?.id, user?.role] })
    void queryClient.invalidateQueries({ queryKey: projectKey, refetchType: 'none' })
  }, [queryClient, catalogKey, catalogSearchKey, authEpoch, user?.id, user?.role, projectKey])

  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])

  // Toast feedback
  const showToast = useCallback((msg: string) => {
    useToastStore.getState().success(msg)
  }, [])

  const [isModalOpen, setIsModalOpen] = useState(false)
  const pmDirectoryQuery = useQuery({
    ...staffDirectoryQuery(authEpoch, user?.id, user?.role, { role: 'PM', status: 'ACTIVE' }),
    enabled: !!user && isModalOpen && isSupervisor,
  })
  const pmLoading = pmDirectoryQuery.isPending
  const pmError = pmDirectoryQuery.isError
    ? 'Không tải được danh sách PM đủ điều kiện. Vui lòng thử lại.'
    : null
  const availablePms: PmOption[] = useMemo(
    () =>
      (pmDirectoryQuery.data ?? [])
        .filter((u) => (u.role === 'PM' || u.role === 'PROJECT_MANAGER') && u.status === 'ACTIVE')
        .map((u) => ({
          id: u.userId,
          name: u.displayName || 'Chưa cập nhật tên',
          email: u.email || '',
          status: u.status!,
        })),
    [pmDirectoryQuery.data],
  )

  // Modal Khởi tạo dự án mới (Bước SUP-01: DA01, BR-01, FR-04)
  const [newProjectName, setNewProjectName] = useState('')
  const [newProjectCode, setNewProjectCode] = useState('')
  const [newProjectRegion, setNewProjectRegion] = useState('')
  const [newProjectPM, setNewProjectPM] = useState('')
  const [newStartDate, setNewStartDate] = useState(() => catalogDay(new Date().toISOString())!)
  const [newEndDate, setNewEndDate] = useState(() => {
    const d = new Date(catalogDay(new Date().toISOString())!)
    d.setUTCFullYear(d.getUTCFullYear() + 3)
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
    setNewStartDate(catalogDay(new Date().toISOString())!)
    const d = new Date(catalogDay(new Date().toISOString())!)
    d.setUTCFullYear(d.getUTCFullYear() + 3)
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
      void queryClient.cancelQueries({ queryKey: catalogKey, exact: true })
      queryClient.setQueryData<HubProject[]>(catalogKey, previous => previous && [...previous.filter(p => p.id !== created.id), created])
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

  // Chỉ đọc /lifecycle và /road-geometry-submission khi người dùng lọc đúng tab cần kiểm tra (hoặc đã có sẵn trong cache).
  const currentProjects = catalogQuery.isError && !catalogQuery.data ? directory.data ?? projects : projects
  const needClosureStatus = filterTab === 'ACTIVE' || filterTab === 'CLOSED'
  const needSubmissionStatus = filterTab === 'PENDING_ALIGNMENT'

  const closures = useQueries({
    queries: currentProjects.map((project) => ({
      ...projectClosureQuery(authEpoch, project.id),
      enabled: !!user && needClosureStatus,
    })),
  })
  const submissions = useQueries({
    queries: currentProjects.map((project) => ({
      ...projectSubmissionQuery(authEpoch, project.id),
      enabled: !!user && needSubmissionStatus,
    })),
  })

  const scopedProjects = useMemo(
    () =>
      currentProjects.map((project, index) => {
        const closureQuery = closures[index]
        const submissionQuery = submissions[index]
        return {
          ...project,
          operationalClosure: closureQuery?.data?.data.operationalClosure,
          geometry_submission: submissionQuery?.isSuccess ? submissionQuery.data : undefined,
          geometry_submission_error: submissionQuery?.isError
            ? 'Chưa đọc được hồ sơ trình duyệt tuyến.'
            : undefined,
        }
      }),
    [currentProjects, closures, submissions],
  )

  const closureErrors = closures.filter((query) => query.isError)
  const submissionErrors = submissions.filter((query) => query.isError)
  const loadingClosures = needClosureStatus && closures.some((query) => query.isPending)
  const loadingSubmissions = needSubmissionStatus && submissions.some((query) => query.isPending)
  const allClosuresResolved =
    currentProjects.length === 0 || closures.every((query) => query.isSuccess || query.isError)
  const allSubmissionsResolved =
    currentProjects.length === 0 || submissions.every((query) => query.isSuccess || query.isError)
  const statusFilterLoading = loadingClosures || loadingSubmissions

  const filteredProjects = useMemo(() => {
    if (loadError) return []
    const details = new Map(scopedProjects.map(project => [project.id, project]))
    return (directory.data ?? []).map((row) => {
      const project = details.get(row.id)
      return project ? {
        ...project, name: row.name, code: row.code, pm_name: row.pm_name,
        status: row.status, status_label: row.status_label, status_color: row.status_color,
        pm_user_id: row.pm_user_id, pm_role_badge: row.pm_role_badge, is_assigned: row.is_assigned,
      } : row
    }).filter((prj) => {
      if (scopedProjectId && scopedProjectId !== 'all' && prj.id.toLowerCase() !== scopedProjectId) return false
      if (!isSupervisor && prj.is_restricted_for_pm) return false
      if (filterTab === 'ACTIVE') return prj.status === 'ACTIVE' && prj.operationalClosure !== 'CONFIRMED'
      if (filterTab === 'NEAR_EXPIRY') return nearWarrantyEnd(prj) === true
      if (filterTab === 'PENDING_ALIGNMENT') return pendingRouteReview(prj) === true
      if (filterTab === 'CLOSED') return prj.operationalClosure === 'CONFIRMED'
      return true
    })
  }, [scopedProjects, directory.data, filterTab, isSupervisor, loadError, scopedProjectId])

  const resetFilters = () => {
    updateCatalog({ search: '', status: '', tab: '', mapProjectId: '' })
  }

  // KPI Metrics Calculation
  const projectsInScope = scopedProjectId && scopedProjectId !== 'all'
    ? scopedProjects.filter(project => project.id.toLowerCase() === scopedProjectId) : scopedProjects
  const kpiStats = projectListMetrics(projectsInScope)
  const {activeCount,nearExpiryCount,pendingAlignmentCount,closedCount}=kpiStats
  const showCounts = !loadError && catalogQuery.isSuccess
  const showClosureCounts = showCounts && allClosuresResolved && closureErrors.length === 0
  const showPendingAlignmentCount =
    showCounts && allSubmissionsResolved && submissionErrors.length === 0

  const mapProject = filteredProjects.find(project => project.id === mapProjectId) ?? filteredProjects[0]
  const visibleMap = viewMode === 'grid' && !statusFilterLoading && !loadError && !isLoading ? mapProject : undefined
  const detailProject = filteredProjects.find(project => project.id === detailsId)

  const openDetails = (project: HubProject, trigger: HTMLButtonElement) => {
    detailsTrigger.current = trigger
    setDetailsId(project.id)
  }


  const showProjectOnMap = (projectId: string) => {
    updateCatalog({ view: 'grid', mapProjectId: projectId })
    requestAnimationFrame(() => {
      document.getElementById('catalog-project-map')?.focus()
    })
  }

  const handleNavigateAlignment = (projectId: string) => {
    navigate(`${basePath}/projects/${projectId}/alignment`)
  }

  const handleNavigateDetail = (projectId: string) => {
    navigate(`${basePath}/projects/${projectId}`, { state: { catalogReturn } })
  }

  return (
    <div className="office-projects-ui pm-office office-catalog project-workspace">
      <ProjectListHeader
        isSupervisor={isSupervisor}
        showMap={!!visibleMap}
        onOpenCreateModal={handleOpenCreateModal}
      />

      <div className={visibleMap
        ? 'office-project-layout office-layout' : 'office-project-stack'}>
        <section className={viewMode === 'table' ? 'office-panel office-catalog-table' : 'office-panel'}
          aria-labelledby="office-catalog-heading">
          <div className="section-head">
            <h2 id="office-catalog-heading">{isSupervisor ? 'Dự án' : 'Dự án đã bàn giao'}</h2>
          </div>
          <ProjectListFilters
            filterTab={filterTab}
            onSelectFilterTab={tab => updateCatalog({ tab: tab === 'ALL' ? '' : tab })}
            scopedCount={showCounts ? projectsInScope.length : undefined}
            activeCount={showClosureCounts ? activeCount : undefined}
            nearExpiryCount={showCounts ? nearExpiryCount : undefined}
            pendingAlignmentCount={showPendingAlignmentCount ? pendingAlignmentCount : undefined}
            closedCount={showClosureCounts ? closedCount : undefined}
            searchQuery={searchQuery}
            onChangeSearchQuery={search => updateCatalog({ search })}
            catalogStatus={catalogStatus}
            onChangeCatalogStatus={status => updateCatalog({ status })}
            onReset={resetFilters}
            viewMode={viewMode}
            onChangeViewMode={view => updateCatalog({ view })}
          />

          {loadError && (
            <ErrorState
              title="Không tải được danh sách dự án"
              message={loadError}
              onRetry={() => { void loadProjects() }}
            />
          )}

          {(directory.isFetching || catalogQuery.isFetching || overviewsQuery.isFetching) && !isLoading && projects.length > 0 && (
            <div className="flex justify-end">
              <BackgroundRefreshPill label="Đang cập nhật danh sách dự án..." />
            </div>
          )}

          {!loadError && catalogQuery.isError && !catalogQuery.data && (
            <PartialFailureBanner
              title="Chưa tải được số liệu danh mục"
              message="Danh mục theo bộ lọc hiện tại vẫn khả dụng."
              onRetry={() => { void catalogQuery.refetch() }}
            />
          )}

          {!loadError && overviewsQuery.isError && projects.length > 0 && (
            <PartialFailureBanner
              title="Chưa tải đầy đủ số liệu tổng quan của dự án"
              message="Danh mục dự án cơ bản đã hiển thị. Bấm thử lại để tải lại số liệu chiều dài, bảo hành và lỗi mở."
              onRetry={() => { void overviewsQuery.refetch() }}
            />
          )}

          {needClosureStatus && closureErrors.length > 0 && (
            <PartialFailureBanner
              title="Chưa tải được trạng thái đóng vận hành của một số dự án"
              message="Một số yêu cầu đọc trạng thái đóng vận hành không thành công."
              onRetry={() => closureErrors.forEach((query) => { void query.refetch() })}
            />
          )}

          {needSubmissionStatus && submissionErrors.length > 0 && (
            <PartialFailureBanner
              title="Chưa đọc được hồ sơ trình duyệt tuyến của một số dự án"
              message="Một số yêu cầu đọc trạng thái xét duyệt tuyến không thành công."
              onRetry={() => submissionErrors.forEach((query) => { void query.refetch() })}
            />
          )}

          {!isLoading && !loadError && !statusFilterLoading && filteredProjects.length === 0 && (
            !searchQuery.trim() && !catalogStatus && filterTab === 'ALL' ? (
              <EmptyState
                title="Không có dự án trong phạm vi được cấp từ CSDL"
                description="Liên hệ Giám sát viên nếu bạn cần được cấp quyền truy cập dự án."
              />
            ) : (
              <NoSearchResultsState
                query={searchQuery}
                onReset={resetFilters}
              />
            )
          )}

          {!loadError && (isLoading || statusFilterLoading ? (
            <div className="space-y-3">
              {statusFilterLoading && !isLoading && (
                <div className="flex justify-end">
                  <BackgroundRefreshPill
                    label={
                      loadingSubmissions
                        ? 'Đang đọc trạng thái xét duyệt tim tuyến...'
                        : 'Đang đọc trạng thái đóng vận hành...'
                    }
                  />
                </div>
              )}
              <SkeletonLayout variant={viewMode === 'table' ? 'table' : 'grid'} />
            </div>
          ) : viewMode === 'grid' ? (
              <ProjectGridView
                key={JSON.stringify([authEpoch, user?.id, user?.role])}
                filteredProjects={filteredProjects}
                isSupervisor={isSupervisor}
                catalogReturn={catalogReturn}
                onNavigateAlignment={handleNavigateAlignment}
                onOpenDetails={openDetails}
                onOpenCloseModal={setClosingProject}
                onOpenEditModal={project => setEditingProjectId(project.id)}
              />
          ) : (
            <ProjectTableView
              filteredProjects={filteredProjects}
              totalProjectsCount={projects.length}
              isSupervisor={isSupervisor}
              onNavigateDetail={handleNavigateDetail}
              onOpenDetails={openDetails}
              onOpenCloseModal={(prj) => setClosingProject(prj)}
              onOpenEditModal={prj=>setEditingProjectId(prj.id)}
            />
          ))}
        </section>
        {visibleMap && (
          <div className="office-project-stack scroll-mt-24" id="catalog-project-map" tabIndex={-1}>
            {filteredProjects.length > 1 && <label className="office-panel office-line px-3 py-2">
              <span className="text-sm font-semibold">Dự án trên bản đồ</span>
              <select className="ux-field min-w-0 max-w-full" value={visibleMap.id}
                onChange={event => updateCatalog({ mapProjectId: event.target.value })}>
                {filteredProjects.map(project => <option value={project.id} key={project.id}>{project.name}</option>)}
              </select>
            </label>}
            <Suspense fallback={<p role="status">Đang mở bản đồ tuyến…</p>}>
              <CatalogMap projectId={visibleMap.id} onOpenAlignment={() => handleNavigateAlignment(visibleMap.id)} />
            </Suspense>
          </div>
        )}
      </div>

      {detailProject && <ProjectDetailsDialog key={detailProject.id} detail={detailProject}
        isSupervisor={isSupervisor}
        onClose={() => {
          setDetailsId('')
          const trigger = detailsTrigger.current
          requestAnimationFrame(() => trigger?.isConnected && trigger.focus())
        }}
        catalogReturn={catalogReturn}
        onShowMap={id => {
          setDetailsId('')
          showProjectOnMap(id)
        }}
      />}

      {/* MODAL SỬA / KHỞI TẠO DỰ ÁN */}
      {isSupervisor && editingProjectId && <EditProjectModal key={`${authEpoch}:${editingProjectId}`} projectId={editingProjectId} onClose={() => setEditingProjectId('')} onSaved={read => {
        void queryClient.cancelQueries({ queryKey: catalogKey, exact: true })
        queryClient.setQueryData<HubProject[]>(catalogKey, rows => rows?.map(p => p.id === read.projectId ? { ...p, name: read.name, region: read.description ?? '', location_detail: '' } : p))
        setEditingProjectId('')
        showToast('Đã cập nhật dự án')
        const queryKey = ['project-detail', authEpoch, user?.id, user?.role, read.projectId]
        void queryClient.cancelQueries({ queryKey, exact: true })
        void queryClient.invalidateQueries({ queryKey, exact: true })
        refreshCatalog()
        void loadProjects()
      }} />}
      {isSupervisor && isModalOpen && <CreateProjectModal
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
        onRetryPms={() => { void pmDirectoryQuery.refetch() }}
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
      />}

      {isSupervisor && closingProject && (
        <CloseProjectModal
          key={`${authEpoch}:${closingProject.id}`}
          project={closingProject}
          onClose={() => setClosingProject(null)}
          onConfirmed={() => {
            showToast(`Đã xác nhận đóng vận hành dự án [${closingProject.code}].`)
            refreshCatalog()
          }}
        />
      )}

    </div>
  )
}

export default ProjectList
