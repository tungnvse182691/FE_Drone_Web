import React from 'react'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { DefectCatalogTab } from './system-control/DefectCatalogTab'
import { RetentionLegalHoldTab } from './system-control/RetentionLegalHoldTab'
import { SystemControlHeader } from './system-control/SystemControlHeader'
import { ProjectRetentionDetailModal } from './system-control/ProjectRetentionDetailModal'
import { LegalHoldModal } from './system-control/LegalHoldModal'
import { useSystemControlState } from './system-control/useSystemControlState'
export { warmOfficeRetention as warmOfficeMenu } from './system-control/useLegalHoldState'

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
    <div className="flex flex-col gap-5 max-w-[1720px] mx-auto w-full pb-16 bg-[#FEFAF7]">
      {/* 1. Header chuyên biệt cho Lưu trữ hồ sơ & Phong tỏa pháp lý */}
      <SystemControlHeader
        isSupervisor={isSupervisor}
      />

      {/* 2. Tabs Navigation (Chỉ hiển thị cho Supervisor khi cần chuyển sang AI Models hoặc Danh mục khiếm khuyết) */}
      {canSeeTabs && (
        <div className="bg-white border border-brand-border px-4 pt-2 rounded-xl shadow-2xs flex items-center gap-2 overflow-x-auto select-none">
          <button
            type="button"
            onClick={() => s.setActiveTab('retention-legal-hold')}
            className={`pb-3 px-4 flex items-center gap-2 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              s.activeTab === 'retention-legal-hold'
                ? 'text-slate-900 font-bold border-b-2 border-[#F47C20]'
                : 'border-b-2 border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[18px] ${
                s.activeLegalHoldProject
                  ? 'text-rose-600'
                  : s.activeTab === 'retention-legal-hold'
                  ? 'text-[#A94109]'
                  : 'text-slate-400'
              }`}
            >
              inventory_2
            </span>
            <span>Lưu trữ &amp; Phong tỏa pháp lý</span>
          </button>

          <button
            type="button"
            onClick={() => s.setActiveTab('defect-catalog')}
            className={`pb-3 px-4 flex items-center gap-2 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              s.activeTab === 'defect-catalog'
                ? 'text-slate-900 font-bold border-b-2 border-[#F47C20]'
                : 'border-b-2 border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[18px] ${
                s.activeTab === 'defect-catalog' ? 'text-[#A94109]' : 'text-slate-400'
              }`}
            >
              fact_check
            </span>
            <span>Danh mục khiếm khuyết TCVN</span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${
                s.activeTab === 'defect-catalog'
                  ? 'bg-amber-50 text-amber-900 border-amber-200 font-bold'
                  : 'bg-slate-100 text-slate-600 border-transparent'
              }`}
            >
              {isPM && s.activeTab === 'defect-catalog' && !s.defectCatalogLoading && !s.defectCatalogError ? `${s.defectCatalog.length} quy tắc` : '—'}
            </span>
          </button>
        </div>
      )}

      {/* 3. Nội dung trang */}
      <div className="w-full">
        {s.activeTab === 'retention-legal-hold' && s.isLoading && <p role="status" className="text-xs text-slate-600">Đang tải hồ sơ lưu trữ…</p>}
        {s.activeTab === 'retention-legal-hold' && s.readError && <p role="alert" className="text-xs text-rose-700">
          {s.readError} <button type="button" className="underline" onClick={() => void s.reloadData()}>Thử lại</button>
        </p>}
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
        createHold={s.createHold}
        onClose={() => s.setShowLegalHoldModal(false)}
        onConfirm={s.handleConfirmLegalHold}
      />
    </div>
  )
}

export default SystemControl
