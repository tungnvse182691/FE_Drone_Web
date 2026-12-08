import { drawerName, drawerStatus } from './drawerPresentation'
import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Icon } from '../../../components/ui/Icon'
import { DrawerReportDetails } from './DrawerReportDetails'
import type { TriageCase } from './types'

export interface DrawerReporterInfoProps {
  sourceLabel?: string
  selectedCase: TriageCase
  onOpenTriageProject: (c: TriageCase) => void
  onSplitReport?: (reportId: string) => Promise<void>
  isSupervisor?: boolean
}

export const DrawerReporterInfo: React.FC<DrawerReporterInfoProps> = ({
  selectedCase,
  sourceLabel = selectedCase.source_label,
  onOpenTriageProject,
  onSplitReport,
  isSupervisor = false,
}) => {
  const verificationMethod = selectedCase.verification_method ? drawerStatus(selectedCase.verification_method) : 'Chưa chọn phương thức xác minh'

  return (
    <div
      data-testid="case-info-unified"
      className="bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)] p-3.5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[var(--foreground)] flex items-center gap-1.5">
          <Icon name="description" size={16} className="text-[var(--accent-ink)]" />
          <span>Thông tin hồ sơ</span>
        </span>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-500/12 text-blue-600 dark:text-blue-300 border border-blue-500/25">
          {sourceLabel}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
        <div className="min-w-0">
          <span className="text-[10px] text-[var(--text-muted)] block">Trạng thái</span>
          <span className="font-semibold text-[var(--foreground)]">{drawerStatus(selectedCase.case_status)}</span>
        </div>
        <div className="min-w-0">
          <span className="text-[10px] text-[var(--text-muted)] block">Phương thức xác minh</span>
          <p className="text-[var(--foreground)] leading-relaxed">{verificationMethod}</p>
        </div>

        {/* Triage Project Assignment Status (PA03) */}
        <div className="min-w-0 flex flex-[1_0_100%] flex-col break-words sm:flex-[1_1_12rem]">
          <span className="text-[10px] text-[var(--text-muted)]">Dự án phụ trách</span>
          <span className="font-semibold text-xs text-[var(--foreground)]">
            {selectedCase.project_id
              ? drawerName(selectedCase.project_name === 'Đã phân công — chưa có tên dự án' ? undefined : selectedCase.project_name)
              : isSupervisor
              ? 'Chưa phân loại dự án (Cần điều phối)'
              : 'Chờ Giám sát điều phối gán vào dự án'}
          </span>
        </div>
        {(isSupervisor && selectedCase.case_status === 'UNASSIGNED' && !selectedCase.project_id || !isSupervisor && !!selectedCase.project_id && ['OPEN','AWAITING_EVIDENCE'].includes(selectedCase.case_status || '')) && (
          <ArcButton
            type="button"
            variant="primary"
            size="sm"
            data-testid="case-triage-cta-btn"
            onClick={() => onOpenTriageProject(selectedCase)}
            className="gap-1.5 shrink-0 font-bold"
            title={isSupervisor ? 'Điều phối gán phản ánh vào dự án' : 'Cập nhật phương thức và phạm vi hồ sơ'}
          >
            <Icon name="arrow_forward" size={14} />
            <span>{isSupervisor ? 'Điều phối' : 'Cập nhật phạm vi'}</span>
          </ArcButton>
        )}
      </div>

      <DrawerReportDetails
        embedded
        caseId={selectedCase.id}
        caseStatus={selectedCase.case_status}
        onSplit={onSplitReport}
      />
    </div>
  )
}
