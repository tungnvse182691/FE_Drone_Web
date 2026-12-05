import { isSeverity, severityLabel } from '../../../utils/severity'
import React from 'react'
import { DefectRepairProfiles, useDefectRepairProfiles } from './DefectRepairProfiles'
import { RgCheckbox } from '../../../components/ui/FormControls'
import { Icon } from '../../../components/ui/Icon'
import type { UnassignedDefectItem } from './types'

export interface ProposalBOQCardProps {
  unassignedDefects: UnassignedDefectItem[]
  handleToggleDefect: (id: string) => void
  modalCalculations: { count: number; description: string }
  projectId?: string
}

const COMMON_SOLUTIONS = [
  'Cào bóc 5cm & thảm lại BTN C12.5 (TCVN 8819)',
  'Trám vá nhựa nguội khẩn cấp (TCVN 8819)',
  'Cắt rãnh & rót mastic chèn khe (AASHTO)',
  'Xử lý móng CPĐD + thảm 2 lớp (TCVN 8859)',
  'Bù vênh lu lèn thảm nhựa polime'
]

export const ProposalBOQCard: React.FC<ProposalBOQCardProps> = ({
  unassignedDefects,
  handleToggleDefect,
  modalCalculations,
  projectId,
}) => {
  const profileQuery = useDefectRepairProfiles(projectId)
  return (
    <div className="space-y-4">
      {/* Tiêu đề danh sách khiếm khuyết */}
      <div className="space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="font-bold text-[var(--text-secondary)] uppercase text-[11px] flex items-center gap-1.5">
            <span>Chọn khiếm khuyết</span>
          </span>
          <span className="text-[11px] text-[var(--accent-ink)] font-semibold">
            Đã chọn {modalCalculations.count} khiếm khuyết
          </span>
        </div>

      {/* Danh sách các khiếm khuyết */}
      {unassignedDefects.length === 0 ? (
        <div className="p-4 bg-[var(--surface-subtle)] border border-dashed border-[var(--border)] rounded-xl text-center text-[var(--text-muted)] text-xs">
          Chưa có khiếm khuyết đang mở trong danh mục dự án.
        </div>
      ) : (
          <div className="border border-[var(--border)] rounded-xl divide-y divide-[var(--border-subtle)] max-h-72 overflow-y-auto bg-[var(--surface-raised)] custom-scrollbar">
            {unassignedDefects.map((def) => {
              return (
                <div
                  key={def.id}
                  className={`p-3 transition-colors ${
                    def.selected ? 'bg-amber-500/10' : 'hover:bg-[var(--hover-bg)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div className="pt-0.5 shrink-0">
                        <RgCheckbox
                          aria-label={`Chọn khiếm khuyết ${def.title}`}
                          checked={def.selected}
                          onCheckedChange={() => handleToggleDefect(def.id)}
                        />
                      </div>
                      <div className="flex flex-col flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-[var(--foreground)] text-xs">{def.title}</span>
                          {Boolean(def.stationing) && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--text-secondary)] font-mono">
                              {def.stationing}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] mt-0.5 flex-wrap">
                          {Boolean(def.lane_detail) && (
                            <>
                              <span>{def.lane_detail}</span>
                              <span>•</span>
                            </>
                          )}
                          <span>Trạng thái: <strong className="text-[var(--foreground)]">{(def.status_label || def.status)?.toUpperCase() === 'OPEN' ? 'Đang mở' : def.status_label || def.status || 'Chưa xử lý'}</strong></span>
                          {projectId && <DefectRepairProfiles projectId={projectId} loading={profileQuery.isPending}
                            profiles={profileQuery.isSuccess ? profileQuery.data.get(def.id.toLowerCase()) || [] : undefined} />}
                        </div>
                      </div>
                    </div>
                    {((def.area_m2 > 0) || isSeverity(def.severity) || def.severity_label) && <span className="font-mono text-xs font-bold text-[var(--foreground)] shrink-0 bg-[var(--surface-muted)] px-2 py-0.5 rounded border border-[var(--border)]">
                      {def.area_m2 && def.area_m2 > 0
                        ? `${def.area_m2} m²${def.depth_cm && def.depth_cm > 0 ? ` (Sâu ${def.depth_cm}cm)` : ''}`
                        : (def.severity_label || (isSeverity(def.severity) ? `Mức độ ${severityLabel(def.severity)}` : ''))}
                    </span>}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

          </div>
  )
}

