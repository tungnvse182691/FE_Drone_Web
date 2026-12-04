import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { SkeletonLayout } from '../../components/ui/StateBlocks'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { DefectCatalogTab } from './system-control/DefectCatalogTab'
import { RetentionLegalHoldTab } from './system-control/RetentionLegalHoldTab'
import { SystemControlHeader } from './system-control/SystemControlHeader'
import { ProjectRetentionDetailModal } from './system-control/ProjectRetentionDetailModal'
import { LegalHoldModal } from './system-control/LegalHoldModal'
import { useSystemControlState } from './system-control/useSystemControlState'

export const SystemControl: React.FC = () => {
  const { user, authEpoch } = useAuthStore()
  return <SystemControlWorkspace key={`${authEpoch}:${user?.id}:${user?.role}`} />
}

const SystemControlWorkspace: React.FC = () => {
  const user = useAuthStore(state => state.user)
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const isPM = user?.role === RoleCode.PROJECT_MANAGER
  const canSeeTabs = isSupervisor || isPM

  const s = useSystemControlState(user, isSupervisor)

  return (
    <div className="flex flex-col gap-5 max-w-[1720px] mx-auto w-full pb-16">
      {/* 1. Header chuyên biệt cho Lưu trữ hồ sơ & Phong tỏa pháp lý */}
      <SystemControlHeader
        isSupervisor={isSupervisor}
      />

      {/* 2. Tabs Navigation */}
      {canSeeTabs && (
        <div className="rg-holo-card px-4 py-3 rounded-xl flex items-center gap-2 overflow-x-auto select-none">
          <div className="inline-flex items-center gap-1.5 flex-wrap">
            <ArcButton
              type="button"
              size="sm"
              variant={s.activeTab === 'retention-legal-hold' ? 'primary' : 'secondary'}
              onClick={() => s.setActiveTab('retention-legal-hold')}
              className="gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]">inventory_2</span>
              <span>Lưu trữ &amp; Phong tỏa pháp lý</span>
            </ArcButton>

            <ArcButton
              type="button"
              size="sm"
              variant={s.activeTab === 'defect-catalog' ? 'primary' : 'secondary'}
              onClick={() => s.setActiveTab('defect-catalog')}
              className="gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]">fact_check</span>
              <span>Danh mục khiếm khuyết TCVN</span>
              {isPM && s.activeTab === 'defect-catalog' && !s.defectCatalogLoading && !s.defectCatalogError && (
                <span className="ml-1 px-2 py-0.2 rounded-full text-[10px] font-bold bg-black/20">
                  {s.defectCatalog.length} quy tắc
                </span>
              )}
            </ArcButton>
          </div>
        </div>
      )}

      {/* 3. Nội dung trang */}
      <div className="w-full">
        {s.activeTab === 'retention-legal-hold' && s.isLoading && <SkeletonLayout variant="table" />}
        {s.activeTab === 'retention-legal-hold' && s.readError && (
          <div role="alert" className="rg-holo-card p-4 text-xs text-rose-400 flex items-center justify-between">
            <span>{s.readError}</span>
            <ArcButton type="button" variant="secondary" size="sm" onClick={() => void s.reloadData()}>
              Thử lại
            </ArcButton>
          </div>
        )}
        {s.activeTab === 'retention-legal-hold' && !s.readError && !s.isLoading && (
          <RetentionLegalHoldTab
            legalHoldProjects={s.legalHoldProjects}
            isSupervisor={isSupervisor}
            handleToggleLegalHold={s.handleToggleLegalHold}
            onOpenLegalHoldModal={s.handleOpenLegalHoldModal}
            onViewProjectDetail={s.handleViewProjectDetail}
          />
        )}

        {canSeeTabs && s.activeTab === 'defect-catalog' && (
          <DefectCatalogTab
            defectCatalog={s.defectCatalog}
            loading={s.defectCatalogLoading}
            error={s.defectCatalogError}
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
        onClose={() => s.setShowLegalHoldModal(false)}
        onConfirm={s.handleConfirmLegalHold}
      />
    </div>
  )
}

export default SystemControl
