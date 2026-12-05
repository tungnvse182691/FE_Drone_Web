import React, { useState, useEffect, useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { projectService, personnelService } from '../../api/services'
import { Icon } from '../../components/ui/Icon'
import { Segment, ProjectMember } from './project-overview/types'
import { projectCatalogQuery, projectListKey, projectMembersQuery } from '../../api/services/projectQueries'
import { warmOfficeQuery } from '../../api/officeWarmup'
import { ProjectOverviewHeader } from './project-overview/ProjectOverviewHeader'
import { ProjectHighlightsGrid } from './project-overview/ProjectHighlightsGrid'
import { ProjectTimelineStepper } from './project-overview/ProjectTimelineStepper'
import { ProjectPersonnelCard } from './project-overview/ProjectPersonnelCard'
import { CloseProjectModal } from './projects/CloseProjectModal'
import { projectClosureQuery } from './projects/projectClosureQuery'
import { ProjectRenewScopeCard } from './project-overview/ProjectRenewScopeCard'
import { ProjectConstructionCard } from './project-overview/ProjectConstructionCard'
import { ProjectLocalityCard } from './project-overview/ProjectLocalityCard'
import { ProjectWarrantyCard } from './project-overview/ProjectWarrantyCard'

export type { Segment, ProjectMember }

const projectDetailQuery = (actor: readonly [number, string | undefined, string | undefined], projectId: string) => ({
  queryKey: ['project-detail', ...actor, projectId] as const,
  queryFn: async ({ signal }: { signal: AbortSignal }) => (await projectService.fetchProjectById(projectId, signal)) ?? null,
})

export function warmOfficeMenu(signal: AbortSignal, projectId?: string) {
  const { authEpoch, user } = useAuthStore.getState()
  if (user && projectId) {
    const actor = [authEpoch, user.id, user.role] as const
    return Promise.all([
      warmOfficeQuery(projectDetailQuery(actor, projectId), signal),
      warmOfficeQuery(projectMembersQuery(actor, projectId), signal),
    ])
  }
  return Promise.resolve()
}

export const ProjectOverview: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const projectId = id || ''
  const navigate = useNavigate()
  const { user, authEpoch } = useAuthStore()

  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'
  const submissionScope = `${authEpoch}:${projectId}`
  const queryClient = useQueryClient()
  const actor = [authEpoch, user?.id, user?.role] as const
  const [includeHistory, setIncludeHistory] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [closureModalScope, setClosureModalScope] = useState('')
  const detail = useQuery({
    ...projectDetailQuery(actor, projectId),
    enabled: !!user && !!projectId,
  })
  const project = detail.data
  const catalog = useQuery({
    ...projectCatalogQuery(...actor),
    select: data => data.items.some(item => item.projectId === projectId),
    enabled: !!user && !!projectId,
  })
  const canReadProject = project?.id === projectId || catalog.data === true
  const facts = project?.server_facts
  const submission = {
    data: facts?.submission ?? null,
    loading: detail.isPending,
    error: facts?.submissionError || '',
  }
  const isLoading = detail.isPending
  const projectError = detail.isError ? 'Không tải được hồ sơ dự án. Vui lòng thử lại.'
    : project === null ? 'Không tìm thấy dự án trong phạm vi được phép.' : null
  const { refetch: loadProjectData } = detail
  const memberRead = useQuery({
    ...projectMembersQuery(actor, projectId, includeHistory),
    enabled: canReadProject,
  })
  const primaryRead = useQuery({
    queryKey: ['project-primary-pm', ...actor, projectId],
    queryFn: ({ signal }) => personnelService.getPrimaryProjectManager(projectId, signal),
    enabled: !!project && (!facts || !!facts.primaryError),
  })
  const primaryPm = facts && !facts.primaryError ? facts.primary : primaryRead.data ?? null
  const members = (memberRead.data ?? []).map((m): ProjectMember => ({
    id: m.membershipId, user_id:m.userId, name: m.displayName || 'Chưa cập nhật tên', role_code: m.role,
    role_title: m.role === 'PM' ? 'Chỉ huy trưởng dự án' : m.role === 'OPERATOR' ? 'Phi công Drone' : m.role === 'CREW' ? 'Đội thi công' : m.role || 'Chưa cập nhật vai trò',
    role_badge: primaryPm?.userId === m.userId ? 'PM CHÍNH' : m.role || 'Chưa cập nhật',
    avatar: '', authority: '', contact: '', unit: '',
    valid_from: m.validFrom, valid_to: m.validTo, membership_status: m.status
  }))
  const membersLoading = memberRead.isLoading
  const memberError = memberRead.isError ? 'Chưa tải được thành viên dự án. Vui lòng thử lại.' : null
  const primaryError = facts?.primaryError && primaryRead.isError ? 'Chưa tải được phân công PM chính. Vui lòng thử lại.' : null
  const closure = useQuery({
    ...projectClosureQuery(authEpoch, projectId),
    enabled: canReadProject,
  })
  const alignmentDetail = {
    mainlineLengthKm: facts?.mainlineLengthKm ?? Number.NaN,
    branchesLengthKm: facts?.branchesLengthKm ?? Number.NaN,
    branchesCount: facts?.branchesCount ?? Number.NaN,
  }

  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3800)
  }

  const refreshProjectList = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: projectListKey(authEpoch, user?.id, user?.role) })
  }, [queryClient, authEpoch, user?.id, user?.role])

  const refreshMembers = async () => {
    await queryClient.invalidateQueries({ queryKey: ['project-members', ...actor, projectId], refetchType: 'none' })
    const [result, detailResult] = await Promise.all([memberRead.refetch(), loadProjectData()])
    if (detailResult.data?.server_facts?.primaryError) await primaryRead.refetch()
    refreshProjectList()
    return result.isSuccess
  }

  useEffect(() => {
    const refresh = () => { void loadProjectData() }
    window.addEventListener('roadguard_state_change', refresh)
    return () => window.removeEventListener('roadguard_state_change', refresh)
  }, [loadProjectData])

  if (projectError && !project) return <div role="alert" className="p-6 border rounded-xl text-sm text-rose-700">{projectError}<button type="button" className="ml-3 underline" onClick={() => { void loadProjectData() }}>Thử lại</button></div>
  if (isLoading || !project || project.id !== projectId) {
    return (
      <div className="p-16 text-center bg-white rounded-[20px] border-[1.5px] border-[#E2E5E9] text-slate-500 text-xs flex flex-col items-center justify-center gap-2 shadow-2xs">
        <Icon name="sync" size={24} className="animate-spin text-[#C9A227]" />
        <span>Đang tải hồ sơ dự án…</span>
      </div>
    )
  }

  const projectWithClosure = { ...project, operationalClosure: closure.data?.data.operationalClosure }

  return (
    <div className="space-y-4 font-body">
      {projectError && <div role="alert" className="text-sm text-rose-700">{projectError}<button type="button" onClick={() => { void loadProjectData() }}>Thử lại</button></div>}
      {!isSupervisor && closure.isError && <div role="alert" className="text-sm text-rose-700">
        Chưa tải được trạng thái đóng vận hành.
        <button type="button" className="ml-3 underline" onClick={() => { void closure.refetch() }}>Thử lại</button>
      </div>}
      {project.stats_error && <div role="alert" className="text-sm text-rose-700">
        Một phần thông tin nhân sự hoặc thống kê chưa tải được. Các số liệu đã tải vẫn được giữ.
        <button type="button" className="ml-3 underline" onClick={() => { void loadProjectData() }}>Thử lại</button>
      </div>}
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-in fade-in duration-200 text-xs">
          <Icon name="check_circle" size={18} className="text-emerald-400 shrink-0" />
          <span className="font-medium">{toastMessage}</span>
          <button onClick={() => setToastMessage(null)} className="text-slate-400 hover:text-white cursor-pointer ml-1">
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {/* 1. TOP BAR & BREADCRUMB CONTEXT */}
      <ProjectOverviewHeader
        submission={submission.data}
        submissionLoading={submission.loading}
        submissionError={submission.error}
        submissionReady={!submission.loading && !submission.error}
        onRetrySubmission={() => { void loadProjectData() }}
        project={projectWithClosure}
        basePath={basePath}
        isSupervisor={isSupervisor}
        onNavigate={navigate}
        onCloseProject={() => setClosureModalScope(submissionScope)}
        mainlineLengthKm={alignmentDetail.mainlineLengthKm}
        branchesLengthKm={alignmentDetail.branchesLengthKm}
        branchesCount={alignmentDetail.branchesCount}
      />

      {/* 2. PROJECT HIGHLIGHTS GRID (3 CARDS) */}
      <ProjectHighlightsGrid
        project={project}
        mainlineLengthKm={alignmentDetail.mainlineLengthKm}
        branchesLengthKm={alignmentDetail.branchesLengthKm}
        branchesCount={alignmentDetail.branchesCount}
      />

      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="min-w-0 space-y-4">
          <ProjectPersonnelCard
            key={submissionScope}
            members={members}
            loading={membersLoading}
            project={project}
            memberError={memberError}
            primaryError={primaryError}
            primaryPm={primaryPm}
            includeHistory={includeHistory}
            onChangeHistory={setIncludeHistory}
            onReloadMembers={refreshMembers}
            showToast={showToast}
          />
          <aside aria-label="Tài liệu, bàn giao và bảo hành" className="min-w-0">
            <ProjectWarrantyCard key={`sources:${authEpoch}:${projectId}`} projectId={projectId} onOpenCoverage={()=>navigate(`${basePath}/fast-track?projectId=${encodeURIComponent(projectId)}`)}/>
          </aside>
          {isSupervisor && <ProjectRenewScopeCard key={submissionScope} projectId={project.id}
            view={closure.data?.data} readError={closure.isError} onReload={closure.refetch} />}
        </div>
        <div className="min-w-0 space-y-4">
          <ProjectTimelineStepper
            geometryStatus={project.geometry_read_error ? null : project.server_facts?.geometryState === 'CONFIRMED' ? 'CONFIRMED' : submission.data?.status === 'CONFIRMED' ? null : submission.data?.status ?? null}
            project={projectWithClosure}
            basePath={basePath}
            isSupervisor={isSupervisor}
            onNavigate={navigate}
          />
          {(user?.role === RoleCode.SUPERVISOR || user?.role === RoleCode.PROJECT_MANAGER) && (
            <ProjectConstructionCard key={`${authEpoch}:${user.id}:${project.id}`} projectId={project.id} actorId={user.id} isSupervisor={isSupervisor} />
          )}
          {isSupervisor && <ProjectLocalityCard projectId={project.id} onSaved={() => { void loadProjectData(); refreshProjectList() }} />}
        </div>
      </div>

      {isSupervisor && closureModalScope === submissionScope && (
        <CloseProjectModal
          project={project}
          onClose={() => setClosureModalScope('')}
          onConfirmed={() => {
            showToast(`Đã xác nhận đóng vận hành dự án [${project.code}].`)
          }}
        />
      )}
    </div>
  )
}

export default ProjectOverview
