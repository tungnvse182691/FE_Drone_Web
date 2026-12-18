import React, { useState, useEffect, useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useParams, useNavigate } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { projectService, personnelService } from '../../api/services'
import { useToastStore } from '../../store/toastStore'
import { ErrorState, PartialFailureBanner, SkeletonLayout } from '../../components/ui/StateBlocks'
import { Segment, ProjectMember } from './project-overview/types'
import { projectListKey } from '../../api/services/projectQueries'
import { ProjectOverviewHeader } from './project-overview/ProjectOverviewHeader'
import { ProjectMapPreviewCard } from './project-overview/ProjectMapPreviewCard'
import { ProjectHighlightsGrid } from './project-overview/ProjectHighlightsGrid'
import { ProjectTimelineStepper } from './project-overview/ProjectTimelineStepper'
import { ProjectPersonnelCard } from './project-overview/ProjectPersonnelCard'
import { EditProjectModal } from './projects/EditProjectModal'
import { CloseProjectModal } from './projects/CloseProjectModal'
import { projectClosureQuery } from './projects/projectClosureQuery'
import { ProjectRenewScopeCard } from './project-overview/ProjectRenewScopeCard'
import { ProjectConstructionCard } from './project-overview/ProjectConstructionCard'
import { ProjectLocalityCard } from './project-overview/ProjectLocalityCard'
import { ProjectWarrantyCard } from './project-overview/ProjectWarrantyCard'

import { ProjectFacts } from './projects/ProjectFacts'
import './projects/officeProjects.css'
import './projects/projectCatalog.css'

export type { Segment, ProjectMember }

export const ProjectOverview: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const projectId = id || ''
  const navigate = useNavigate()
  const { state, hash } = useLocation()
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)

  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'
  const catalogPath = basePath + '/projects'
  const returnTarget: unknown = state?.catalogReturn
  const fromCatalog = returnTarget === catalogPath ||
    (typeof returnTarget === 'string' && returnTarget.startsWith(catalogPath + '?'))
  const submissionScope = `${authEpoch}:${projectId}`
  const queryClient = useQueryClient()
  const actor = [authEpoch, user?.id, user?.role] as const
  const [includeHistory, setIncludeHistory] = useState(false)
  const [editScope, setEditScope] = useState('')
  const [closureModalScope, setClosureModalScope] = useState('')
  const detail = useQuery({
    queryKey: ['project-detail', ...actor, projectId],
    queryFn: async ({ signal }) => (await projectService.fetchProjectById(projectId, signal)) ?? null,
    enabled: !!user && !!projectId,
  })
  const project = detail.data
  const facts = project?.server_facts
  const submission = {
    data: facts?.submission ?? null,
    loading: detail.isPending,
    error: facts?.submissionError || '',
  }
  const isLoading = detail.isPending
  useEffect(() => {
    if (project?.id !== projectId || !hash) return
    const anchor = document.getElementById(hash.slice(1))
    anchor?.focus({ preventScroll: true })
    anchor?.scrollIntoView({ block: 'start' })
  }, [hash, project?.id, projectId])
  const projectError = detail.isError ? 'Không tải được hồ sơ dự án. Vui lòng thử lại.'
    : project === null ? 'Không tìm thấy dự án trong phạm vi được phép.' : null
  const { refetch: loadProjectData } = detail
  const memberRead = useQuery({
    queryKey: ['project-members', ...actor, projectId, includeHistory],
    queryFn: ({ signal }) => projectService.fetchProjectMembers(projectId, includeHistory, signal),
    enabled: !!project,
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
    enabled: !!project,
  })
  const showToast = useCallback((msg: string) => {
    useToastStore.getState().success(msg)
  }, [])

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

  const handover = (
    <section className="office-panel" aria-labelledby="project-facts-heading">
      <div className="section-head"><h2 id="project-facts-heading">{isSupervisor ? 'Hồ sơ bàn giao' : 'Thông tin dự án'}</h2></div>
      <div className="office-project-entry office-filter">
        <ProjectFacts project={projectWithClosure} showName={!isSupervisor} showIcon={!isSupervisor} />
        <dl className="project-summary">
          <div><dt>Địa bàn</dt><dd>{project.region || project.location_detail || 'Chưa thiết lập địa bàn'}</dd></div>
          {isSupervisor && <div><dt>PM chính</dt><dd>{primaryError || (primaryRead.isLoading
            ? 'Đang tải…' : primaryPm?.displayName || project.pm_name || 'Chưa phân công')}</dd></div>}
        </dl>
        <nav className="office-line" aria-label="Truy cập nhanh">
          <Link className="btn" to={basePath + '/projects/' + encodeURIComponent(project.id) + '/alignment'}>Tim tuyến</Link>
          {!isSupervisor && <Link className="btn" to={'/pm/field-tasks?' + new URLSearchParams({ projectId: project.id, view: 'policy' })}>Chính sách</Link>}
          {isSupervisor && project.status === 'ACTIVE' && projectWithClosure.operationalClosure !== 'CONFIRMED' && !detail.isError && (
            <Link className="btn" to={'/sup/team?' + new URLSearchParams({ projectId: project.id, assignPm: '1' })}>
              Phân công PM chính
            </Link>
          )}
          <a className="btn" href="#project-team">Nhân sự</a>
          <a className="btn" href="#project-records">Hồ sơ</a>
          <Link className="btn" to={basePath + '/map?' + new URLSearchParams({ projectId: project.id })}>Bản đồ tuyến</Link>
        </nav>
      </div>
    </section>
  )
  const dossier = (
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
    />
  )
  const team = (
    <div id="project-team" className="scroll-mt-24" tabIndex={-1}>
      <ProjectPersonnelCard
        key={submissionScope}
        members={members}
        loading={membersLoading}
        project={projectWithClosure}
        memberError={memberError}
        primaryError={primaryError}
        primaryPm={primaryPm}
        includeHistory={includeHistory}
        onChangeHistory={setIncludeHistory}
        onReloadMembers={refreshMembers}
        showToast={showToast}
      />
    </div>
  )
  const records = (
    <aside aria-label="Tài liệu, bàn giao và bảo hành" id="project-records" className="min-w-0 scroll-mt-24" tabIndex={-1}>
      <ProjectWarrantyCard key={`sources:${authEpoch}:${projectId}`} projectId={projectId} onOpenCoverage={()=>navigate(`${basePath}/fast-track?projectId=${encodeURIComponent(projectId)}`)}/>
    </aside>
  )
  const preview = !detail.isError && <ProjectMapPreviewCard projectId={project.id} onOpenAlignment={() => navigate(`${basePath}/projects/${project.id}/alignment`)} />

  return (
    <div className="office-projects-ui pm-office office-catalog project-workspace">
      <header className="page-head">
        <div>
          <h1>{project.name}</h1>
          {isSupervisor && <span className="office-record-code">{project.code}</span>}
        </div>
        <div className="office-line">
          {isSupervisor && !detail.isError && <button type="button" className="btn" aria-haspopup="dialog"
            onClick={() => setEditScope(submissionScope)}>Cập nhật dự án</button>}
          {fromCatalog ? (
            <button type="button" className="btn" onClick={() => navigate(-1)}>
              <ChevronLeft size={16} aria-hidden="true" /> Về danh mục
            </button>
          ) : (
            <Link className="btn" to={catalogPath}>
              <ChevronLeft size={16} aria-hidden="true" /> Về danh mục
            </Link>
          )}
        </div>
      </header>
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

      {isSupervisor && editScope === submissionScope && (
        <EditProjectModal key={submissionScope} projectId={project.id} onClose={() => setEditScope('')}
          onSaved={() => {
            setEditScope('')
            showToast('Đã cập nhật dự án')
            void loadProjectData()
            refreshProjectList()
          }} />
      )}
      {isSupervisor ? (
        <div className="sup-project-columns">
          {handover}
          {records}
          {team}
          {dossier}
        </div>
      ) : (
        <div className="office-project-layout office-layout">
          <div className="office-project-stack">
            {handover}
            {dossier}
          </div>
          {preview}
        </div>
      )}

      <ProjectHighlightsGrid project={project} />

      <div className="office-project-layout">
        <div className="office-project-stack">
          {isSupervisor ? preview : <>{team}{records}</>}
          {isSupervisor && <ProjectRenewScopeCard key={submissionScope} projectId={project.id}
            view={closure.data?.data} readError={closure.isError} onReload={closure.refetch} />}
        </div>
        <div className="office-project-stack">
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
