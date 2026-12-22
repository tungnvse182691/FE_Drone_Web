import React, { useState, useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { projectService, personnelService } from '../../api/services'
import { useToastStore } from '../../store/toastStore'
import { ErrorState, PartialFailureBanner, SkeletonLayout } from '../../components/ui/StateBlocks'
import { useRouteBreadcrumb } from '../../components/layout/BreadcrumbContext'
import { Segment, ProjectMember } from './project-overview/types'
import { projectListKey, projectMembersQuery, refreshProjectFacts } from '../../api/services/projectQueries'
import { ProjectOverviewHeader } from './project-overview/ProjectOverviewHeader'
import { ProjectHighlightsGrid } from './project-overview/ProjectHighlightsGrid'
import { ProjectPersonnelCard } from './project-overview/ProjectPersonnelCard'
import { CloseProjectModal } from './projects/CloseProjectModal'
import { projectClosureQuery } from './projects/projectClosureQuery'
import { ProjectRenewScopeCard } from './project-overview/ProjectRenewScopeCard'
import { ProjectConstructionCard } from './project-overview/ProjectConstructionCard'
import { ProjectLocalityCard } from './project-overview/ProjectLocalityCard'
import { ProjectWarrantyCard } from './project-overview/ProjectWarrantyCard'

export type { Segment, ProjectMember }

export const ProjectOverview: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const projectId = id || ''
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)

  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'
  const submissionScope = `${authEpoch}:${projectId}`
  const queryClient = useQueryClient()
  const actor = [authEpoch, user?.id, user?.role] as const
  const [includeHistory, setIncludeHistory] = useState(false)
  const [closureModalScope, setClosureModalScope] = useState('')
  const detailKey = ['project-detail', ...actor, projectId] as const
  const detail = useQuery({
    queryKey: detailKey,
    queryFn: async ({ signal }) => (await projectService.fetchProjectById(projectId, signal)) ?? null,
    enabled: !!user && !!projectId,
  })
  const project = detail.data
  const syncSupervisors = isSupervisor && project?.id === projectId && project?.status === 'ACTIVE'
  React.useEffect(() => {
    if (!syncSupervisors || !user?.id) return
    let active = true
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['project-members', authEpoch, user.id, user.role, projectId] })
    void personnelService.syncProjectSupervisors(projectId).then(changed => {
      if (active && changed) void refresh()
    }).catch(error => {
      if (!active || useAuthStore.getState().authEpoch !== authEpoch) return
      void refresh()
      useToastStore.getState().error(error.response?.status === 403
        ? 'Tài khoản không có quyền quản trị giám sát dự án.'
        : error.response ? 'Không đồng bộ được giám sát dự án. Vui lòng tải lại trang.' : error.message)
    })
    return () => { active = false }
  }, [syncSupervisors, projectId, authEpoch, user?.id, user?.role, queryClient])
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

  const dynamicProjectLabel =
    project && project.id === projectId
      ? project.code && project.name && !project.name.toLowerCase().includes(project.code.toLowerCase())
        ? `${project.code} · ${project.name}`
        : project.name || project.code
      : !isLoading && project === null
        ? 'Không tìm thấy dự án'
        : undefined
  useRouteBreadcrumb(dynamicProjectLabel ? { currentLabel: dynamicProjectLabel } : null)
  const membersQuery = projectMembersQuery(actor, projectId, includeHistory)
  const memberRead = useQuery({
    ...membersQuery,
    enabled: !!project,
  })
  const primaryKey = ['project-primary-pm', ...actor, projectId] as const
  const primaryRead = useQuery({
    queryKey: primaryKey,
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
  const memberError = memberRead.isError ? 'Chưa tải được thành viên dự án. Vui lòng thử lại.' : null
  const primaryError = facts?.primaryError && primaryRead.isError ? 'Chưa tải được phân công PM chính. Vui lòng thử lại.' : null
  const closure = useQuery({
    ...projectClosureQuery(authEpoch, projectId),
    enabled: !!project,
  })
  const alignmentDetail = {
    mainlineLengthKm: facts?.mainlineLengthKm ?? Number.NaN,
    branchesLengthKm: facts?.branchesLengthKm ?? Number.NaN,
    branchesCount: facts?.branchesCount ?? Number.NaN,
  }

  const showToast = useCallback((msg: string) => {
    useToastStore.getState().success(msg)
  }, [])

  const refreshProjectList = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: projectListKey(authEpoch, user?.id, user?.role) })
  }, [queryClient, authEpoch, user?.id, user?.role])

  const refreshMembers = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['project-members', ...actor, projectId] }),
      queryClient.invalidateQueries({ queryKey: detailKey, exact: true }),
    ])
    const refreshedProject = queryClient.getQueryData<typeof project>(detailKey)
    if (refreshedProject?.server_facts?.primaryError) {
      await queryClient.invalidateQueries({ queryKey: primaryKey, exact: true })
    }
    refreshProjectList()
    const state = queryClient.getQueryState(membersQuery.queryKey)
    return state?.status === 'success' && !state.isInvalidated
  }

  if (projectError && !project) {
    return (
      <ErrorState
        title="Không thể tải hồ sơ dự án"
        message={projectError}
        onRetry={() => {
          void loadProjectData()
        }}
      />
    )
  }
  if (isLoading || !project || project.id !== projectId) {
    return <SkeletonLayout variant="detail" />
  }

  const projectWithClosure = { ...project, operationalClosure: closure.data?.data.operationalClosure }
  const actorNames = new Map<string, string>()
  for (const member of memberRead.data ?? []) {
    if (member.userId && member.displayName?.trim()) actorNames.set(member.userId, member.displayName.trim())
  }
  if (primaryPm?.displayName?.trim()) actorNames.set(primaryPm.userId, primaryPm.displayName.trim())
  if (user?.full_name?.trim()) actorNames.set(user.id, user.full_name.trim())

  return (
    <div className="space-y-4 font-body">
      {projectError && (
        <ErrorState
          message={projectError}
          onRetry={() => {
            void loadProjectData()
          }}
        />
      )}
      {!isSupervisor && closure.isError && (
        <PartialFailureBanner
          title="Chưa tải được trạng thái đóng vận hành"
          message="Hệ thống chưa xác minh được trạng thái đóng vận hành từ máy chủ."
          onRetry={() => {
            void closure.refetch()
          }}
        />
      )}
      {project.stats_error && (
        <PartialFailureBanner
          title="Thiếu một phần dữ liệu thống kê"
          message="Một phần thông tin nhân sự hoặc thống kê chưa tải được. Các số liệu đã tải vẫn được giữ."
          onRetry={() => {
            void loadProjectData()
          }}
        />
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
        basePath={basePath}
        isSupervisor={isSupervisor}
        onNavigate={navigate}
        submission={submission.data}
        mainlineLengthKm={alignmentDetail.mainlineLengthKm}
        branchesLengthKm={alignmentDetail.branchesLengthKm}
        branchesCount={alignmentDetail.branchesCount}
      />

      <div className="grid min-w-0 items-start gap-3 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          {(user?.role === RoleCode.SUPERVISOR || user?.role === RoleCode.PROJECT_MANAGER) && (
            <ProjectConstructionCard key={`${authEpoch}:${user.id}:${project.id}`} projectId={project.id} actorId={user.id} isSupervisor={isSupervisor} actorNames={actorNames} />
          )}
          <aside aria-label="Tài liệu, bàn giao và bảo hành" className="min-w-0">
            <ProjectWarrantyCard key={`sources:${authEpoch}:${projectId}`} projectId={projectId} onOpenCoverage={()=>navigate(`${basePath}/fast-track?view=policy&projectId=${encodeURIComponent(projectId)}`)}/>
          </aside>
        </div>
        <div className="min-w-0 space-y-3">
          <ProjectPersonnelCard
            key={`personnel:${submissionScope}`}
            members={members}
            loading={memberRead.isPending}
            refreshing={memberRead.isRefetching}
            membersLoaded={memberRead.isSuccess}
            hasMemberData={memberRead.data !== undefined}
            project={project}
            memberError={memberError}
            primaryError={primaryError}
            primaryPm={primaryPm}
            includeHistory={includeHistory}
            onChangeHistory={setIncludeHistory}
            onReloadMembers={refreshMembers}
            showToast={showToast}
          />
          {isSupervisor && (
            <ProjectLocalityCard
              projectId={project.id}
              fallbackDescription={project.region}
              onSaved={() => {
                refreshProjectFacts(queryClient, authEpoch, user?.id, user?.role, project.id)
                void loadProjectData()
                refreshProjectList()
              }}
            />
          )}
          {isSupervisor && <ProjectRenewScopeCard key={`renew:${submissionScope}`} projectId={project.id}
            view={closure.data?.data} readError={closure.isError} onReload={closure.refetch} />}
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
