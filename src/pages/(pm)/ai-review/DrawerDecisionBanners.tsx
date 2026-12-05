import { drawerStatus } from './drawerPresentation'
import React from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../../../components/ui/Icon'
import type { TriageCase } from './types'
import { severityLabel as sharedSeverityLabel } from '../../../utils/severity'

export interface DrawerDecisionBannersProps {
  selectedCase: TriageCase
  setSelectedCaseId: (id: string) => void
  onUnlinkReport: (childId: string) => void
  onResetConclusion: (c?: TriageCase) => void
  isSupervisor?: boolean
}

export const DrawerDecisionBanners: React.FC<DrawerDecisionBannersProps> = ({
  selectedCase,
  setSelectedCaseId,
  onUnlinkReport,
  onResetConclusion,
  isSupervisor = false,
}) => {
  const navigate = useNavigate()
  const basePath = isSupervisor ? '/sup' : '/pm'

  const severityLabel =
    selectedCase.severity === 'UNKNOWN' ? 'Chưa xác định' : sharedSeverityLabel(selectedCase.severity)

  const urgencyLabel =
    selectedCase.urgency === 'UNKNOWN' ? 'Chưa xác định' : selectedCase.urgency === 'EMERGENCY'
      ? 'Đặc biệt khẩn cấp'
      : selectedCase.urgency === 'URGENT'
        ? 'Khẩn cấp (24-48h)'
        : 'Bình thường'

  const previousOutcomeLabel = (outcome?: string) =>
    outcome === 'CONFIRMED' ? 'Có khiếm khuyết (hợp lệ)'
      : outcome === 'NO_DEFECT' ? 'Không có khiếm khuyết (báo sai)'
        : outcome === 'NEEDS_EVIDENCE' ? 'Cần bổ sung bằng chứng'
          : outcome || 'Chưa rõ'

  return (
    <>
      {selectedCase.reopened_after_conclusion && (
        <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl space-y-1.5 text-[var(--foreground)] animate-in fade-in">
          <div className="flex items-start gap-2">
            <Icon name="history" size={20} className="text-blue-500 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-xs block">ĐÃ MỞ LẠI DO CÓ BỔ SUNG</span>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Máy chủ đã mở lại hồ sơ (trạng thái OPEN) khi người dân bổ sung. Hãy thẩm định tiếp ở khung bên dưới; kết luận trước đó chỉ còn là lịch sử.
              </span>
            </div>
          </div>
          {selectedCase.previous_conclusion && (
            <details className="text-[11px] bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg px-2.5 py-1.5">
              <summary className="cursor-pointer font-semibold text-[var(--foreground)]">Lịch sử kết luận (không còn hiệu lực hiện tại)</summary>
              <div className="mt-1 space-y-0.5 text-[var(--text-secondary)]">
                <p>Kết luận trước: <strong className="text-[var(--foreground)]">{previousOutcomeLabel(selectedCase.previous_conclusion.outcome)}</strong></p>
                {selectedCase.previous_conclusion.reason && <p className="italic">Lý do ghi nhận: "{selectedCase.previous_conclusion.reason}"</p>}
                {selectedCase.previous_conclusion.concluded_at && <p className="text-[var(--text-muted)]">Kết luận lúc: {new Date(selectedCase.previous_conclusion.concluded_at).toLocaleString('vi-VN')}</p>}
              </div>
            </details>
          )}
        </div>
      )}

      {selectedCase.decision_recorded && (
        <div className="p-3 bg-teal-500/12 border border-teal-500/30 rounded-xl text-[var(--foreground)] animate-in fade-in">
          <span className="font-bold text-xs block">ĐÃ GHI NHẬN QUYẾT ĐỊNH (KEEP_NEW)</span>
          <span className="text-[11px] text-[var(--text-secondary)]">
            {selectedCase.linked_defect_id ? 'Đã liên kết khiếm khuyết' : 'Khiếm khuyết đã tạo'}
            {selectedCase.defect_status ? <> • Trạng thái khiếm khuyết: <strong className="text-[var(--foreground)]">{drawerStatus(selectedCase.defect_status)}</strong></> : null}
            .
          </span>
        </div>
      )}

      {selectedCase.decision_read_error && (
        <p role="alert" className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-2 text-[11px] text-[var(--danger)]">{selectedCase.decision_read_error}</p>
      )}

      {(selectedCase.master_case_id || selectedCase.status === 'MERGED' || selectedCase.decision_kind === 'LINK_EXISTING') && (
        <div className="p-3 bg-purple-500/12 border border-purple-500/30 rounded-xl flex items-center justify-between text-[var(--foreground)] animate-in fade-in">
          <div className="flex items-center gap-2">
            <Icon name="link" size={20} className="text-purple-500 shrink-0" />
            <div>
              <span className="font-bold text-xs block">
                {selectedCase.decision_kind === 'LINK_EXISTING' && selectedCase.linked_defect_id ? 'ĐÃ LIÊN KẾT KHIẾM KHUYẾT' : 'HỒ SƠ CÓ LIÊN KẾT BÁO CÁO'}
              </span>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Hồ sơ lưu liên kết giữa các phản ánh.
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {selectedCase.master_case_id ? (
              <button
                type="button"
                onClick={() => setSelectedCaseId(selectedCase.master_case_id!)}
                className="px-2.5 py-1 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-lg shadow-2xs cursor-pointer flex items-center gap-1"
              >
                <span>Xem hồ sơ gốc</span>
                <Icon name="arrow_forward" size={14} />
              </button>
            ) : (
              <span className="px-2.5 py-1 bg-purple-500/15 text-purple-600 dark:text-purple-300 text-xs font-semibold rounded-lg border border-purple-500/30">
                Đã liên kết
              </span>
            )}
            {!isSupervisor && selectedCase.master_case_id && (
              <button
                type="button"
                onClick={() => onUnlinkReport(selectedCase.id)}
                className="px-2 py-1 bg-[var(--surface-raised)] hover:bg-[var(--hover-bg)] text-[var(--foreground)] border border-[var(--border)] text-xs font-semibold rounded-lg cursor-pointer"
                title="Tách thành hồ sơ riêng"
              >
                Tách riêng
              </button>
            )}
          </div>
        </div>
      )}

      {selectedCase.conclusion === 'DEFECT_FOUND' && (
        <div className="p-3 bg-emerald-500/12 border border-emerald-500/30 rounded-xl flex items-center justify-between text-[var(--foreground)] animate-in fade-in">
          <div className="flex items-center gap-2">
            <Icon name="check_circle" size={20} className="text-[var(--success)] shrink-0" />
            <div>
              <span className="font-bold text-xs block">KẾT LUẬN: ĐÃ XÁC MINH CÓ KHIẾM KHUYẾT (HỢP LỆ)</span>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Mức độ: <strong className="text-[var(--foreground)]">{severityLabel}</strong> • Khẩn cấp: <strong className="text-[var(--foreground)]">{urgencyLabel}</strong>
                {selectedCase.area_sqm > 0 && (
                  <> • S: <strong className="text-[var(--foreground)]">{selectedCase.area_sqm} m²</strong></>
                )}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {!isSupervisor && (
              <>
                <button
                  type="button"
                  onClick={() => navigate(`${basePath}/proposals`)}
                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-2xs cursor-pointer flex items-center gap-1"
                  title="Gom vào gói đề xuất sửa chữa kỹ thuật (Repair Package)"
                >
                  <span>Gom gói sửa chữa</span>
                  <Icon name="arrow_forward" size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onResetConclusion(selectedCase)}
                  className="px-2 py-1 bg-[var(--surface-raised)] hover:bg-[var(--hover-bg)] text-[var(--text-secondary)] border border-[var(--border)] text-[11px] rounded-lg cursor-pointer"
                  title="Đặt lại để thẩm định lại"
                >
                  Sửa lại
                </button>
              </>
            )}
            {isSupervisor && (
              <span className="px-2.5 py-1 bg-emerald-500/15 text-[var(--success)] text-[11px] font-bold rounded-lg border border-emerald-500/30">
                Chờ PM lập đợt sửa
              </span>
            )}
          </div>
        </div>
      )}

      {selectedCase.conclusion === 'NO_DEFECT' && (
        <div className="p-3 bg-rose-500/12 border border-rose-500/30 rounded-xl flex items-start justify-between text-[var(--foreground)] animate-in fade-in">
          <div className="flex items-start gap-2">
            <Icon name="close" size={20} className="text-[var(--danger)] shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-xs block">KẾT LUẬN: KHÔNG CÓ KHIẾM KHUYẾT (BÁO SAI)</span>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 italic">
                Lý do kỹ thuật: "{selectedCase.conclusion_reason || selectedCase.pm_notes}"
              </p>
            </div>
          </div>
          {!isSupervisor && (
            <button
              type="button"
              onClick={() => onResetConclusion(selectedCase)}
              className="px-2 py-1 bg-[var(--surface-raised)] hover:bg-[var(--hover-bg)] text-[var(--text-secondary)] border border-[var(--border)] text-[11px] font-semibold rounded-lg cursor-pointer shrink-0"
            >
              Thẩm định lại
            </button>
          )}
        </div>
      )}

      {selectedCase.conclusion === 'OUT_OF_SCOPE' && (
        <div className="p-3 bg-amber-500/12 border border-amber-500/30 rounded-xl flex items-start justify-between text-[var(--foreground)] animate-in fade-in">
          <div className="flex items-start gap-2">
            <Icon name="warning" size={20} className="text-[var(--warning)] shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-xs block">KẾT LUẬN: NGOÀI PHẠM VI BẢO HÀNH</span>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Vị trí nằm ngoài phạm vi đoạn đường thuộc hợp đồng bảo hành của Hoàng Hải.
              </p>
            </div>
          </div>
          {!isSupervisor && (
            <button
              type="button"
              onClick={() => onResetConclusion(selectedCase)}
              className="px-2 py-1 bg-[var(--surface-raised)] hover:bg-[var(--hover-bg)] text-[var(--text-secondary)] border border-[var(--border)] text-[11px] font-semibold rounded-lg cursor-pointer shrink-0"
            >
              Thẩm định lại
            </button>
          )}
        </div>
      )}

      {selectedCase.status === 'NEED_SURVEY' && (
        <div className="p-3.5 bg-blue-500/10 border border-blue-500/30 rounded-xl space-y-2.5 text-[var(--foreground)] animate-in fade-in">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Icon name="photo_camera" size={20} className="text-blue-500 shrink-0" />
              <div>
                <span className="font-bold text-xs block text-[var(--foreground)]">
                  LỆNH KHẢO SÁT &amp; ĐO ĐẠC BỔ SUNG
                </span>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {selectedCase.survey_assignment
                    ? selectedCase.survey_assignment.mode === 'MEASURE_ONLY'
                      ? '📐 Đo đạc hiện trường bằng thước chuyên dụng'
                      : '🛸 Bay quét Drone chụp bổ sung'
                    : 'Đã chuyển sang hàng đợi nhiệm vụ khảo sát thực địa.'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                navigate(
                  `${isSupervisor ? '/sup' : '/pm'}/field-tasks?tab=MEASUREMENTS&highlightCode=${encodeURIComponent(selectedCase.code)}`
                )
              }
              className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-2xs cursor-pointer flex items-center gap-1 shrink-0"
            >
              <span>Xem nhiệm vụ</span>
              <Icon name="arrow_forward" size={14} />
            </button>
          </div>

          {selectedCase.survey_assignment && (
            <div className="p-2.5 bg-[var(--surface-raised)] rounded-lg border border-[var(--border)] text-xs space-y-1.5 shadow-2xs">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--text-secondary)] font-medium">Đơn vị nhận việc:</span>
                <span className="font-bold text-[var(--foreground)]">{selectedCase.survey_assignment.assigned_crew}</span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--text-secondary)] font-medium">Hạn cam kết SLA:</span>
                <span className="font-bold text-[var(--warning)] bg-amber-500/15 px-2 py-0.5 rounded-full text-[10px]">
                  Trong {selectedCase.survey_assignment.sla_hours} giờ
                </span>
              </div>
              {selectedCase.survey_assignment.reason && (
                <div className="pt-1.5 border-t border-[var(--border-subtle)] text-[11px]">
                  <span className="text-[var(--text-secondary)] font-medium block">Lý do yêu cầu:</span>
                  <p className="italic text-[var(--foreground)] mt-0.5">"{selectedCase.survey_assignment.reason}"</p>
                </div>
              )}
              <div className="text-[10px] text-[var(--text-muted)] text-right pt-0.5">
                Thời gian giao: {selectedCase.survey_assignment.created_at}
              </div>
            </div>
          )}
        </div>
      )}

      {selectedCase.is_published && (
        <div className="p-3 bg-sky-500/10 border border-sky-500/30 rounded-xl space-y-1 text-[var(--foreground)] animate-in fade-in">
          <div className="flex items-center justify-between">
            <span className="font-bold text-xs text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
              <Icon name="campaign" size={16} className="text-sky-500" />
              <span>Đã công bố tiến độ cho người dân</span>
            </span>
            <span className="text-[10px] text-[var(--text-muted)] font-mono">{selectedCase.published_at}</span>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] italic bg-[var(--surface-raised)] p-2 rounded-lg border border-[var(--border)]">
            "{selectedCase.public_notice}"
          </p>
        </div>
      )}
    </>
  )
}
