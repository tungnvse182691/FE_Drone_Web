import React from 'react'
import { Icon } from '../../../components/ui/Icon'
import { Pill } from '../../../components/ui/PanelKit'
import { HubProject } from '../projects/types'
import { hasWarrantyData } from '../../../utils/projectWarranty'
import { projectClosureLabel } from '../projects/projectClosureQuery'

interface ProjectTimelineStepperProps {
  geometryStatus?: 'SUBMITTED' | 'REJECTED' | 'CONFIRMED' | null
  project: HubProject
  basePath: string
  isSupervisor?: boolean
  onNavigate: (path: string) => void
}

function formatViDate(value?: string | null): string {
  if (!value) return 'Chưa cập nhật'
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : value
}

/**
 * Hiển thị trạng thái thực tế của hồ sơ dự án từ dữ liệu Backend (bàn giao, hình học tim tuyến, vận hành/bảo hành, đóng vận hành).
 * Không tự suy diễn mô hình giai đoạn hay điều kiện đóng ngoài contract Backend.
 */
export const ProjectTimelineStepper: React.FC<ProjectTimelineStepperProps> = ({
  geometryStatus,
  project,
  basePath,
  isSupervisor = false,
  onNavigate,
}) => {
  const warrantyReady = hasWarrantyData(project)
  const isAlignmentDone =
    geometryStatus === 'CONFIRMED' ||
    (geometryStatus === undefined && project.server_facts?.geometryState === 'CONFIRMED')
  const isClosed = project.status === 'CLOSED' || project.operationalClosure === 'CONFIRMED'
  const isSuspended = project.status === 'RESTRICTED'
  const closureLabel = projectClosureLabel(project.operationalClosure)

  const geometryBadge = isAlignmentDone
    ? { tone: 'ok' as const, text: 'Đã xác nhận hình học' }
    : geometryStatus === 'SUBMITTED'
      ? { tone: 'warn' as const, text: 'Chờ Giám sát xác nhận' }
      : geometryStatus === 'REJECTED'
        ? { tone: 'bad' as const, text: 'Bị từ chối · Cần chỉnh sửa' }
        : { tone: 'neutral' as const, text: 'Chưa nộp hồ sơ tim tuyến' }

  const operationBadge = isClosed
    ? { tone: 'neutral' as const, text: 'Đã đóng vận hành' }
    : isSuspended
      ? { tone: 'warn' as const, text: 'Tạm dừng vận hành' }
      : { tone: 'ok' as const, text: project.status_label || 'Đang hoạt động' }

  return (
    <div className="relative rg-holo-card rounded-[20px] p-5 overflow-hidden flex flex-col gap-4 font-body">
      <div className="absolute top-0 left-0 right-0 h-[3px] bg-[var(--accent)] opacity-85" />

      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)] ring-4 ring-[var(--accent-subtle)] shrink-0" />
          <h2 className="text-base font-bold text-[var(--foreground)] font-headline">
            Trạng thái hồ sơ dự án
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={operationBadge.tone}>{operationBadge.text}</Pill>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* 1. Bàn giao & Khởi tạo */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--foreground)]">Bàn giao &amp; Khởi tạo</span>
            <Pill tone="ok">Đã khởi tạo</Pill>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Ngày bàn giao: <strong className="font-mono text-[var(--foreground)]">{formatViDate(project.handover_date)}</strong>
          </p>
        </div>

        {/* 2. Hồ sơ tim tuyến (GIS) */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--foreground)]">Hồ sơ tim tuyến (GIS)</span>
            <Pill tone={geometryBadge.tone}>{geometryBadge.text}</Pill>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {isAlignmentDone
              ? 'Hình học tuyến đã được Giám sát xác nhận trên máy chủ. Phân đoạn do PM quản lý và công bố.'
              : geometryStatus === 'SUBMITTED'
                ? 'PM đã trình hồ sơ tim tuyến, đang chờ Giám sát xác nhận.'
                : geometryStatus === 'REJECTED'
                  ? 'Hồ sơ tim tuyến đã bị từ chối — PM chỉnh sửa bản nháp và trình lại.'
                  : 'Chưa có hồ sơ hình học được xác nhận trên máy chủ.'}
          </p>
          {!isAlignmentDone && !isClosed && geometryStatus !== 'SUBMITTED' && !isSupervisor && (
            <button
              type="button"
              onClick={() => onNavigate(`${basePath}/projects/${project.id}/alignment`)}
              className="px-3 py-1.5 rounded-lg [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
            >
              <Icon name="alt_route" size={14} />
              <span>Thiết lập tim tuyến</span>
            </button>
          )}
        </div>

        {/* 3. Thời hạn bảo hành */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--foreground)]">Thời hạn bảo hành</span>
            <Pill tone={warrantyReady ? 'info' : 'neutral'}>
              {warrantyReady ? `Còn ${project.days_remaining} ngày` : 'Chưa có dữ liệu'}
            </Pill>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            {warrantyReady
              ? `Hết hạn ngày ${formatViDate(project.warranty_end_date)} (${project.warranty_passed_percent}% thời hạn đã qua).`
              : project.warranty_message || 'Chưa có thông tin thời hạn bảo hành từ máy chủ.'}
          </p>
        </div>

        {/* 4. Đóng vận hành */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--foreground)]">Đóng vận hành</span>
            <Pill tone={project.operationalClosure === 'CONFIRMED' ? 'ok' : project.operationalClosure === 'BASIS_INVALIDATED' ? 'warn' : 'neutral'}>
              {closureLabel || 'Chưa xác nhận'}
            </Pill>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {isClosed
              ? `Hồ sơ đã xác nhận đóng vận hành${project.closed_at ? ` vào ngày ${new Date(project.closed_at).toLocaleDateString('vi-VN')}` : ''}${project.closed_by ? ` bởi ${project.closed_by}` : ''}.`
              : 'Chỉ đóng vận hành khi các nghĩa vụ bắt buộc đã được hoàn thành hoặc chuyển giao hợp lệ theo kiểm tra của máy chủ.'}
          </p>
        </div>
      </div>
    </div>
  )
}
