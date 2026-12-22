import { useReportLinkProgress } from './useCaseReportMedia'
import React from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { RgCheckbox } from '../../../components/ui/FormControls'
import { Icon } from '../../../components/ui/Icon'
import { severityLabel } from '../../../utils/severity'
import { TriageCase } from './types'
import { CitizenTriageChildRow } from './CitizenTriageChildRow'
import { CitizenTriageStatusBadge } from './CitizenTriageStatusBadge'

export interface CitizenTriageRowProps {
  item: TriageCase
  selectedCaseId: string
  isChecked: boolean
  isMaster: boolean
  isExpanded: boolean
  isSupervisor?: boolean
  childReports: TriageCase[]
  onSelectCase: (c: TriageCase) => void
  onToggleSelectReport: (id: string, e: React.MouseEvent) => void
  onToggleExpandMaster: (id: string, e: React.MouseEvent) => void
  onOpenTriageProject: (c: TriageCase, e?: React.MouseEvent) => void
  onOpenMergeModal: (c: TriageCase) => void
  onUnlinkReport: (childId: string, e: React.MouseEvent) => void
}

export const CitizenTriageRow: React.FC<CitizenTriageRowProps> = ({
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
  const isSelected = item.id === selectedCaseId
  const isUnassigned = !item.project_id || item.project_id === ''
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

  return (
    <>
      <tr
        onClick={handleOpenDetail}
        className={`cursor-pointer transition-colors ${
          isSelected
            ? 'bg-amber-500/12 border-l-4 border-l-[var(--accent)]'
            : isChecked
            ? 'bg-amber-500/8'
            : isMaster
            ? 'bg-purple-500/5 hover:bg-purple-500/10'
            : 'hover:bg-[var(--hover-bg)]'
        }`}
      >
        {/* Checkbox (Chỉ dành cho PM để chọn xử lý hàng loạt) */}
        {!isSupervisor && (
          <td className="py-2.5 px-2.5 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="inline-flex items-center justify-center">
              <RgCheckbox
                aria-label={`Chọn hồ sơ ${item.code}`}
                checked={isChecked}
                onCheckedChange={() => onToggleSelectReport(item.id, { stopPropagation() {} } as any)}
              />
            </div>
          </td>
        )}

        {/* 1. Mã & Nguồn tiếp nhận */}
        <td className="py-2.5 px-2.5">
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="font-mono font-bold text-xs text-[var(--foreground)]">{item.code}</span>
              {isMaster && (
                <span className="text-[9px] font-medium px-1.5 py-0.2 rounded bg-[var(--surface-muted)] text-[var(--text-secondary)] border border-[var(--border)]">
                  Nhóm gộp
                </span>
              )}
            </div>
            <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1 mt-0.5 truncate max-w-[160px]">
              <Icon
                name={
                  item.source === 'DRONE_AI'
                    ? 'flight'
                    : item.source === 'CITIZEN'
                    ? 'smartphone'
                    : 'directions_car'
                }
                size={13}
                className={
                  item.source === 'DRONE_AI'
                    ? 'text-indigo-500 shrink-0'
                    : item.source === 'CITIZEN'
                    ? 'text-blue-500 shrink-0'
                    : 'text-amber-500 shrink-0'
                }
              />
              <span className="truncate">
                {item.source === 'DRONE_AI'
                  ? 'Drone AI quét tự động'
                  : item.source === 'CITIZEN'
                  ? item.reporter_name
                    ? `Người dân: ${item.reporter_name}`
                    : 'Người dân báo'
                  : item.reporter_name
                  ? `Tuần tra: ${item.reporter_name}`
                  : 'Đội tuần đường'}
              </span>
            </span>
            <span className="text-[10px] text-[var(--text-muted)] mt-0.5">{item.time_ago}</span>
          </div>
        </td>

        {/* 2. Ảnh hiện trường (GPS) */}
        <td className="py-2.5 px-2 text-center">
          <div className="relative w-12 h-9 rounded overflow-hidden bg-slate-900 border border-[var(--border)] mx-auto group">
            <img
              src={item.image_url}
              alt={item.defect_title}
              className="w-full h-full object-cover group-hover:scale-110 transition-transform"
            />
            <div className="absolute bottom-0 inset-x-0 bg-slate-950/80 text-[7px] font-mono text-white text-center py-0.2">
              GPS OK
            </div>
          </div>
        </td>

        {/* 3. Dự án bảo hành & Vị trí tuyến (Rõ ràng Trục chính / Nhánh phụ của Dự án nào) */}
        <td className="py-2.5 px-2.5">
          <div className="flex flex-col gap-1">
            {/* Tên dự án */}
            {isUnassigned ? (
              isSupervisor ? (
                <button
                  type="button"
                  onClick={(e) => onOpenTriageProject(item, e)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-colors w-fit cursor-pointer shadow-2xs"
                  title="Điều phối gán phản ánh vào dự án"
                >
                  <Icon name="domain" size={13} className="text-amber-700 dark:text-amber-400" />
                  <span>Điều phối dự án</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--surface-muted)] text-[var(--text-secondary)] border border-[var(--border)] w-fit select-none">
                  <Icon name="hourglass_empty" size={12} className="text-[var(--text-muted)]" />
                  <span>Chờ Giám sát điều phối</span>
                </span>
              )
            ) : (
              <div className="flex items-center gap-1">
                <span
                  className="font-bold text-xs text-[var(--foreground)] truncate max-w-[200px]"
                  title={item.project_name}
                >
                  {item.project_name}
                </span>
                {isSupervisor && (
                  <button
                    type="button"
                    onClick={(e) => onOpenTriageProject(item, e)}
                    className="text-[var(--text-muted)] hover:text-[var(--foreground)] p-0.5 rounded cursor-pointer"
                    title="Giám sát điều phối lại dự án"
                  >
                    <Icon name="edit" size={12} />
                  </button>
                )}
              </div>
            )}

          </div>
        </td>

        {/* 4. Mô tả / Loại hư hỏng */}
        <td className="py-2.5 px-2.5 max-w-[220px]">
          <div className="flex flex-col">
            <span
              className="font-semibold text-xs text-[var(--foreground)] truncate"
              title={item.defect_title}
            >
              {item.defect_title}
            </span>
            <p
              className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5"
              title={item.description || item.defect_title}
            >
              {item.description || 'Chưa có mô tả chi tiết'}
            </p>
            {isMaster && (
              <button
                type="button"
                onClick={(e) => onToggleExpandMaster(item.id, e)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--surface-muted)] hover:bg-[var(--hover-bg)] text-[var(--foreground)] text-[10px] font-medium cursor-pointer transition-colors mt-1 w-fit border border-[var(--border)]"
              >
                <Icon name="link" size={12} className="text-[var(--text-muted)]" />
                <span>
                  {isExpanded ? 'Ẩn' : 'Xem'} {item.linked_report_ids?.length} báo cáo đã gộp
                </span>
                <Icon name={isExpanded ? 'expand_less' : 'expand_more'} size={12} />
              </button>
            )}
          </div>
        </td>

        {/* 5. Ưu tiên */}
        <td className="py-2.5 px-2 text-center whitespace-nowrap">
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded border inline-block ${
              item.severity === 'CRITICAL'
                ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25'
                : item.severity === 'HIGH'
                ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25'
                : 'bg-[var(--surface-muted)] text-[var(--text-secondary)] border-[var(--border)]'
            }`}
          >
            {item.severity === 'UNKNOWN' ? '—' : severityLabel(item.severity)}
          </span>
        </td>

        {/* 6. Trạng thái */}
        <td className="py-2.5 px-2.5 whitespace-nowrap">
          <CitizenTriageStatusBadge
            status={item.status}
            conclusion={item.conclusion}
            reopened={item.reopened_after_conclusion}
            decisionRecorded={item.decision_recorded}
            decisionKind={item.decision_kind}
            defectStatus={item.defect_status}
            decisionReadError={item.decision_read_error}
          />
          {linkedReport && <div className="mt-1 text-xs text-slate-600">Đã liên kết · DEF-{linkedReport.slice(0, 8).toUpperCase()}</div>}
          {!linkedReport && reportProgress && reportProgress.total > 1 && <div className="mt-1 text-xs text-slate-600">
            Đã xử lý {reportProgress.recorded}/{reportProgress.total} phản ánh
          </div>}
        </td>

        {/* 7. Thao tác */}
        <td className="py-2.5 px-2.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={handleOpenDetail}
              className="px-2.5 py-1 rounded-lg bg-[var(--surface-muted)] hover:[background:var(--cta-bg)] hover:text-[var(--cta-fg)] text-[var(--foreground)] text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1"
            >
              <span>{isSupervisor || item.conclusion || linkedReport || (item.report_ids?.length===1&&item.decision_recorded&&item.decision_kind==='LINK_EXISTING') ? 'Xem chi tiết' : 'Thẩm định'}</span>
              <Icon name="arrow_forward" size={13} />
            </button>
            {!isSupervisor && item.cluster_duplicates &&
              item.cluster_duplicates.length > 0 &&
              !item.cluster_duplicates.every((d) => d.is_merged) && (
                <button
                  type="button"
                  onClick={() => onOpenMergeModal(item)}
                  className="p-1 rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-500/15 transition-colors cursor-pointer"
                  title={`Có ${item.cluster_duplicates.length} báo trùng lân cận. Mở gợi ý đối chiếu.`}
                >
                  <Icon name="call_merge" size={14} />
                </button>
              )}
          </div>
        </td>
      </tr>

      {/* NESTED SUB-ROWS: Các báo cáo trùng đã gộp vào Master Case này */}
      {isMaster &&
        isExpanded &&
        childReports.map((child) => (
          <CitizenTriageChildRow
            key={`child-${child.id}`}
            child={child}
            masterCode={item.code}
            masterProjectName={item.project_name}
            isSelected={child.id === selectedCaseId}
            isSupervisor={isSupervisor}
            onSelectCase={onSelectCase}
            onUnlinkReport={onUnlinkReport}
          />
        ))}
    </>
  )
}
