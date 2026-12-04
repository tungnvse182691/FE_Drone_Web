import React from 'react'
import {
  Archive,
  ArrowRight,
  Clock,
  GitBranch,
  Lock,
  MapPin,
  PauseCircle,
} from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageHeader } from '../../../components/ui/PageHeader'
import { displayKm } from '../../../utils/projectDistanceDisplay'
import { HubProject } from '../projects/types'
import type { GeometrySubmission } from '../../../api/services/geometrySubmissionService'

interface ProjectOverviewHeaderProps {
  submission?: GeometrySubmission | null
  submissionLoading?: boolean
  submissionError?: string
  submissionReady?: boolean
  onRetrySubmission?: () => void
  project: HubProject
  basePath: string
  isSupervisor: boolean
  onNavigate: (path: string) => void
  onCloseProject?: () => void
  mainlineLengthKm?: number
  branchesLengthKm?: number
  branchesCount?: number
}

export const ProjectOverviewHeader: React.FC<ProjectOverviewHeaderProps> = ({
  submission,
  submissionLoading = false,
  submissionError = '',
  submissionReady = false,
  onRetrySubmission,
  project,
  basePath,
  isSupervisor,
  onNavigate,
  onCloseProject,
}) => {
  const hasPendingProposals = project.repair_packages > 0
  const submissionManaged =
    submissionReady || submissionLoading || !!submissionError || !!submission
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
    <div className="flex flex-col gap-4">
      <PageHeader
        breadcrumbs={[
          { label: 'Tổng quan', to: `${basePath}/dashboard` },
          { label: 'Dự án', to: `${basePath}/projects` },
          { label: project.code },
        ]}
        title={
          <span className="inline-flex flex-wrap items-center gap-2.5">
            <span>{project.name}</span>
            <span className="text-xs px-2.5 py-0.5 rounded-lg bg-[#f97316]/15 text-[#f97316] border border-[#f97316]/35 font-mono font-bold">
              {project.code}
            </span>
          </span>
        }
        subtitle={`${project.stationing_text} · ${
          project.region || project.location_detail || 'Chưa thiết lập địa bàn'
        }`}
        badge={
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
              project.status === 'CLOSED'
                ? 'bg-slate-500/15 text-[var(--rg-text-secondary)] border-slate-500/35'
                : project.status === 'RESTRICTED'
                ? 'bg-amber-500/15 text-amber-500 border-amber-500/35'
                : project.status === 'NEAR_EXPIRY'
                ? 'bg-rose-500/15 text-rose-500 border-rose-500/35'
                : project.status === 'PENDING_ALIGNMENT'
                ? 'bg-amber-500/15 text-amber-500 border-amber-500/35'
                : 'bg-emerald-500/15 text-emerald-500 border-emerald-500/35'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                project.status === 'CLOSED'
                  ? 'bg-slate-400'
                  : project.status === 'RESTRICTED'
                  ? 'bg-amber-400'
                  : project.status === 'NEAR_EXPIRY'
                  ? 'bg-rose-500 animate-ping'
                  : project.status === 'PENDING_ALIGNMENT'
                  ? 'bg-amber-400'
                  : 'bg-emerald-400'
              }`}
            />
            {project.status === 'RESTRICTED' ? 'Tạm dừng vận hành' : project.status_label}
          </span>
        }
        actions={
          isSupervisor && project.status !== 'CLOSED' && onCloseProject ? (
            <ArcButton variant="danger" size="sm" onClick={onCloseProject}>
              <Lock className="w-3.5 h-3.5" />
              <span>Đóng dự án</span>
            </ArcButton>
          ) : undefined
        }
        filters={
          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--rg-text-secondary)]">
            <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#f97316]">
              <GitBranch className="w-3.5 h-3.5" />
              {project.stationing_text}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#f97316]" />
              {project.region || project.location_detail || 'Chưa thiết lập địa bàn'}
            </span>
          </div>
        }
      />

      {/* Workflow Context Banner */}
      {project.status === 'CLOSED' ? (
        <div className="rg-holo-card p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] text-[var(--rg-text-secondary)] flex items-center justify-center shrink-0">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-[var(--rg-text)]">
                  Hồ sơ công trình đã đóng bảo hành · Chỉ đọc
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] uppercase">
                  LƯU TRỮ HỒ SƠ
                </span>
              </div>
              <p className="text-xs text-[var(--rg-text-secondary)] mt-0.5">
                Đóng bởi <strong>{project.closed_by || 'Giám sát'}</strong> ngày{' '}
                {project.closed_at ? new Date(project.closed_at).toLocaleDateString('vi-VN') : '15/01/2026'}.
                {project.closed_reason && ` Kết luận: "${project.closed_reason}"`}
              </p>
            </div>
          </div>
          <div className="text-xs text-[var(--rg-text-secondary)] font-mono shrink-0 bg-[var(--rg-surface-subtle)] px-3 py-1.5 rounded-xl border border-[var(--rg-border)]">
            Hạn lưu trữ:{' '}
            <strong className="text-[var(--rg-text)]">
              {project.retention_until || 'Tối thiểu 5 năm'}
            </strong>
          </div>
        </div>
      ) : project.status === 'RESTRICTED' ? (
        <div className="rg-holo-card border-amber-500/40 p-4 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-500 flex items-center justify-center shrink-0">
            <PauseCircle className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-[var(--rg-text)]">
                Dự án đang tạm dừng vận hành
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/35">
                TẠM NGƯNG
              </span>
            </div>
            <p className="text-xs text-[var(--rg-text-secondary)] mt-0.5">
              Các hoạt động tạo yêu cầu bay Drone và lập đợt sửa chữa tạm thời bị hạn chế theo quyết định điều hành.
            </p>
          </div>
        </div>
      ) : hasPendingProposals ? (
        <div className="rg-holo-card p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-500 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-[var(--rg-text)]">
                  Đang chờ Giám sát duyệt: {project.repair_packages} đề xuất phương án sửa chữa
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-500 border border-rose-500/35">
                  SLA CẢNH BÁO
                </span>
              </div>
              <p className="text-xs text-[var(--rg-text-muted)] mt-0.5">
                Trách nhiệm hiện tại: <strong>Giám sát trưởng</strong>.
              </p>
            </div>
          </div>

          <ArcButton variant="primary" size="sm" onClick={() => onNavigate(`${basePath}/proposals`)}>
            <span>{isSupervisor ? 'Thẩm duyệt phương án' : 'Xem các đề xuất'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </ArcButton>
        </div>
      ) : !submissionManaged && project.length_km === 0 ? (
        <div className="rg-holo-card border-amber-500/35 p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-500 flex items-center justify-center shrink-0">
              <GitBranch className="w-5 h-5" />
            </div>
            <div>
              <span className="text-sm font-bold text-[var(--rg-text)]">
                Bước tiếp theo: Thiết lập tim tuyến &amp; bề rộng mặt đường
              </span>
              <p className="text-xs text-[var(--rg-text-secondary)] mt-0.5">
                Kỹ sư PM <strong>{project.pm_name}</strong> cần nhập chuỗi tọa độ tim tuyến WGS84 để kích hoạt không gian trắc địa.
              </p>
            </div>
          </div>

          {!isSupervisor ? (
            <ArcButton
              variant="primary"
              size="sm"
              onClick={() => onNavigate(`${basePath}/projects/${project.id}/alignment`)}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>Thiết lập tim tuyến</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </ArcButton>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-500 border border-amber-500/35 text-xs font-semibold shrink-0">
              <Clock className="w-3.5 h-3.5" />
              Chờ PM nạp tim tuyến
            </span>
          )}
        </div>
      ) : !submissionManaged &&
        (project.kml_status === 'Chờ duyệt tim tuyến' || project.status === 'PENDING_ALIGNMENT') ? (
        <div className="rg-holo-card p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#f97316]/15 border border-[#f97316]/35 text-[#f97316] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-[var(--rg-text)]">
                  Hồ sơ tim tuyến &amp; phân đoạn lý trình đang chờ thẩm duyệt
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#f97316]/15 text-[#f97316] border border-[#f97316]/35">
                  CHỜ DUYỆT
                </span>
              </div>
              <p className="text-xs text-[var(--rg-text-secondary)] mt-0.5">
                PM <strong>{project.pm_name}</strong> đã nạp tim tuyến (Tổng L ={' '}
                {displayKm(project.length_km!)}) và trình duyệt sang Giám sát.
              </p>
            </div>
          </div>

          <ArcButton
            variant="primary"
            size="sm"
            onClick={() => onNavigate(`${basePath}/projects/${project.id}/alignment`)}
          >
            <span>{isSupervisor ? 'Thẩm duyệt tim tuyến' : 'Xem chi tiết tim tuyến'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </ArcButton>
        </div>
      ) : null}

      {submissionManaged && (
        <div className="rg-holo-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--rg-text-secondary)]">
          <p role="status">
            {submissionLoading
              ? 'Đang đọc hồ sơ tuyến từ máy chủ…'
              : submissionError ||
                (submission?.status === 'CONFIRMED'
                  ? 'Hình học đã xác nhận; phân đoạn do PM quản lý và công bố.'
                  : submission?.status === 'REJECTED'
                  ? `Đã từ chối — lượt ${submission.currentReview?.number}: ${submission.currentReview?.rejectionReason}`
                  : submission?.status === 'SUBMITTED'
                  ? 'Đã trình — chờ Giám sát xác nhận hình học.'
                  : project.server_facts?.routes.length
                  ? 'Chưa có hồ sơ trình; tim tuyến hiện hành vẫn được đọc từ server.'
                  : 'Chưa có hồ sơ trình')}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {submissionError && (
              <ArcButton type="button" variant="secondary" size="sm" onClick={onRetrySubmission}>
                Thử lại hồ sơ tuyến
              </ArcButton>
            )}
            {submission && !submissionLoading && !submissionError && (
              <ArcButton type="button" variant="primary" size="sm" onClick={() => onNavigate(dossierPath)}>
                Xem hồ sơ tuyến
              </ArcButton>
            )}
            {!submission && submissionReady && !isSupervisor && (
              <ArcButton
                type="button"
                variant="primary"
                size="sm"
                onClick={() => onNavigate(`${basePath}/projects/${project.id}/alignment`)}
              >
                Thiết lập tim tuyến
              </ArcButton>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
