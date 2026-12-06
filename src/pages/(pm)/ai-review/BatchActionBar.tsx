import React from 'react'
import { Building2, CheckSquare, Link2 } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { FloatingButtonGroup } from '@/components/arc/floating-button-group/floating-button-group'
import { TriageCase } from './types'

export interface BatchActionBarProps {
  selectedReportIds: string[]
  cases: TriageCase[]
  isSupervisor?: boolean
  onOpenLinkReportsModal: () => void
  onOpenTriageProject: (c: TriageCase, e?: React.MouseEvent) => void
  onClearSelectedReports: () => void
}

export const BatchActionBar: React.FC<BatchActionBarProps> = ({
  selectedReportIds,
  cases,
  isSupervisor = false,
  onOpenLinkReportsModal,
  onOpenTriageProject,
  onClearSelectedReports,
}) => {
  if (selectedReportIds.length === 0) return null

  return (
    <div className="rg-holo-card border-[#f97316]/60 bg-[#f97316]/12 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-xs font-bold text-[var(--rg-text)]">
        <CheckSquare className="w-4 h-4 text-[#f97316]" />
        <span>Đã chọn {selectedReportIds.length} hồ sơ</span>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <FloatingButtonGroup
          label="Thao tác hàng loạt hồ sơ"
          size="sm"
          variant="muted"
          items={[
            ...(!isSupervisor
              ? [
                  {
                    id: 'link',
                    label: 'Liên kết báo trùng',
                    icon: <Link2 />,
                    onSelect: onOpenLinkReportsModal,
                  },
                ]
              : []),
            ...(isSupervisor
              ? [
                  {
                    id: 'triage',
                    label: 'Điều phối vào dự án',
                    icon: <Building2 />,
                    onSelect: () => {
                      const first = cases.find((c) => selectedReportIds.includes(c.id))
                      if (first) onOpenTriageProject(first)
                    },
                  },
                ]
              : []),
          ]}
        />
        <ArcButton type="button" variant="ghost" size="sm" onClick={onClearSelectedReports}>
          Bỏ chọn
        </ArcButton>
      </div>
    </div>
  )
}
