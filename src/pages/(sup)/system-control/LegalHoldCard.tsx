import { warrantyStatus } from './warrantyStatus'
import React from 'react'
import { LegalHoldProject } from '../../../types/domain'
import { retentionService } from '../../../api/services/retentionService'

export interface LegalHoldCardProps {
  legalHoldProjects: LegalHoldProject[]
  isSupervisor: boolean
  handleToggleLegalHold: (projectId: string) => void
  onOpenLegalHoldModal?: (project: LegalHoldProject, create?: boolean) => void
  onViewProjectDetail?: (project: LegalHoldProject) => void
}

export const LegalHoldCard: React.FC<LegalHoldCardProps> = ({
  legalHoldProjects,
  isSupervisor,
  handleToggleLegalHold,
  onOpenLegalHoldModal,
  onViewProjectDetail
}) => {
  return (
    <div className="lg:col-span-5 rg-holo-card border border-[var(--border)] bg-[var(--surface-raised)] rounded-[20px] p-5 flex flex-col gap-4 shadow-2xs relative overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-600 to-rose-400" />
      <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[10px] bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-[var(--danger)] shrink-0">
            <span className="material-symbols-outlined text-[18px]">gavel</span>
          </div>
          <div>
            <h2 className="text-sm font-bold text-[var(--foreground)]">
              Cơ Chế Phong Tỏa Pháp Lý
            </h2>
          </div>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] text-[11px] font-bold border border-[var(--border)] whitespace-nowrap shrink-0">
          Lưu trữ bảo hành
        </span>
      </div>

      {/* Danh sách các dự án và trạng thái Legal Hold */}
      <div className="space-y-3">
        {legalHoldProjects.map((proj) => {
          let pending = false
          try { pending = !!retentionService.pendingLegalHold(proj.project_id) } catch { pending = isSupervisor }
          return (
          <div
            key={proj.project_id}
            onClick={() => onViewProjectDetail?.(proj)}
            className={`p-3.5 rounded-[14px] border transition-all cursor-pointer hover:shadow-2xs ${
              proj.is_legal_hold
                ? 'bg-rose-500/10 border-rose-500/30 hover:bg-rose-500/15'
                : 'bg-[var(--surface-subtle)] border-[var(--border)] hover:border-[#f97316]/50'
            }`}
            title="Nhấp để xem chi tiết hồ sơ lưu trữ và quyết định phong tỏa pháp lý"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-bold text-xs text-[var(--foreground)] hover:text-[var(--accent-ink)] transition-colors">
                    {proj.project_name}
                  </span>
                  <span className="material-symbols-outlined text-[14px] text-[var(--text-muted)]">
                    info
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Hạn bảo hành: <span className="font-semibold text-[var(--foreground)]">{proj.warranty_end_date}</span>{' '}
                  <span className="text-[var(--text-secondary)] font-medium">· {warrantyStatus(proj.warranty_end_iso)}</span>
                </div>
              </div>

              {/* Điều khiển Bật/Tắt Legal Hold (chặn click lan ra ngoài thẻ) */}
              <div
                className="flex flex-col items-end gap-1 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                {isSupervisor ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenLegalHoldModal ? onOpenLegalHoldModal(proj) : handleToggleLegalHold(proj.project_id)}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1 text-xs font-semibold text-[var(--foreground)] hover:border-[#f97316]/60 cursor-pointer"
                    >
                      {pending ? 'Đối chiếu yêu cầu' : proj.is_legal_hold ? 'Giải tỏa lệnh' : 'Thiết lập phong tỏa'}
                    </button>
                    {proj.is_legal_hold && !pending && <button
                      type="button"
                      onClick={() => onOpenLegalHoldModal?.(proj, true)}
                      className="text-xs font-semibold text-[var(--accent-ink)] underline cursor-pointer"
                    >Thêm lệnh</button>}
                    <span
                      className="text-[10px] font-semibold text-[var(--text-secondary)]"
                      title={!proj.is_legal_hold && !proj.hold_read_error ? 'Hệ thống chỉ hiển thị các lệnh phong tỏa đã tra cứu trên phiên này; mở chi tiết dự án để đối chiếu.' : undefined}
                    >
                      {proj.is_legal_hold ? 'Đang phong tỏa' : proj.hold_read_error ? 'Không đọc được lệnh' : 'Chưa ghi nhận lệnh phong tỏa'}
                    </span>
                    {proj.is_legal_hold && proj.hold_read_error && <span className="text-[10px] text-[var(--text-muted)]">Có lệnh chưa đọc được</span>}
                  </>
                ) : (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap shrink-0 ${
                      proj.is_legal_hold
                        ? 'bg-rose-500/15 text-[var(--danger)] border-rose-500/30'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border)]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[13px]">
                      {proj.is_legal_hold ? 'lock' : 'check'}
                    </span>
                    {proj.is_legal_hold ? 'ĐANG PHONG TỎA' : proj.hold_read_error ? 'KHÔNG ĐỌC ĐƯỢC LỆNH' : 'CHƯA GHI NHẬN LỆNH'}
                  </span>
                )}
              </div>
            </div>

          </div>
          )
        })}
      </div>

    </div>
  )
}
