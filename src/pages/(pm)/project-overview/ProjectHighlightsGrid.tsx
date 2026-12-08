import React from 'react'
import { ArrowRight } from 'lucide-react'
import { displayKm } from '../../../utils/projectDistanceDisplay'
import { hasWarrantyData } from '../../../utils/projectWarranty'
import { Icon } from '../../../components/ui/Icon'
import { HubProject } from '../projects/types'
import type { GeometrySubmission } from '../../../api/services/geometrySubmissionService'

interface ProjectHighlightsGridProps {
  project: HubProject
  basePath: string
  isSupervisor: boolean
  onNavigate: (path: string) => void
  submission?: GeometrySubmission | null
  mainlineLengthKm?: number
  branchesLengthKm?: number
  branchesCount?: number
}

function formatViDate(value?: string | null): string {
  if (!value) return 'Chưa cập nhật'
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : value
}

export const ProjectHighlightsGrid: React.FC<ProjectHighlightsGridProps> = ({
  project,
  basePath,
  isSupervisor,
  onNavigate,
  submission,
}) => {
  const warrantyReady = hasWarrantyData(project)
  const defectsReady = Number.isFinite(project.open_defects)
  const packagesReady = Number.isFinite(project.repair_packages)
  const dossierPath =
    `${basePath}/projects/${project.id}/alignment` +
    (submission?.status === 'CONFIRMED'
      ? `?${new URLSearchParams({
          draftId: submission.draftId,
          roadSectionId: submission.roadSectionId!,
          routeVersionId: submission.confirmedRouteVersionId!,
        })}`
      : '')

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-body">
      {/* Card 1: Thời hạn bảo hành */}
      <div className="relative rg-holo-card rounded-[20px] p-5 overflow-hidden flex flex-col justify-between gap-3 transition-shadow duration-150 hover:shadow-md">
        <div className="absolute top-0 left-0 right-0 h-[3px] bg-[var(--accent)]" />
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <span className="text-xs text-[var(--text-secondary)] font-semibold">
              Thời hạn bảo hành
            </span>
            <span className="text-2xl font-bold text-[var(--foreground)] tabular-nums mt-1">
              {warrantyReady
                ? `Còn ${project.days_remaining} ngày`
                : project.warranty_read_error
                  ? 'Không tải được'
                  : project.warranty_message || 'Chưa có dữ liệu'}
            </span>
          </div>
          <div className="w-9 h-9 rounded-[10px] bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-ink)] flex items-center justify-center shrink-0">
            <Icon name="calendar_month" size={18} />
          </div>
        </div>
        <div className="pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
          Hết hạn:{' '}
          <strong className="text-[var(--foreground)] font-semibold tabular-nums">
            {warrantyReady ? formatViDate(project.warranty_end_date) : 'Chưa cập nhật'}
          </strong>
        </div>
      </div>

      {/* Card 2: Khối lượng tuyến & Hồ sơ tim tuyến */}
      <div className="relative rg-holo-card rounded-[20px] p-5 overflow-hidden flex flex-col justify-between gap-3 transition-shadow duration-150 hover:shadow-md">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <span className="text-xs text-[var(--text-secondary)] font-semibold">
              Chiều dài tuyến
            </span>
            <div className="flex flex-wrap items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold text-[var(--foreground)] tabular-nums">
                {Number.isFinite(project.length_km)
                  ? displayKm(project.length_km!)
                  : project.geometry_read_error
                    ? 'Không tải được'
                    : 'Chưa có dữ liệu'}
              </span>
              <span className="text-[11px] font-semibold rg-badge-neutral px-2.5 py-0.5 rounded-full border">
                {project.kml_status || 'Chưa duyệt tim tuyến'}
              </span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-[10px] bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
            <Icon name="alt_route" size={18} />
          </div>
        </div>
        <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
          <span className="text-[var(--text-muted)]">Chi tiết lý trình &amp; phân đoạn</span>
          <button
            type="button"
            onClick={() => onNavigate(dossierPath)}
            className="inline-flex items-center gap-1 font-semibold text-[var(--accent-ink)] hover:underline cursor-pointer shrink-0"
          >
            <span>Xem hồ sơ tuyến</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Card 3: Khiếm khuyết & Gói sửa chữa */}
      <div className="relative rg-holo-card rounded-[20px] p-5 overflow-hidden flex flex-col justify-between gap-3 transition-shadow duration-150 hover:shadow-md">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <span className="text-xs text-[var(--text-secondary)] font-semibold">
              Khiếm khuyết đang mở
            </span>
            <div className="flex flex-wrap items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold text-[var(--foreground)] tabular-nums">
                {defectsReady ? `${project.open_defects} điểm` : 'Chưa có số liệu'}
              </span>
              {packagesReady && (
                <span className="text-[11px] font-semibold rg-badge-neutral px-2.5 py-0.5 rounded-full border">
                  {project.repair_packages} gói sửa chữa
                </span>
              )}
            </div>
          </div>
          <div className="w-9 h-9 rounded-[10px] bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
            <Icon name="check_circle" size={18} />
          </div>
        </div>
        <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
          <span className="text-[var(--text-muted)]">Theo dõi xử lý &amp; phê duyệt</span>
          <button
            type="button"
            onClick={() => onNavigate(`${basePath}/proposals`)}
            className="inline-flex items-center gap-1 font-semibold text-[var(--accent-ink)] hover:underline cursor-pointer shrink-0"
          >
            <span>{isSupervisor ? 'Thẩm duyệt gói' : 'Xem gói sửa chữa'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
