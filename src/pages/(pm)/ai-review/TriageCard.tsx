import { useReportLinkProgress } from './useCaseReportMedia'
import React from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Icon } from '../../../components/ui/Icon'
import { RgCheckbox } from '../../../components/ui/FormControls'
import { severityLabel } from '../../../utils/severity'
import { drawerStatus } from './drawerPresentation'
import { TriageCase } from './types'

export interface TriageCardProps {
  item: TriageCase
  selectedCaseId: string
  isChecked: boolean
  isMaster: boolean
  isExpanded: boolean
  isSupervisor?: boolean
  childReports: TriageCase[]
  onSelectCase: (c: TriageCase) => void
  onToggleSelectReport: (id: string, e?: React.MouseEvent) => void
  onToggleExpandMaster: (id: string, e: React.MouseEvent) => void
  onOpenTriageProject: (c: TriageCase, e?: React.MouseEvent) => void
  onOpenMergeModal: (c: TriageCase) => void
  onUnlinkReport: (childId: string, e: React.MouseEvent) => void
}

export const TriageCard: React.FC<TriageCardProps> = ({
  item,
  selectedCaseId,
  isChecked,
  isMaster,
  isExpanded,
  isSupervisor = false,
  childReports,
  onSelectCase,
  onToggleSelectReport,
  onToggleExpandMaster,
  onOpenTriageProject,
  onOpenMergeModal,
  onUnlinkReport
}) => {
  const reportProgress = useReportLinkProgress(item.id, item.report_ids, item.version)
  const linkedReport = reportProgress?.target
  const navigate = useNavigate()
  const location = useLocation()
  const basePath = isSupervisor ? '/sup' : '/pm'

  const handleOpenDetail = () => {
    if (!isSupervisor && item.source === 'DRONE_AI') {
      navigate(`${basePath}/defects/${item.id}/verify-a`, {
        state: { from: location.pathname }
      })
    } else {
      onSelectCase(item)
    }
  }

  const isSelected = item.id === selectedCaseId
  const isUnassigned = !item.project_id || item.project_id === ''
  const isLinkedCase = item.case_status === 'LINKED'

  const isCritical = item.severity === 'CRITICAL' || item.urgency === 'EMERGENCY'
  const isMerged = item.status === 'MERGED'
  const isVerified = item.status === 'VERIFIED'
  const isNeedSurvey = item.status === 'NEED_SURVEY'
  const isPending = item.status === 'PENDING' || item.severity === 'HIGH'

  // Semantic top bar + dot tokens (Light + Dark safe, zero hardcoded white tints)
  const styleConfig = (() => {
    if (isMerged) {
      return {
        accentBar: 'bg-sky-600',
        dot: 'bg-sky-600 ring-4 ring-sky-500/20',
      }
    }
    if (isCritical) {
      return {
        accentBar: 'bg-rose-600',
        dot: 'bg-rose-600 ring-4 ring-rose-500/20',
      }
    }
    if (isVerified) {
      return {
        accentBar: 'bg-emerald-600',
        dot: 'bg-emerald-600 ring-4 ring-emerald-500/20',
      }
    }
    if (isNeedSurvey) {
      return {
        accentBar: 'bg-blue-600',
        dot: 'bg-blue-600 ring-4 ring-blue-500/20',
      }
    }
    if (isPending) {
      return {
        accentBar: 'bg-[var(--accent)]',
        dot: 'bg-[var(--accent)] ring-4 ring-[var(--accent-subtle)]',
      }
    }
    return {
      accentBar: 'bg-[var(--accent)]',
      dot: 'bg-[var(--accent)] ring-4 ring-[var(--accent-subtle)]',
    }
  })()

  // Badge mức độ ưu tiên (Semantic V2 Light/Dark contrast)
  const priorityBadge = (() => {
    if (item.severity === 'UNKNOWN') return null
    if (item.severity === 'CRITICAL') {
      return { cls: 'rg-badge-danger', label: severityLabel(item.severity) }
    }
    if (item.severity === 'HIGH') {
      return { cls: 'rg-badge-accent', label: severityLabel(item.severity) }
    }
    return { cls: 'rg-badge-warning', label: severityLabel(item.severity) }
  })()

  // Badge trạng thái xác minh
  const statusBadge = (() => {
    if (item.status === 'VERIFIED') {
      return { cls: 'rg-badge-success', label: 'Đã xác minh' }
    }
    if (item.status === 'NEED_SURVEY') {
      return { cls: 'rg-badge-info', label: 'Cần đo đạc' }
    }
    if (item.status === 'PENDING') {
      return { cls: 'rg-badge-warning', label: 'Chưa có quyết định' }
    }
    if (item.status === 'MERGED') {
      return { cls: 'rg-badge-info', label: 'Đã gộp trùng' }
    }
    if (item.status === 'REJECTED') {
      const isOutOfScope = item.conclusion === 'OUT_OF_SCOPE'
      const isNoDefect = item.conclusion === 'NO_DEFECT'
      if (isNoDefect) {
        return { cls: 'rg-badge-neutral', label: 'Báo sai' }
      }
      if (isOutOfScope) {
        return { cls: 'rg-badge-warning', label: 'Ngoài phạm vi' }
      }
      return { cls: 'rg-badge-neutral', label: 'Từ chối' }
    }
    return { cls: 'rg-badge-accent', label: item.status_label || item.status }
  })()

  // Nguồn tiếp nhận chuẩn hóa tiếng Việt (Xóa icon trang trí thừa)
  const sourceLabel = (() => {
    if (item.source === 'UNKNOWN') return 'Chưa xác định nguồn tiếp nhận'
    if (item.source === 'DRONE_AI') return 'Thiết bị bay quét'
    if (item.source === 'CITIZEN') return item.reporter_name ? `Người dân: ${item.reporter_name}` : 'Người dân báo'
    return item.reporter_name ? `Tổ tuần tra: ${item.reporter_name}` : 'Đội tuần tra'
  })()

  return (
    <div
      onClick={handleOpenDetail}
      className={`rg-holo-card rg-holo-interactive rounded-[20px] overflow-hidden flex flex-col justify-between cursor-pointer select-none relative transition-all duration-200 hover:-translate-y-0.5 ${
        isSelected ? 'ring-2 ring-[var(--accent)] border-[var(--accent)]' : ''
      }`}
    >
      {/* 1. Thanh trạng thái 3px trên cùng */}
      <div className={`h-[3px] w-full shrink-0 ${styleConfig.accentBar}`} />

      {/* 2. Thân thẻ */}
      <div className="p-[20px_22px] flex flex-col justify-between flex-1 gap-3.5">
        {/* Hàng 1: Chấm màu tròn + Tên lỗi + Badges */}
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1 basis-40">
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${styleConfig.dot}`} />
            <h3
              className="text-sm font-bold text-[var(--foreground)] truncate tracking-tight font-sansation"
              title={item.defect_title}
            >
              {item.defect_title}
            </h3>
          </div>
          <div data-testid="card-badges" className="flex items-center gap-1.5 min-w-0 max-w-full flex-wrap justify-end">
            {priorityBadge && (
              <span className={`rounded-full text-[11px] font-bold px-3 py-1 border max-w-full break-words ${priorityBadge.cls}`}>
                {priorityBadge.label}
              </span>
            )}
            <span className={`rounded-full text-[11px] font-bold px-3 py-1 border max-w-full break-words ${statusBadge.cls}`}>
              {item.case_status ? item.status_label : statusBadge.label}
            </span>
            {linkedReport && (
              <span className="rg-badge-neutral rounded-full px-2.5 py-1 text-[11px] font-semibold">
                Đã liên kết · DEF-{linkedReport.slice(0, 8).toUpperCase()}
              </span>
            )}
            {!linkedReport && reportProgress && reportProgress.total > 1 && (
              <span className="rg-badge-info rounded-full px-2.5 py-1 text-[11px] font-semibold">
                Đã xử lý {reportProgress.recorded}/{reportProgress.total} phản ánh
              </span>
            )}
            {item.reopened_after_conclusion && item.decision_recorded && (
              <span className="rg-badge-info rounded-full text-[11px] font-semibold px-[10px] py-[5px] max-w-full break-words" title="Máy chủ đã mở lại hồ sơ khi có bổ sung; kết luận cũ chỉ còn trong lịch sử">
                Đã mở lại do có bổ sung
              </span>
            )}
            {item.decision_recorded && item.defect_status && (
              <span className="rg-badge-neutral rounded-full text-[11px] font-semibold px-[10px] py-[5px] max-w-full break-words" title="Trạng thái Defect do máy chủ trả, tách khỏi trạng thái hồ sơ">
                Khiếm khuyết: {drawerStatus(item.defect_status)}
              </span>
            )}
            {item.decision_read_error && (
              <span role="alert" className="rg-badge-danger rounded-full text-[11px] font-semibold px-[10px] py-[5px]" title={item.decision_read_error}>
                Không đọc được quyết định
              </span>
            )}
          </div>
        </div>

        {/* Hàng 2: Meta (Nguồn tiếp nhận • Tuyến + Km • Thời gian) */}
        <div className="text-xs text-[var(--text-muted)] font-medium flex items-center flex-wrap gap-x-2 gap-y-1">
          <span className="text-[var(--foreground)] font-semibold">{sourceLabel}</span>
          <span>•</span>
          <span className="text-[var(--text-secondary)]">{item.project_name || 'Chưa gán dự án'}</span>
          <span>•</span>
          <span>{item.time_ago}</span>
        </div>

        {/* Hàng 3: Mô tả ngắn 1-2 dòng + Thumbnail GPS nhỏ gọn */}
        <div className="flex items-start justify-between gap-3" data-testid="triage-card-description">
          {item.description?.trim() ? (
            <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed flex-1 break-words">
              {(item.report_ids?.length ?? 0) > 1 ? `(${item.report_ids!.length} phản ánh) ` : ''}
              {item.description.trim()}
            </p>
          ) : item.pm_notes?.trim() ? (
            <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed flex-1 break-words">
              {item.pm_notes.trim()}
            </p>
          ) : item.reporter_read_error ? (
            <p className="text-xs text-[var(--text-muted)] italic flex-1 break-words">
              {item.reporter_read_error}
            </p>
          ) : (
            <p className="text-xs text-[var(--text-muted)] italic flex-1">
              Chưa có mô tả chi tiết từ người phản ánh.
            </p>
          )}
          {item.image_url && (
            <div className="relative w-12 h-10 rounded-lg overflow-hidden bg-slate-900 border border-[var(--border)] shrink-0">
              <img
                src={item.image_url}
                alt={item.defect_title}
                className="w-full h-full object-cover"
                loading="lazy"
              />
              <div className="absolute bottom-0 inset-x-0 bg-slate-950/80 text-[7px] font-mono text-white text-center py-0.2">
                GPS
              </div>
            </div>
          )}
        </div>

        {/* Khối Nhóm gộp (nếu là master case) */}
        {isMaster && (
          <div className="pt-1">
            <button
              type="button"
              onClick={(e) => onToggleExpandMaster(item.id, e)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--hover-bg)] text-[var(--text-secondary)] text-[11px] font-semibold cursor-pointer transition-colors border border-[var(--border)]"
            >
              <Icon name="link" size={13} className="text-[var(--text-muted)]" />
              <span>
                {isExpanded ? 'Ẩn' : 'Xem'} {item.linked_report_ids?.length} báo cáo trùng đã gộp
              </span>
              <Icon name={isExpanded ? 'expand_less' : 'expand_more'} size={13} />
            </button>

            {/* Danh sách các case con khi mở rộng */}
            {isExpanded && childReports.length > 0 && (
              <div
                className="mt-2.5 space-y-2 p-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] text-xs"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="text-[11px] font-bold text-[var(--foreground)]">
                  Hồ sơ con đã gộp ({childReports.length}):
                </div>
                {childReports.map((child) => (
                  <div
                    key={child.id}
                    className="flex items-center justify-between p-2 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-[11px] text-[var(--foreground)]">
                        {child.code}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] truncate">
                        {child.reporter_name || 'Tổ tuần tra'} • {child.defect_title}
                      </div>
                    </div>
                    {!isSupervisor && (
                      <button
                        type="button"
                        onClick={(e) => onUnlinkReport(child.id, e)}
                        className="text-[10px] text-[var(--danger)] hover:underline font-semibold cursor-pointer shrink-0"
                      >
                        Tách gộp
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Hàng 4: Phân cách nhẹ */}
        <div className="border-t border-[var(--border-subtle)] my-0.5" />

        {/* Hàng 5: Mã code Monospace + Nút Hành Động */}
        <div
          className="flex items-center justify-between gap-2 pt-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {!isSupervisor && !isLinkedCase && (
              <RgCheckbox
                aria-label={`Chọn hồ sơ ${item.code}`}
                checked={isChecked}
                onCheckedChange={() => onToggleSelectReport(item.id)}
              />
            )}
            <span className="font-mono text-xs font-bold text-[var(--foreground)] tracking-wider">
              {item.code}
            </span>
            {(item.report_ids?.length ?? 0) > 1 && (
              <span className="text-xs text-[var(--text-muted)]">{item.report_ids!.length} phản ánh</span>
            )}
            {isUnassigned && isSupervisor && (!item.case_status || item.case_status === 'UNASSIGNED') && (
              <button
                type="button"
                onClick={(e) => onOpenTriageProject(item, e)}
                className="rg-badge-warning text-[10px] font-bold rounded px-1.5 py-0.5 transition-colors cursor-pointer"
                title="Điều phối gán phản ánh vào dự án"
              >
                Điều phối dự án
              </button>
            )}
            {isUnassigned && !isSupervisor && (
              <span className="rg-badge-neutral text-[10px] font-medium rounded px-1.5 py-0.5 select-none">
                Chờ Giám sát điều phối
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {!isSupervisor && !isLinkedCase && item.cluster_duplicates &&
              item.cluster_duplicates.length > 0 &&
              !item.cluster_duplicates.every((d) => d.is_merged) && (
                <button
                  type="button"
                  onClick={() => onOpenMergeModal(item)}
                  className="p-1.5 rounded-xl bg-[var(--warning-subtle)] text-[var(--warning)] border border-[var(--warning-border)] transition-colors cursor-pointer"
                  title={`Có ${item.cluster_duplicates.length} báo cáo trùng lân cận. Mở gợi ý đối chiếu.`}
                >
                  <Icon name="call_merge" size={14} />
                </button>
              )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                handleOpenDetail()
              }}
              className="shrink-0 whitespace-nowrap px-3.5 py-1.5 rounded-xl [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
            >
              <span>
                {isLinkedCase
                  ? 'Xem lịch sử'
                  : isSupervisor || item.conclusion || linkedReport || (item.report_ids?.length === 1 && item.decision_recorded && item.decision_kind === 'LINK_EXISTING')
                    ? 'Xem chi tiết'
                    : 'Thẩm định'}
              </span>
              <Icon name="arrow_forward" size={13} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
