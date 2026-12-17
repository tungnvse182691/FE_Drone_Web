import '../records.css'
import '../(pm)/officeSupport.css'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import React from 'react'
import { ErrorState, SkeletonLayout } from '../../components/ui/StateBlocks'
import { useAuthStore } from '../../store/authStore'
import { OfflineRetentionEvaluations } from '../(pm)/OfflineRetentionEvaluations'
import { pm12InfiniteQueryOptions, selectPm12Session } from '../../api/pm12'
import { RoleCode } from '../../types/enums'
import { DefectCatalogTab } from './system-control/DefectCatalogTab'
import { RetentionLegalHoldTab } from './system-control/RetentionLegalHoldTab'
import { SystemControlHeader } from './system-control/SystemControlHeader'
import { ProjectRetentionDetailModal } from './system-control/ProjectRetentionDetailModal'
import { LegalHoldModal } from './system-control/LegalHoldModal'
import { useSystemControlState } from './system-control/useSystemControlState'

export const SystemControl: React.FC = () => {
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  return <SystemControlWorkspace key={`${authEpoch}:${user?.id}:${user?.role}`} />
}

const SystemControlWorkspace: React.FC = () => {
  const user = useAuthStore(state => state.user)
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const isPM = user?.role === RoleCode.PROJECT_MANAGER
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const tab = params.get('tab')
  const activeTab = (isSupervisor || isPM) && (tab === 'catalog' || tab === 'defect-catalog')
    ? 'catalog' : 'retention'

  if (isSupervisor && (tab === 'accounts' || tab === 'personnel')) {
    const next = new URLSearchParams(params)
    next.delete('tab')
    return <Navigate replace to={{ pathname: '/sup/personnel', search: next.toString() }} />
  }

  const supervisorTab = activeTab === 'catalog' ? 'defect-catalog' : 'retention-legal-hold'
  if (isSupervisor && (pathname !== '/sup/system-control' || tab !== supervisorTab)) {
    const next = new URLSearchParams(params)
    next.set('tab', supervisorTab)
    return <Navigate replace to={{ pathname: '/sup/system-control', search: next.toString() }} />
  }

  return (
    <div className="office-support rg-retention">
      <SystemControlHeader isSupervisor={isSupervisor} activeTab={activeTab} />
      {(isSupervisor || isPM) && (
        <nav className="flex flex-wrap gap-2" aria-label="Kiểm soát hệ thống">
          {isSupervisor && <Link className="office-support-link" to="/sup/personnel">Tài khoản</Link>}
          {([['retention', 'Lưu trữ hồ sơ'], ['catalog', 'Danh mục lỗi']] as const).map(([value, label]) => {
            const next = new URLSearchParams(params)
            next.set('tab', isSupervisor ? (value === 'catalog' ? 'defect-catalog' : 'retention-legal-hold') : value)
            next.delete('code')
            return <Link key={value} className="office-support-link" aria-current={activeTab === value ? 'page' : undefined}
              to={{ search: next.toString() }}>{label}</Link>
          })}
        </nav>
      )}
      {activeTab === 'catalog'
        ? <DefectCatalogTab />
        : <RetentionWorkspace user={user} isSupervisor={isSupervisor} />}
    </div>
  )
}

function RetentionWorkspace({ user, isSupervisor }: {
  user: ReturnType<typeof useAuthStore.getState>['user']
  isSupervisor: boolean
}) {
  const [params, setParams] = useSearchParams()
  const [evaluationId, setEvaluationId] = React.useState<string>()
  const queryClient = useQueryClient()
  const session = selectPm12Session(useAuthStore.getState())
  const selectedProject = params.get('projectId')?.toLowerCase()
  const s = useSystemControlState(user, isSupervisor)
  const { setShowProjectDetailModal, setShowLegalHoldModal } = s
  React.useEffect(() => {
    setShowProjectDetailModal(false)
    setShowLegalHoldModal(false)
  }, [selectedProject, setShowProjectDetailModal, setShowLegalHoldModal])

  const hasProjectFilter = !!selectedProject && selectedProject !== 'all'
  const scopedProjects = s.legalHoldProjects.filter(project =>
    !hasProjectFilter || project.project_id.toLowerCase() === selectedProject,
  )
  const activeProject = scopedProjects[0]?.project_id
  const projectInScope = hasProjectFilter ? scopedProjects[0] : undefined
  const inRetentionScope = (projectId?: string) => scopedProjects.some(project => project.project_id === projectId)

  return (
    <>
      {!s.isLoading && !s.readError && (
        <div>
          <select
            className="rg-input max-w-full sm:!w-auto"
            aria-label="Dự án lưu trữ"
            value={hasProjectFilter ? activeProject ?? 'unavailable' : ''}
            onChange={event => {
              const next = new URLSearchParams(params)
              if (event.target.value) next.set('projectId', event.target.value)
              else next.delete('projectId')
              setParams(next)
            }}
          >
            <option value="">Tất cả dự án</option>
            {hasProjectFilter && !activeProject && <option value="unavailable" disabled>Dự án ngoài phạm vi</option>}
            {s.legalHoldProjects.map(project => (
              <option key={project.project_id} value={project.project_id}>{project.project_name}</option>
            ))}
          </select>
        </div>
      )}
      <div className="w-full">
        {s.isLoading && <SkeletonLayout variant="table" />}
        {s.readError && (
          <ErrorState
            title="Không tải được dữ liệu kiểm soát hệ thống"
            message={s.readError}
            onRetry={() => { void s.reloadData() }}
          />
        )}
        {!s.readError && !s.isLoading && (
          <div className="space-y-5">
            {projectInScope && (
              <OfflineRetentionEvaluations key={projectInScope.project_id}
                projectId={projectInScope.project_id} session={session}
                onViewEvaluation={id => {
                  setEvaluationId(id)
                  s.handleViewProjectDetail(projectInScope)
                }} />
            )}
            <RetentionLegalHoldTab
              legalHoldProjects={scopedProjects}
              isSupervisor={isSupervisor}
              handleToggleLegalHold={s.handleToggleLegalHold}
              onOpenLegalHoldModal={s.handleOpenLegalHoldModal}
              onViewProjectDetail={project => {
                setEvaluationId(undefined)
                s.handleViewProjectDetail(project)
              }}
            />
          </div>
        )}

      </div>

      <ProjectRetentionDetailModal
        project={s.selectedProjectForDetail}
        evaluationId={evaluationId}
        onEvaluationCreated={() => {
          const project = s.selectedProjectForDetail
          if (!project) return
          const options = pm12InfiniteQueryOptions(session, 'ReadProjectsRetentionEvaluations', { projectId: project.project_id })
          void queryClient.resetQueries({ queryKey: options.queryKey.slice(0, 7) })
        }}
        isOpen={s.showProjectDetailModal && inRetentionScope(s.selectedProjectForDetail?.project_id)}
        onClose={() => setShowProjectDetailModal(false)}
      />

      <LegalHoldModal
        isOpen={isSupervisor && s.showLegalHoldModal && inRetentionScope(s.projectToSetLegalHold?.project_id)}
        project={s.projectToSetLegalHold}
        createHold={s.createHold}
        onClose={() => setShowLegalHoldModal(false)}
        onConfirm={s.handleConfirmLegalHold}
      />
    </>
  )
}

export default SystemControl
