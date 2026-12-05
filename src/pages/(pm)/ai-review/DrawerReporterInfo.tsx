import { drawerName, drawerStatus } from './drawerPresentation'
import React from 'react'
import { Icon } from '../../../components/ui/Icon'
import type { TriageCase } from './types'

export interface DrawerReporterInfoProps {
  sourceLabel?: string
  selectedCase: TriageCase
  onOpenTriageProject: (c: TriageCase) => void
  isSupervisor?: boolean
}

export const DrawerReporterInfo: React.FC<DrawerReporterInfoProps> = ({
  selectedCase,
  sourceLabel = selectedCase.source_label,
  onOpenTriageProject,
  isSupervisor = false,
}) => {
  const verificationMethod = selectedCase.verification_method ? drawerStatus(selectedCase.verification_method) : 'Chưa chọn phương thức xác minh'

  return (
    <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-brand-dark flex items-center gap-1.5">
          <Icon name="description" size={16} className="text-brand-gold" />
          <span>Thông Tin Hồ Sơ</span>
        </span>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
          {sourceLabel}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
        <div className="min-w-0">
          <span className="text-[10px] text-slate-400 block">Trạng thái hồ sơ:</span>
          <span className="font-semibold text-slate-800">{drawerStatus(selectedCase.case_status)}</span>
        </div>
        <div className="min-w-0">
          <span className="text-[10px] text-slate-400 block">Phương thức xác minh của hồ sơ:</span>
          <p className="text-slate-800 leading-relaxed">{verificationMethod}</p>
        </div>

        {/* Triage Project Assignment Status (PA03) */}
        <div className="min-w-0 flex flex-1 flex-col break-words">
          <span className="text-[10px] text-slate-400">Dự án bảo hành phụ trách:</span>
          <span className="font-semibold text-xs text-brand-dark">
            {selectedCase.project_id
              ? drawerName(selectedCase.project_name === 'Đã phân công — chưa có tên dự án' ? undefined : selectedCase.project_name)
              : isSupervisor
              ? 'Chưa phân loại dự án (Cần điều phối)'
              : 'Chờ Giám sát điều phối gán vào dự án'}
          </span>
        </div>
        {(isSupervisor && selectedCase.case_status === 'UNASSIGNED' && !selectedCase.project_id || !isSupervisor && !!selectedCase.project_id && ['OPEN','AWAITING_EVIDENCE'].includes(selectedCase.case_status || '')) && (
          <button
            type="button"
            onClick={() => onOpenTriageProject(selectedCase)}
            className="rg-btn bg-[var(--cta-bg)] hover:bg-[var(--cta-hover-bg)] text-[var(--cta-fg)] text-xs font-bold"
            title={isSupervisor ? 'Điều phối gán phản ánh vào dự án' : 'Cập nhật phương thức và phạm vi hồ sơ'}
          >
            <Icon name="arrow_forward" size={13} />
            <span>{isSupervisor ? 'Điều phối' : 'Cập nhật phạm vi'}</span>
          </button>
        )}
      </div>
    </div>
  )
}
