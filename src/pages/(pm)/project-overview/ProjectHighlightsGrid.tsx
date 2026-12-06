import { displayKm } from '../../../utils/projectDistanceDisplay'
import { hasWarrantyData } from '../../../utils/projectWarranty'
import React from 'react'
import { Icon } from '../../../components/ui/Icon'
import { HubProject } from '../projects/types'

interface ProjectHighlightsGridProps {
  project: HubProject
  mainlineLengthKm?: number
  branchesLengthKm?: number
  branchesCount?: number
}

export const ProjectHighlightsGrid: React.FC<ProjectHighlightsGridProps> = ({
  project,
  mainlineLengthKm,
  branchesLengthKm,
  branchesCount
}) => {
  const warrantyReady = hasWarrantyData(project)
  const defectsReady = Number.isFinite(project.open_defects)
  const packagesReady = Number.isFinite(project.repair_packages)
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 font-body">
      {/* Card 1: Thời hạn bảo hành (Primary Solar Orange Accent) */}
      <div className="relative rg-holo-card rounded-[20px] p-5 overflow-hidden flex flex-col justify-between gap-4 transition-shadow duration-150 hover:shadow-md">
        <div className="absolute top-0 left-0 right-0 h-[3px] bg-[var(--accent)]" />
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2 h-2 rounded-full bg-[var(--accent)] ring-4 ring-[var(--accent-subtle)] shrink-0" />
              <span className="text-xs text-[var(--text-secondary)] font-bold uppercase tracking-wider">
                Thời hạn bảo hành công trình
              </span>
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold text-[var(--foreground)] font-mono">
                {warrantyReady ? `Còn ${project.days_remaining} ngày` : project.warranty_read_error ? 'Không tải được bảo hành' : project.warranty_message || 'Chưa có dữ liệu'}
              </span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-[10px] bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-ink)] flex items-center justify-center shrink-0">
            <Icon name="calendar_month" size={20} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex justify-between items-center text-xs text-[var(--text-muted)] font-medium">
            <span>Hết hạn: <strong className="text-[var(--foreground)] font-mono">{warrantyReady ? project.warranty_end_date : 'Chưa cập nhật'}</strong></span>
            <span className="font-mono font-bold text-[var(--accent-ink)]">{warrantyReady ? `${project.warranty_passed_percent}% đã qua` : 'Chưa cập nhật'}</span>
          </div>
          {warrantyReady && (
            <div className="w-full bg-[var(--surface-muted)] h-2 rounded-full overflow-hidden">
              <div
                className="bg-[var(--accent)] h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.max(0, Math.min(100, project.warranty_passed_percent))}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Card 2: Tuyến Chính & Tuyến Phụ */}
      <div className="relative rg-holo-card rounded-[20px] p-5 overflow-hidden flex flex-col justify-between gap-3 transition-shadow duration-150 hover:shadow-md">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2 h-2 rounded-full bg-[var(--text-muted)] shrink-0" />
              <span className="text-xs text-[var(--text-secondary)] font-bold uppercase tracking-wider">
                Khối lượng tuyến &amp; Phân đoạn
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold text-[var(--foreground)] font-mono">
                {Number.isFinite(project.length_km) ? displayKm(project.length_km!) : project.geometry_read_error ? 'Không tải được tim tuyến' : 'Chưa có dữ liệu'}
              </span>
              <span className="text-[11px] font-bold rg-badge-neutral px-2.5 py-0.5 rounded-full border">
                {project.kml_status || 'Chưa duyệt tim'}
              </span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-[10px] bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
            <Icon name="alt_route" size={20} />
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] font-medium pt-2 border-t border-[var(--border-subtle)]">
          <span>Dải lý trình trục chính:</span>
          <span className="font-mono font-semibold text-[var(--text-secondary)] truncate max-w-[180px]">
            {project.stationing_text}
          </span>
        </div>
      </div>

      {/* Card 3: Thống kê khiếm khuyết */}
      <div className="relative rg-holo-card rounded-[20px] p-5 overflow-hidden flex flex-col justify-between gap-4 transition-shadow duration-150 hover:shadow-md">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2 h-2 rounded-full bg-[var(--text-muted)] shrink-0" />
              <span className="text-xs text-[var(--text-secondary)] font-bold uppercase tracking-wider">
                Khiếm khuyết mặt đường
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold text-[var(--foreground)] font-mono">
                {defectsReady ? `${project.open_defects} điểm` : 'Chưa có số liệu'}
              </span>
              <span className="text-[11px] font-bold rg-badge-neutral px-2.5 py-0.5 rounded-full border">
                {packagesReady ? `${project.repair_packages} gói sửa chữa` : 'Chưa tải được'}
              </span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-[10px] bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
            <Icon name="check_circle" size={20} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex justify-between items-center text-xs font-medium">
            <span className="text-[var(--text-muted)]">
              {defectsReady ? (
                <>Số liệu theo phạm vi dự án</>
              ) : 'Chưa tải được thống kê khiếm khuyết'}
            </span>
            {!defectsReady && (
              <span className="font-mono font-bold text-[var(--text-secondary)]">
                Chưa tải được
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

