import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { FieldTaskFilterResponseError, fieldTaskService } from '../../api/services/fieldTaskService'
import { projectService } from '../../api/services/projectService'
import { FieldTask, FieldTaskStatus, HubProject } from '../../types/domain'
import { Icon } from '../../components/ui/Icon'
import { ButtonGroup } from '@/components/arc/button-group/button-group'
import { FieldTasksHeader } from './field-tasks/FieldTasksHeader'
import { MeasurementsTab } from './field-tasks/MeasurementsTab'
import { reportKeepNewCommands } from '../../api/services/reportKeepNewCommands'

export const FieldTasks: React.FC = () => {
  const [searchParams,setSearchParams] = useSearchParams()
  const requestedProject=searchParams.get('projectId') || 'ALL',linkedDefect=searchParams.get('defectId') || ''
  const tabParam = searchParams.get('tab')
  const highlightCode = searchParams.get('highlightCode')

  const { user, authEpoch } = useAuthStore()
  const actorScope = `${authEpoch}:${user?.id}:${user?.role}`
  const currentActor = useRef(actorScope)
  currentActor.current = actorScope
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const isPM = user?.role === RoleCode.PROJECT_MANAGER

  const navigate = useNavigate()

  // ?tab=CONFLICTS (liên kết cũ): BE không có API xung đột → chuyển sang màn Điều phối ngoại tuyến
  useEffect(() => {
    if (tabParam === 'CONFLICTS') {
      navigate(isSupervisor ? '/sup/offline' : '/pm/offline', { replace: true })
    }
  }, [tabParam, isSupervisor, navigate])

  // Danh mục tuyến đường / dự án lấy thật 100% từ CSDL Backend
  const [availableProjects, setAvailableProjects] = useState<HubProject[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>(requestedProject)
  const [projectsLoaded,setProjectsLoaded]=useState(false)
  const linkedReport = searchParams.get('reportId')
  const linkedSourceScope = isPM && requestedProject !== 'ALL' && linkedDefect && linkedReport
    ? JSON.stringify([actorScope, requestedProject, linkedDefect, linkedReport]) : ''
  const [linkedSource, setLinkedSource] = useState<{ scope: string; error: string }>()
  const linkedSourceError = linkedSource?.scope === linkedSourceScope ? linkedSource.error : ''
  const linkedSourceReady = !linkedSourceScope || linkedSource?.scope === linkedSourceScope && !linkedSourceError
  useEffect(()=>{setSelectedProjectId(requestedProject)},[requestedProject,actorScope])
  useEffect(() => {
    if (!linkedSourceScope || !linkedReport) return
    const controller = new AbortController()
    reportKeepNewCommands.read(requestedProject, linkedReport, controller.signal).then(result => {
      if (!controller.signal.aborted) setLinkedSource({
        scope: linkedSourceScope,
        error: result?.defect.id === linkedDefect ? '' : 'Khiếm khuyết trong liên kết không khớp quyết định nguồn. Chưa lập FIELD.',
      })
    }).catch(error => {
      if (!controller.signal.aborted) setLinkedSource({ scope: linkedSourceScope, error: error.message })
    })
    return () => controller.abort()
  }, [linkedSourceScope, requestedProject, linkedReport, linkedDefect])

  // Dữ liệu danh sách nhiệm vụ đo đạc hiện trường từ CSDL Backend
  const [statusFilter, setStatusFilter] = useState<FieldTaskStatus | 'ALL'>('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [projectPage, setProjectPage] = useState({ scope: '', index: 0, afterId: undefined as string | undefined, previous: [] as string[] })
  const [loaded, setLoaded] = useState<{key:string; items:FieldTask[]; nextCursor: string|null}>()
  const [revision, setRevision] = useState(0)
  const [isLoadingTasks, setIsLoadingTasks] = useState<boolean>(true)
  const [apiError, setApiError] = useState<string | null>(null)

  // Toast Notification State
  const [toast, setToast] = useState<{ message: string; type?: 'success' | 'info' | 'error' } | null>(null)

  const showToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToast({ message, type })
    setTimeout(() => {
      setToast(null)
    }, 4000)
  }

  const loadProjects = useCallback(async () => {
    setAvailableProjects([]);setProjectsLoaded(false)
    try {
      const hubProjects = await projectService.fetchProjectCatalog()
      if (currentActor.current !== actorScope) return
      setAvailableProjects(hubProjects)
      setProjectsLoaded(true)
    } catch (err: any) {
      if (currentActor.current !== actorScope) return
      console.error('Lỗi tải danh mục dự án từ CSDL:', err)
      setApiError(err?.message || 'Không thể tải danh sách dự án từ CSDL')
    }
  }, [actorScope])

  const scope = JSON.stringify([actorScope, selectedProjectId, statusFilter, searchTerm.trim()])
  const page = projectPage.scope === scope ? projectPage : { scope, index: 0, afterId: undefined, previous: [] }
  const pageProjects = selectedProjectId === 'ALL' ? availableProjects : availableProjects.filter(project => project.id === selectedProjectId)
  const project = pageProjects[page.index]
  const pageKey = JSON.stringify([scope, project?.id, page.afterId, revision])
  const latestPage = useRef(pageKey)
  latestPage.current = pageKey
  const fieldTasks = loaded?.key === pageKey ? loaded.items : []
  const nextCursor = loaded?.key === pageKey ? loaded.nextCursor : null
  const filterStatus = statusFilter === 'ALL' ? undefined : statusFilter
  const searchCode = searchTerm.trim()
  useEffect(() => {
    const controller = new AbortController()
    const current = () => !controller.signal.aborted && latestPage.current === pageKey
    if (!projectsLoaded || !project) {
      setIsLoadingTasks(false)
      if (projectsLoaded && selectedProjectId !== 'ALL') setApiError('Dự án không thuộc danh mục được phép đọc.')
      return
    }
    setApiError(null)
    if (searchCode.length > 80) {
      setIsLoadingTasks(false)
      setApiError('Mã tìm kiếm tối đa 80 ký tự.')
      return
    }
    setIsLoadingTasks(true)
    const timer = window.setTimeout(() => {
      fieldTaskService.getTaskPage(project, { status: filterStatus, search: searchCode, afterId: page.afterId }, controller.signal)
        .then(result => {
          if (current()) setLoaded({ key: pageKey, ...result })
        })
        .catch(error => {
          if (current()) setApiError(error instanceof FieldTaskFilterResponseError ? error.message :
            error?.response?.status === 403 ? 'Bạn không có quyền đọc nhiệm vụ của dự án.' : 'Không tải được danh sách nhiệm vụ.')
        })
        .finally(() => { if (current()) setIsLoadingTasks(false) })
    }, searchCode ? 250 : 0)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [pageKey, project, page.afterId, projectsLoaded, selectedProjectId, filterStatus, searchCode])

  const nextPage = () => {
    if (loaded?.key !== pageKey) return
    if (nextCursor) {
      if (page.previous.includes(nextCursor) || nextCursor === page.afterId) {
        setApiError('Máy chủ trả lại trang đã đọc. Hãy tải lại danh sách.')
        return
      }
      setProjectPage({ ...page, afterId: nextCursor, previous: [...page.previous, ...(page.afterId ? [page.afterId] : [])] })
    } else if (page.index + 1 < pageProjects.length) {
      setProjectPage({ scope, index: page.index + 1, afterId: undefined, previous: [] })
    }
  }
  const loadTasks = async () => {
    setProjectPage({ scope, index: 0, afterId: undefined, previous: [] })
    setRevision(value => value + 1)
  }

  const handleSelectProject = (projId: string) => {
    setProjectPage({ scope: '', index: 0, afterId: undefined, previous: [] })
    setRevision(value => value + 1)
    setSelectedProjectId(projId)
    const next=new URLSearchParams(searchParams);next.set('projectId',projId);next.delete('defectId');next.delete('reportId');next.delete('decisionId');setSearchParams(next,{replace:true})
    const p = availableProjects.find((x) => x.id === projId)
    if (p) {
      showToast(`Đã lọc tuyến đường: ${p.code} - ${p.name}`, 'info')
    } else {
      showToast('Đang hiển thị toàn bộ các tuyến đường phụ trách', 'info')
    }
  }

  useEffect(() => {void loadProjects()},[loadProjects])

  return (
    <div className="space-y-4">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-4 right-4 z-[10000] max-w-[calc(100vw-2rem)] p-4 rounded-xl shadow-lg border text-sm font-semibold flex items-center gap-2 ${
            toast.type === 'error'
              ? 'bg-rose-50 text-rose-800 border-rose-300'
              : toast.type === 'info'
              ? 'bg-amber-50 text-amber-900 border-amber-300'
              : 'bg-emerald-50 text-emerald-800 border-emerald-300'
          }`}
        >
          <Icon
            name={toast.type === 'error' ? 'error' : toast.type === 'info' ? 'info' : 'check_circle'}
            size={18}
          />
          <span>{toast.message}</span>
        </div>
      )}

      {/* Thông báo lỗi nếu có */}
      {linkedSourceError && <p role="alert" className="text-xs text-rose-700">{linkedSourceError}</p>}
      {apiError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <Icon name="error" size={16} className="text-rose-600 shrink-0" />
            <span>{apiError}</span>
          </div>
          <button
            type="button"
            onClick={() => setApiError(null)}
            className="text-rose-500 hover:text-rose-800 cursor-pointer"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {/* Header & 4 Thẻ KPI Đo Đạc Hiện Trường */}
      <FieldTasksHeader
        isSupervisor={isSupervisor}
        isPM={isPM}
        fieldTasks={fieldTasks}
        taskPageReady={loaded?.key === pageKey}
        projects={availableProjects}
        selectedProjectId={selectedProjectId}
        onSelectProject={handleSelectProject}
      />

      {/* Bảng Nhật Ký Nhiệm Vụ Đo Đạc Hiện Trường */}
      <MeasurementsTab
        key={`${actorScope}:${selectedProjectId}`}
        fieldTasks={fieldTasks}
        onRefreshTasks={loadTasks}
        statusFilter={statusFilter}
        searchTerm={searchTerm}
        onStatusFilter={value => { setProjectPage({ scope: '', index: 0, afterId: undefined, previous: [] }); setRevision(n => n + 1); setStatusFilter(value) }}
        onSearchTerm={value => { if (value.trim() !== searchCode) { setProjectPage({ scope: '', index: 0, afterId: undefined, previous: [] }); setRevision(n => n + 1) }; setSearchTerm(value) }}
        highlightCode={highlightCode}
        isLoading={isLoadingTasks}
        showToast={showToast}
        isSupervisor={isSupervisor}
        selectedProjectId={selectedProjectId}
        projects={availableProjects}
        linkedDefectId={linkedSourceReady ? linkedDefect : ''}
        onOpenFastTrack={defectId=>navigate(`${isSupervisor?'/sup':'/pm'}/fast-track?${new URLSearchParams({projectId:selectedProjectId,...(defectId?{defectId,open:'prepare'}:{})})}`)}
      />
      {project && (
        <div className="rg-holo-card px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-mono opacity-80">
            {selectedProjectId === 'ALL' ? `${project.name} · ` : ''}
            {fieldTasks.length} bản ghi trên trang
          </span>
          <ButtonGroup
            label="Điều hướng trang nhiệm vụ"
            variant="outline"
            size="sm"
            items={[
              {
                id: 'first',
                label: 'Trang đầu',
                onSelect: () => { void loadTasks() },
              },
              {
                id: 'next',
                label: 'Trang tiếp',
                disabled: isLoadingTasks || loaded?.key !== pageKey || (!nextCursor && page.index + 1 >= pageProjects.length),
                onSelect: nextPage,
              },
            ]}
          />
        </div>
      )}
    </div>
  )
}
export default FieldTasks
