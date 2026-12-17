import '../(pm)/officeSupport.css'
import { useSearchParams } from 'react-router-dom'
import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { ErrorState, SkeletonLayout } from '../../components/ui/StateBlocks'
import { useAuthStore } from '../../store/authStore'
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
  const canSeeTabs = isSupervisor || isPM

  const [params, setParams] = useSearchParams()
  const selectedProject = params.get('projectId')?.toLowerCase()
  const activeTab = canSeeTabs && params.get('tab') === 'defect-catalog' ? 'defect-catalog' : 'retention-legal-hold'
  const s = useSystemControlState(user, isSupervisor, activeTab)
  const setActiveTab = (tab: typeof activeTab) => {
    const next = new URLSearchParams(params)
    next.set('tab', tab)
    setParams(next, { replace: true })
  }
  const scopedProjects = s.legalHoldProjects.filter(project =>
    !selectedProject || selectedProject === 'all' || project.project_id.toLowerCase() === selectedProject,
  )

  return (
    <div className="office-support">

      <SystemControlHeader
        isSupervisor={isSupervisor}
      />


      {canSeeTabs && (
        <nav className="flex flex-wrap items-center gap-3" aria-label="Kiểm soát hệ thống">
          <div className="inline-flex items-center gap-1.5 flex-wrap">
            <ArcButton
              type="button"
              size="sm"
              variant={activeTab === 'retention-legal-hold' ? 'primary' : 'secondary'}
              aria-pressed={activeTab === 'retention-legal-hold'}
              onClick={() => setActiveTab('retention-legal-hold')}
              className="gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]">inventory_2</span>
              <span>Lưu trữ &amp; Phong tỏa pháp lý</span>
            </ArcButton>

            <ArcButton
              type="button"
              size="sm"
              variant={activeTab === 'defect-catalog' ? 'primary' : 'secondary'}
              aria-pressed={activeTab === 'defect-catalog'}
              onClick={() => setActiveTab('defect-catalog')}
              className="gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]">fact_check</span>
              <span>Danh mục khiếm khuyết TCVN</span>
            </ArcButton>
          </div>
          {activeTab === 'retention-legal-hold' && !s.isLoading && !s.readError && (
            <select
              className="rg-input max-w-full sm:!w-auto"
              aria-label="Dự án lưu trữ"
              value={scopedProjects.length === 1 && selectedProject && selectedProject !== 'all' ? scopedProjects[0].project_id : ''}
              onChange={event => {
                const next = new URLSearchParams(params)
                if (event.target.value) next.set('projectId', event.target.value)
                else next.delete('projectId')
                setParams(next)
              }}
            >
              <option value="">Tất cả dự án</option>
              {s.legalHoldProjects.map(project => (
                <option key={project.project_id} value={project.project_id}>{project.project_name}</option>
              ))}
            </select>
          )}
        </nav>
      )}

      {/* 3. Nội dung trang */}
      <div className="w-full">
        {activeTab === 'retention-legal-hold' && s.isLoading && <SkeletonLayout variant="table" />}
        {activeTab === 'retention-legal-hold' && s.readError && (
          <ErrorState
            title="Không tải được dữ liệu kiểm soát hệ thống"
            message={s.readError}
            onRetry={() => { void s.reloadData() }}
          />
        )}
        {activeTab === 'retention-legal-hold' && !s.readError && !s.isLoading && (
          <RetentionLegalHoldTab
            legalHoldProjects={scopedProjects}
            isSupervisor={isSupervisor}
            handleToggleLegalHold={s.handleToggleLegalHold}
            onOpenLegalHoldModal={s.handleOpenLegalHoldModal}
            onViewProjectDetail={s.handleViewProjectDetail}
          />
        )}

        {canSeeTabs && activeTab === 'defect-catalog' && (
          <DefectCatalogTab
            defectCatalog={s.defectCatalog}
            loading={s.defectCatalogLoading}
            error={s.defectCatalogError}
            onRetry={s.retryDefectCatalog}
            isPM={isPM}
          />
        )}
      </div>

      {/* 6. Modal xem chi tiết hồ sơ lưu trữ & quyết định phong tỏa pháp lý của từng dự án */}
      <ProjectRetentionDetailModal
        project={s.selectedProjectForDetail}
        isOpen={s.showProjectDetailModal}
        onClose={() => s.setShowProjectDetailModal(false)}
      />

      {/* 7. Modal thiết lập / gỡ bỏ phong tỏa pháp lý (Legal Hold - QT14, BR-45) */}
      <LegalHoldModal
        isOpen={s.showLegalHoldModal}
        project={s.projectToSetLegalHold}
        createHold={s.createHold}
        onClose={() => s.setShowLegalHoldModal(false)}
        onConfirm={s.handleConfirmLegalHold}
      />
    </div>
  )
}

export default SystemControl
