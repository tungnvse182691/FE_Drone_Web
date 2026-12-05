import {projectListMetrics,nearWarrantyEnd,pendingRouteReview} from '../../utils/projectListMetrics'
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { projectCatalogQuery, projectListKey } from '../../api/services/projectQueries'
import { warmOfficeQuery } from '../../api/officeWarmup'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { projectService, personnelService } from '../../api/services'
import { Icon } from '../../components/ui/Icon'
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

export function warmOfficeMenu(signal: AbortSignal) {
  const { authEpoch, user } = useAuthStore.getState()
  return warmOfficeQuery(projectCatalogQuery(authEpoch, user?.id, user?.role), signal)
}

export const ProjectList: React.FC = () => {
  const navigate = useNavigate()
  const { user, authEpoch } = useAuthStore()

  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'

  const queryClient = useQueryClient()
  const projectKey = projectListKey(authEpoch, user?.id, user?.role)
  const catalog = useQuery(projectCatalogQuery(authEpoch, user?.id, user?.role))
  const list = useQuery({
    queryKey: projectKey,
    queryFn: ({ signal }) => projectService.fetchProjectsUncached(undefined, signal),
    enabled: !!user,
  })
  const factsById = useMemo(() => new Map(list.data?.map(project => [project.id, project])), [list.data])
  const allFactsRead = !!list.data && (!catalog.data || catalog.data.every(project => factsById.has(project.id)))
  const waitingForFacts = !allFactsRead && list.isFetching
  const projects = catalog.data?.map(project => factsById.get(project.id) ?? {
    ...project,
    stationing_text: waitingForFacts ? 'Đang tải tim tuyến…' : 'Không tải được dữ liệu tim tuyến',
    region: waitingForFacts ? 'Đang tải địa bàn…' : 'Không tải được địa bàn',
    warranty_message: waitingForFacts ? 'Đang tải…' : 'Không tải được',
  }) ?? list.data ?? []
  const isLoading = catalog.isPending && !list.data
  const denied = [401, 403, 404].includes((catalog.error as { response?: { status?: number } } | null)?.response?.status ?? 0)
  const loadError = catalog.isError || list.isError ? 'Không thể tải đầy đủ thông tin dự án. Vui lòng thử lại.' : null
  const loadProjects = list.refetch
  const refreshCatalog = () => {
    const queryKey = ['project-catalog', authEpoch, user?.id, user?.role]
    void queryClient.cancelQueries({ queryKey })
    void queryClient.invalidateQueries({ queryKey })
  }

  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])

  // Đồng bộ reactive qua Event Bus
  useEffect(() => {
    const handleStateChange = () => {
      loadProjects()
    }
    window.addEventListener('roadguard_state_change', handleStateChange)
    return () => window.removeEventListener('roadguard_state_change', handleStateChange)
  }, [loadProjects])

  const [filterTab, setFilterTab] = useState<ProjectFilterTab>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState<ProjectViewMode>('grid')

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => {
      setToastMessage(null)
    }, 4000)
  }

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
  const currentProjects = denied ? [] : projects
  const closures = useQueries({ queries: currentProjects.map(project => projectClosureQuery(authEpoch, project.id)) })
  const scopedProjects = currentProjects.map((project, index) => ({
    ...project, operationalClosure: closures[index].data?.data.operationalClosure,
  }))
  const closureErrors = closures.filter(query => query.isError)
  const loadingClosures = closures.some(query => query.isPending)
  const statusFilterLoading = (filterTab === 'ACTIVE' || filterTab === 'CLOSED') && loadingClosures ||
    (filterTab === 'NEAR_EXPIRY' || filterTab === 'PENDING_ALIGNMENT') && waitingForFacts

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
  const showCounts = allFactsRead && !denied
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
        scopedCount={catalog.data || showCounts ? scopedProjects.length : undefined}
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
        <div role="alert" className="rg-alert rg-alert-warn">
          <Icon name="warning" size={16} className="shrink-0 mt-px" />
          <p className="flex-1 min-w-0">{loadError}</p>
          <button type="button" className="shrink-0 font-semibold underline cursor-pointer" onClick={() => { refreshCatalog(); void loadProjects() }}>Thử lại</button>
        </div>
      )}

      {!loadError && currentProjects.some(p => p.stats_error) && <div role="alert" className="rg-alert rg-alert-warn">
        <Icon name="warning" size={16} className="shrink-0 mt-px" />
        <p className="flex-1 min-w-0">Một phần thông tin nhân sự hoặc thống kê chưa tải được. Dữ liệu dự án đã tải vẫn được giữ.</p>
        <button type="button" className="shrink-0 font-semibold underline cursor-pointer" onClick={() => { void loadProjects() }}>Thử lại</button>
      </div>}
      {closureErrors.length > 0 && <div role="alert" className="rg-alert rg-alert-warn">
        <p className="flex-1">Chưa tải được trạng thái đóng vận hành của một số dự án.</p>
        <button type="button" className="shrink-0 font-semibold underline" onClick={() => closureErrors.forEach(query => { void query.refetch() })}>Thử lại</button>
      </div>}
      {!isLoading && !loadError && !statusFilterLoading && filteredProjects.length === 0 && <div role="status" className="rg-empty">
        <Icon name="inbox" size={18} className="text-slate-400" />
        <p>{projects.length === 0 ? 'Không có dự án trong phạm vi được cấp từ CSDL.' : 'Không có dự án phù hợp bộ lọc.'}</p>
      </div>}
      {isLoading || statusFilterLoading ? (
        <div className="p-12 text-center bg-white rounded-xl border border-slate-200 text-slate-500 text-xs flex flex-col items-center justify-center gap-2">
          <Icon name="sync" size={24} className="animate-spin text-brand-gold" />
          <span>{isLoading ? 'Đang tải danh sách dự án…' : 'Đang đọc dữ liệu bộ lọc…'}</span>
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

      {/* TOAST FEEDBACK FLOATING NOTIFICATION */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom-5 duration-300">
          <div className="px-4 py-3 bg-slate-900 text-white rounded-lg shadow-xl flex items-center gap-2.5 border border-slate-800 text-xs">
            <span className="w-2 h-2 rounded-full bg-brand-gold shrink-0"></span>
            <span className="font-medium">{toastMessage}</span>
          </div>
        </div>
      )}
    </div>
  )
}

export default ProjectList
