import {projectListMetrics,nearWarrantyEnd,pendingRouteReview} from '../../utils/projectListMetrics'
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  applyProjectOverviewToHub,
  projectCatalogQuery,
  projectFallbackDescriptionsQuery,
  projectListKey,
  projectOverviewsQuery,
} from '../../api/services/projectQueries'
import { staffDirectoryQuery } from '../../api/services/personnelQueries'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { projectCreateDateIssue } from '../../utils/projectWarranty'
import { projectService } from '../../api/services'
import {
  handoverUploadService,
  type HandoverStaged,
  type HandoverUploadProgress,
} from '../../api/services/handoverUploadService'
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
import { ProjectListKpis } from './projects/ProjectListKpis'
import { ProjectListFilters } from './projects/ProjectListFilters'
import { ProjectGridView } from './projects/ProjectGridView'
import { ProjectTableView } from './projects/ProjectTableView'
import { CreateProjectModal, PmOption } from './projects/CreateProjectModal'
import { CloseProjectModal } from './projects/CloseProjectModal'
import { projectClosureQuery } from './projects/projectClosureQuery'
import { projectSubmissionQuery } from './projects/projectSubmissionQuery'
import { EditProjectModal } from './projects/EditProjectModal'
import { extractServerFieldErrors, type FieldErrorMap } from '../../utils/serverValidation'

export type { HubProject }

export const ProjectList: React.FC = () => {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)

  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'

  const queryClient = useQueryClient()
  const projectKey = projectListKey(authEpoch, user?.id, user?.role)
  const catalogKey = ['project-catalog', authEpoch, user?.id, user?.role] as const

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

  // 2b. Khi BE trả overviews.locality = null (dự án vừa tạo qua POST /projects lưu ở description), đọc fallback từ work-package.description
  const missingLocalityIds = useMemo(() => {
    if (!overviewsQuery.isSuccess) return []
    const overviews = overviewsQuery.data ?? {}
    return catalogIds.filter((id) => !overviews[id]?.locality?.trim())
  }, [overviewsQuery.isSuccess, overviewsQuery.data, catalogIds])

  const fallbackDescriptionsQuery = useQuery({
    ...projectFallbackDescriptionsQuery(authEpoch, user?.id, user?.role, missingLocalityIds),
    enabled: !!user && missingLocalityIds.length > 0,
  })

  const projects: HubProject[] = useMemo(() => {
    if (!catalogQuery.data) return []
    const overviews = overviewsQuery.data ?? {}
    const fallbackDescriptions = fallbackDescriptionsQuery.data ?? {}
    return catalogQuery.data.map((base) => {
      const hub = applyProjectOverviewToHub(base, overviews[base.id])
      if (hub.region) return hub
      const fallbackDesc = fallbackDescriptions[base.id]
      return fallbackDesc ? { ...hub, region: fallbackDesc } : hub
    })
  }, [catalogQuery.data, overviewsQuery.data, fallbackDescriptionsQuery.data])

  const isLoading = catalogQuery.isPending
  const catalogErrorStatus = (catalogQuery.error as { response?: { status?: number } } | null)?.response?.status
  const loadError =
    catalogQuery.isError && !catalogQuery.data
      ? catalogErrorStatus === 403
        ? 'Bạn không có quyền truy cập danh mục dự án này (403).'
        : 'Không thể tải danh sách dự án. Vui lòng thử lại.'
      : null
  const loadProjects = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: projectKey, refetchType: 'none' })
    await catalogQuery.refetch()
    return overviewsQuery.refetch()
  }, [queryClient, projectKey, catalogQuery, overviewsQuery])
  const refreshCatalog = useCallback(() => {
    void queryClient.cancelQueries({ queryKey: catalogKey })
    void queryClient.invalidateQueries({ queryKey: catalogKey })
    void queryClient.invalidateQueries({ queryKey: ['project-overviews', authEpoch, user?.id, user?.role] })
    void queryClient.invalidateQueries({ queryKey: ['project-fallback-descriptions', authEpoch, user?.id, user?.role] })
    void queryClient.invalidateQueries({ queryKey: projectKey, refetchType: 'none' })
  }, [queryClient, catalogKey, authEpoch, user?.id, user?.role, projectKey])

  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])

  const [filterTab, setFilterTab] = useState<ProjectFilterTab>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState<ProjectViewMode>('grid')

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
  const [newStartDate, setNewStartDate] = useState(() => new Date().toISOString().split('T')[0])
  const [newEndDate, setNewEndDate] = useState(() => {
    const d = new Date()
    d.setFullYear(d.getFullYear() + 3)
    return d.toISOString().split('T')[0]
  })
  const [handoverFile, setHandoverFile] = useState<File | null>(null)
  const [stagedHandover, setStagedHandover] = useState<HandoverStaged | null>(null)
  const [handoverUploadProgress, setHandoverUploadProgress] = useState<HandoverUploadProgress | null>(null)
  const [handoverUploadError, setHandoverUploadError] = useState<string | null>(null)
  const [isStagingHandover, setIsStagingHandover] = useState(false)
  const [stepLabel, setStepLabel] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [dateIssue, setDateIssue] = useState<ReturnType<typeof projectCreateDateIssue>>(null)
  const [createErrorMessage, setCreateErrorMessage] = useState<string | null>(null)
  const [createFieldErrors, setCreateFieldErrors] = useState<FieldErrorMap<'code' | 'name' | 'description' | 'primaryPmId' | 'engineeringUtmSrid' | 'handoverDate' | 'warrantyEndDate' | 'handoverFile'>>({})

  const [newEngineeringCrs, setNewEngineeringCrs] = useState('')
  const [pendingCreate, setPendingCreate] = useState(false)
  const [receivedCreate, setReceivedCreate] = useState(false)

  // Xóa trạng thái tệp bàn giao đã xác minh ngay khi phiên đăng nhập hoặc tài khoản thay đổi
  useEffect(() => {
    setStagedHandover(null)
    setHandoverUploadProgress(null)
    setHandoverUploadError(null)
    setIsStagingHandover(false)
  }, [authEpoch, user?.id])

  const handleStageHandover = useCallback(async () => {
    if (!handoverFile || isStagingHandover || isSubmitting) return
    const epoch = authEpoch
    const actorId = user?.id
    const selectedFile = handoverFile
    const current = () =>
      mounted.current &&
      useAuthStore.getState().authEpoch === epoch &&
      useAuthStore.getState().user?.id === actorId
    setIsStagingHandover(true)
    setHandoverUploadError(null)
    setStagedHandover(null)
    setCreateFieldErrors((prev) => ({ ...prev, handoverFile: undefined }))
    setHandoverUploadProgress({ phase: 'hashing', label: 'Đang tính SHA-256…' })
    try {
      const staged = await handoverUploadService.stage(
        selectedFile,
        (label) => {
          if (current()) setStepLabel(label)
        },
        undefined,
        (progress) => {
          if (current()) setHandoverUploadProgress(progress)
        },
      )
      if (!current()) return
      setStagedHandover(staged)
      setHandoverUploadProgress({
        phase: 'verified',
        label: 'Biên bản đã được xác minh (VERIFIED).',
        fileId: staged.fileId,
        status: 'VERIFIED',
      })
    } catch (err: any) {
      if (!current()) return
      setStagedHandover(null)
      const msg = err?.message || 'Chưa xác minh được biên bản bàn giao. Vui lòng thử lại.'
      setHandoverUploadError(msg)
      setHandoverUploadProgress({ phase: 'error', label: msg })
    } finally {
      if (current()) setIsStagingHandover(false)
    }
  }, [handoverFile, isStagingHandover, isSubmitting, authEpoch, user?.id])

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
      setStagedHandover(null)
      setHandoverUploadProgress(null)
      setHandoverUploadError(null)
      setCreateErrorMessage(null)
      setCreateFieldErrors({})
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
    setStagedHandover(null)
    setHandoverUploadProgress(null)
    setHandoverUploadError(null)
    setCreateErrorMessage(null)
    setCreateFieldErrors({})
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
    setCreateFieldErrors({})
    setDateIssue(null)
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
        stagedHandover,
        onStep: current() ? setStepLabel : undefined,
        region: newProjectRegion
      }, pendingCreate)
      if (!current()) return
      setPendingCreate(false)
      setReceivedCreate(false)
      setStagedHandover(null)
      setHandoverUploadProgress(null)
      setHandoverUploadError(null)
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
      const dateIssue = !pending?.hasReceipt && projectCreateDateIssue(err?.response?.status, err?.response?.data)
      if (dateIssue) {
        setDateIssue(dateIssue)
        return
      }
      const serverFields = extractServerFieldErrors(err, {
        code: ['code', 'projectCode'],
        name: ['name'],
        description: ['description'],
        primaryPmId: ['primaryPmId', 'primaryProjectManagerUserId'],
        engineeringUtmSrid: ['engineeringUtmSrid'],
        handoverDate: ['handoverDate'],
        warrantyEndDate: ['warrantyEndDate'],
        handoverFile: ['handoverFileIds', 'fileId'],
      })
      setCreateFieldErrors(serverFields)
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
  const currentProjects = projects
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
  const showCounts = catalogQuery.data !== undefined
  const showClosureCounts = showCounts && allClosuresResolved && closureErrors.length === 0
  const showPendingAlignmentCount =
    showCounts && allSubmissionsResolved && submissionErrors.length === 0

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

      {showCounts && (
        <ProjectListKpis
          kpiStats={kpiStats}
          showClosureCounts={showClosureCounts}
          showPendingAlignmentCount={showPendingAlignmentCount}
        />
      )}

      <ProjectListFilters
        filterTab={filterTab}
        onSelectFilterTab={setFilterTab}
        scopedCount={showCounts ? scopedProjects.length : undefined}
        activeCount={showClosureCounts ? activeCount : undefined}
        nearExpiryCount={showCounts ? nearExpiryCount : undefined}
        pendingAlignmentCount={showPendingAlignmentCount ? pendingAlignmentCount : undefined}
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

      {(catalogQuery.isFetching || overviewsQuery.isFetching) && !isLoading && projects.length > 0 && (
        <div className="flex justify-end">
          <BackgroundRefreshPill label="Đang cập nhật danh sách dự án..." />
        </div>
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
        projects.length === 0 ? (
          <EmptyState
            title="Chưa có dự án nào trong phạm vi phụ trách"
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
      <CreateProjectModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          setCreateErrorMessage(null)
          setCreateFieldErrors({})
          setDateIssue(null)
        }}
        projectName={newProjectName}
        onChangeProjectName={(val) => {
          setNewProjectName(val)
          if (createErrorMessage) setCreateErrorMessage(null)
          if (createFieldErrors.name) setCreateFieldErrors((prev) => ({ ...prev, name: undefined }))
        }}
        projectCode={newProjectCode}
        onChangeProjectCode={(val) => {
          setNewProjectCode(val)
          if (createErrorMessage) setCreateErrorMessage(null)
          if (createFieldErrors.code) setCreateFieldErrors((prev) => ({ ...prev, code: undefined }))
        }}
        engineeringCrs={newEngineeringCrs}
        onChangeEngineeringCrs={(val) => {
          setNewEngineeringCrs(val)
          if (createFieldErrors.engineeringUtmSrid) setCreateFieldErrors((prev) => ({ ...prev, engineeringUtmSrid: undefined }))
        }}
        projectRegion={newProjectRegion}
        onChangeProjectRegion={(val) => {
          setNewProjectRegion(val)
          if (createFieldErrors.description) setCreateFieldErrors((prev) => ({ ...prev, description: undefined }))
        }}
        projectPM={newProjectPM}
        onChangeProjectPM={(val) => {
          setNewProjectPM(val)
          if (createFieldErrors.primaryPmId) setCreateFieldErrors((prev) => ({ ...prev, primaryPmId: undefined }))
        }}
        pmOptions={availablePms}
        pmLoading={pmLoading}
        pmError={pmError}
        onRetryPms={() => { void pmDirectoryQuery.refetch() }}
        pendingCreate={pendingCreate}
        receivedCreate={receivedCreate}
        startDate={newStartDate}
        onChangeStartDate={(value) => { setNewStartDate(value); setDateIssue(null) }}
        endDate={newEndDate}
        onChangeEndDate={(value) => { setNewEndDate(value); setDateIssue(null) }}
        handoverDateError={dateIssue?.field === 'handoverDate' ? dateIssue.message : undefined}
        warrantyEndDateError={dateIssue?.field === 'warrantyEndDate' ? dateIssue.message : undefined}
        fieldErrors={createFieldErrors}
        handoverFile={handoverFile}
        onChangeHandoverFile={(file) => {
          setHandoverFile(file)
          setStagedHandover(null)
          setHandoverUploadProgress(null)
          setHandoverUploadError(null)
          if (createFieldErrors.handoverFile) setCreateFieldErrors((prev) => ({ ...prev, handoverFile: undefined }))
        }}
        stagedHandover={stagedHandover}
        handoverUploadProgress={handoverUploadProgress}
        handoverUploadError={handoverUploadError}
        isStagingHandover={isStagingHandover}
        onStageHandover={handleStageHandover}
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
