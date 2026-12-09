import { isSeverity, severityLabel } from '../../../utils/severity'
import React from 'react'
import { DefectRepairProfiles, useDefectRepairProfiles } from './DefectRepairProfiles'
import { evaluateDefectForNewPackage } from '../../../api/services/defectProposalEligibility'
import { formatDefectTypeLabel } from '../../../api/services/surveyService'
import type { UnassignedDefectItem } from './types'

export interface ProposalBOQCardProps {
  unassignedDefects: UnassignedDefectItem[]
  handleToggleDefect: (id: string) => void
  modalCalculations: { count: number; description: string }
  projectId?: string
  readStatus?: 'loading' | 'ready' | 'error'
  onRetry?: () => void
}

export const ProposalBOQCard: React.FC<ProposalBOQCardProps> = ({
  unassignedDefects,
  handleToggleDefect,
  modalCalculations,
  projectId,
  readStatus,
  onRetry,
}) => {
  const profileQuery = useDefectRepairProfiles(projectId || undefined)
  const profilesStatus: 'loading' | 'ready' | 'error' = !projectId
    ? 'ready'
    : profileQuery.isPending
      ? 'loading'
      : profileQuery.isError
        ? 'error'
        : 'ready'

  const eligibleDefects: UnassignedDefectItem[] = []
  const existingRepairDefects: Array<{
    defect: UnassignedDefectItem
    profiles: ReturnType<NonNullable<typeof profileQuery.data>['get']>
  }> = []

  if (profilesStatus === 'ready') {
    for (const def of unassignedDefects) {
      const profiles = projectId ? (profileQuery.data?.get(def.id.toLowerCase()) ?? []) : []
      const verdict = evaluateDefectForNewPackage(def.status || 'OPEN', profiles, 'ready')
      if (verdict.eligible) {
        eligibleDefects.push(def)
      } else if (verdict.reason === 'ACTIVE_OR_CONFIRMED_REPAIR') {
        existingRepairDefects.push({ defect: def, profiles: verdict.blockingProfiles })
      }
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="font-bold text-[var(--text-secondary)] uppercase text-[11px] flex items-center gap-1.5">
            <span>Chọn khiếm khuyết lập gói mới</span>
          </span>
          {modalCalculations.count > 0 && (
            <span className="text-[11px] text-[var(--accent-ink)] font-semibold">
              Đã chọn {modalCalculations.count}
            </span>
          )}
        </div>

        {readStatus === 'loading' || (projectId && profilesStatus === 'loading') ? (
          <p role="status" className="text-xs text-[var(--text-muted)]">
            Đang tải danh sách khiếm khuyết và kiểm tra hồ sơ sửa chữa hiện có…
          </p>
        ) : readStatus === 'error' ? (
          <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
            Không thể tải danh sách khiếm khuyết.{' '}
            <button type="button" className="underline cursor-pointer" onClick={onRetry}>Thử lại</button>
          </p>
        ) : profilesStatus === 'error' ? (
          <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
            Không thể kiểm tra hồ sơ sửa chữa hiện có nên tạm khóa chọn để tránh lập trùng gói.{' '}
            <button type="button" className="underline cursor-pointer" onClick={() => void profileQuery.refetch()}>Thử lại</button>
          </p>
        ) : eligibleDefects.length === 0 ? (
          <div className="p-4 bg-[var(--surface-subtle)] border border-dashed border-[var(--border)] rounded-xl text-center text-[var(--text-muted)] text-xs">
            {projectId
              ? existingRepairDefects.length > 0
                ? 'Tất cả khiếm khuyết đang mở của dự án đã có hồ sơ sửa chữa hiện hành.'
                : 'Chưa có khiếm khuyết đang mở nào đủ điều kiện lập gói mới trong dự án.'
              : 'Chọn dự án để xem khiếm khuyết.'}
          </div>
        ) : (
          <div
            role="radiogroup"
            aria-label="Chọn một khiếm khuyết lập gói sửa chữa"
            data-testid="eligible-defects-list"
            className="border border-[var(--border)] rounded-xl divide-y divide-[var(--border-subtle)] max-h-72 overflow-y-auto bg-[var(--surface-raised)] custom-scrollbar"
          >
            {eligibleDefects.map((def) => {
              const displayName = formatDefectTypeLabel(def.defect_type_code || def.title)
              return (
                <label
                  key={def.id}
                  className={`block p-3 transition-colors cursor-pointer ${
                    def.selected ? 'bg-amber-500/10' : 'hover:bg-[var(--hover-bg)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <input
                        type="radio"
                        name="proposal-defect-choice"
                        aria-label={`Chọn khiếm khuyết ${displayName} (${def.code})`}
                        checked={def.selected}
                        onChange={() => handleToggleDefect(def.id)}
                        className="mt-0.5 h-4 w-4 accent-[#f97316] shrink-0 cursor-pointer"
                      />
                      <div className="flex flex-col flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-[var(--foreground)] text-xs">{displayName}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--text-secondary)] font-mono">
                            {def.code}
                          </span>
                          {Boolean(def.stationing) && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--text-secondary)] font-mono">
                              {def.stationing}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] mt-0.5 flex-wrap">
                          <span>
                            Trạng thái:{' '}
                            <strong className="text-[var(--foreground)]">
                              {(def.status_label || def.status)?.toUpperCase() === 'OPEN'
                                ? 'Đang mở'
                                : def.status_label || def.status || 'Chưa xử lý'}
                            </strong>
                          </span>
                          <span>•</span>
                          <span>Chưa có gói sửa chữa</span>
                        </div>
                      </div>
                    </div>
                    {((def.area_m2 > 0) || isSeverity(def.severity) || def.severity_label) && (
                      <span className="font-mono text-xs font-bold text-[var(--foreground)] shrink-0 bg-[var(--surface-muted)] px-2 py-0.5 rounded border border-[var(--border)]">
                        {def.area_m2 && def.area_m2 > 0
                          ? `${def.area_m2} m²${def.depth_cm && def.depth_cm > 0 ? ` (Sâu ${def.depth_cm}cm)` : ''}`
                          : (def.severity_label || (isSeverity(def.severity) ? `Mức độ ${severityLabel(def.severity)}` : ''))}
                      </span>
                    )}
                  </div>
                </label>
              )
            })}
          </div>
        )}
      </div>

      {projectId && existingRepairDefects.length > 0 && (
        <div className="space-y-2" data-testid="existing-repair-defects-list">
          <p className="font-bold text-[var(--text-secondary)] uppercase text-[11px]">
            Khiếm khuyết đã có hồ sơ sửa chữa ({existingRepairDefects.length}) — tiếp tục xử lý tại hồ sơ hiện hành
          </p>
          <div className="border border-[var(--border)] rounded-xl divide-y divide-[var(--border-subtle)] max-h-56 overflow-y-auto bg-[var(--surface-subtle)]">
            {existingRepairDefects.map(({ defect, profiles }) => {
              const displayName = formatDefectTypeLabel(defect.defect_type_code || defect.title)
              return (
                <div key={defect.id} className="p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[var(--foreground)]">{displayName}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--text-secondary)] font-mono">
                        {defect.code}
                      </span>
                    </div>
                    {isSeverity(defect.severity) && (
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        Mức độ {severityLabel(defect.severity)}
                      </span>
                    )}
                  </div>
                  <DefectRepairProfiles projectId={projectId} profiles={profiles ?? []} />
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
