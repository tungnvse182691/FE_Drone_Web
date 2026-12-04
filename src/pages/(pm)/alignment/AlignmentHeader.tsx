import React, { useId } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, Building2, Lock, Send, Trash2, Upload, Verified } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { HoldToConfirm } from '@/components/arc/hold-to-confirm/hold-to-confirm'
import { AssignedProjectOption } from './types'

const controlSize =
  'inline-flex h-9 min-w-0 max-w-full items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer'
export const alignmentControl = `${controlSize} border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] text-[var(--rg-text)] hover:border-[#f97316]`
export const alignmentPrimary = `${controlSize} border-[#ea580c] bg-[#f97316] text-white hover:bg-[#ea580c]`
const actionGroup = 'flex min-w-0 flex-wrap items-center gap-2 empty:hidden'

export interface AlignmentHeaderProps {
  routeAction?: React.ReactNode
  alignmentActions?: React.ReactNode
  segmentActions?: React.ReactNode
  recoveryActions?: React.ReactNode
  notices?: (string | false | null | undefined)[]
  serverDraftStatus?: string | null
  loading?: boolean
  commandBusy?: boolean
  saveDisabledReason?: string
  confirmDisabledReason?: string
  basePath: string
  alignmentStatus: 'DRAFT' | 'PENDING_APPROVAL' | 'SUBMITTED' | 'REJECTED' | 'CONFIRMED'
  selectedProjectId: string
  assignedProjects: AssignedProjectOption[]
  importedLengthKm: number
  branchesTotalLengthKm?: number
  totalProjectLengthKm?: number
  branchesCount?: number
  currentCoords?: [number, number][]
  isSupervisor: boolean
  onSwitchProject: (id: string) => void
  onOpenImportModal: () => void
  onClearMainline?: () => void
  onSubmitAlignment: () => void
  onLockAlignment: () => void
}

export const AlignmentHeader: React.FC<AlignmentHeaderProps> = ({
  basePath,
  routeAction,
  alignmentActions,
  segmentActions,
  recoveryActions,
  notices = [],
  serverDraftStatus,
  loading = false,
  commandBusy = false,
  saveDisabledReason = '',
  confirmDisabledReason = 'Chưa đọc điều kiện xác nhận.',
  alignmentStatus,
  selectedProjectId,
  assignedProjects,
  importedLengthKm,
  branchesTotalLengthKm = 0,
  totalProjectLengthKm,
  branchesCount = 0,
  currentCoords = [],
  isSupervisor,
  onSwitchProject,
  onOpenImportModal,
  onClearMainline,
  onSubmitAlignment,
  onLockAlignment,
}) => {
  const navigate = useNavigate()
  const saveReasonId = useId()
  const saveBlocker =
    saveDisabledReason || (commandBusy ? 'Đang lưu hoặc đọc lại hồ sơ; vui lòng chờ.' : '')
  const displayTotalKm =
    totalProjectLengthKm !== undefined ? totalProjectLengthKm : importedLengthKm
  const displayedMeters = (km: number) =>
    Math.round((km >= 1 ? Number(km.toFixed(2)) : km) * 1000)
  const showMainlineLength =
    displayedMeters(displayTotalKm) !== displayedMeters(importedLengthKm)

  return (
    <section className="rg-holo-card px-5 py-4 flex flex-col gap-3">
      <div className="flex flex-col gap-2 min-w-0 w-full">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap min-w-0 items-center gap-1.5 text-[var(--rg-text-muted)] font-medium"
          >
            <button
              type="button"
              onClick={() => navigate(`${basePath}/dashboard`)}
              className="hover:text-[#f97316] transition-colors cursor-pointer"
            >
              Tổng quan
            </button>
            <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            <button
              type="button"
              onClick={() => navigate(`${basePath}/projects`)}
              className="hover:text-[#f97316] transition-colors cursor-pointer"
            >
              Dự án
            </button>
            <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            <span className="text-[var(--rg-brand-text)] font-semibold truncate">
              Hình học tuyến
            </span>
          </nav>

          {!serverDraftStatus &&
          alignmentStatus !== 'CONFIRMED' &&
          displayTotalKm <= 0 &&
          (!currentCoords || currentCoords.length === 0) ? (
            <span className="inline-flex items-center gap-1.5 bg-[var(--rg-surface-subtle)] px-2.5 py-0.5 rounded-full border border-[var(--rg-border)] text-[var(--rg-text-muted)] font-semibold text-[11px]">
              Chưa có tim tuyến
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {alignmentStatus === 'REJECTED' && (
                <span className="text-xs font-semibold text-rose-500">
                  Đã từ chối — PM cần sửa hồ sơ và trình lại
                </span>
              )}
              {alignmentStatus === 'SUBMITTED' && (
                <span className="text-xs font-semibold text-[#f97316]">
                  Đã trình — chờ Giám sát xác nhận
                </span>
              )}
              {alignmentStatus === 'DRAFT' && serverDraftStatus === 'DRAFT' && (
                <span className="inline-flex items-center gap-1.5 bg-amber-500/15 px-2.5 py-0.5 rounded-full border border-amber-500/35 text-amber-500 font-semibold text-[11px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  Bản nháp
                </span>
              )}
              {alignmentStatus === 'PENDING_APPROVAL' && (
                <span className="inline-flex items-center gap-1.5 bg-[#f97316]/15 px-2.5 py-0.5 rounded-full border border-[#f97316]/35 text-[#f97316] font-semibold text-[11px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#f97316] animate-pulse" />
                  Chờ duyệt
                </span>
              )}
              {alignmentStatus === 'CONFIRMED' && (
                <span className="inline-flex items-center gap-1.5 bg-emerald-500/15 px-2.5 py-0.5 rounded-full border border-emerald-500/35 text-emerald-500 font-bold text-[11px]">
                  <Verified className="w-3.5 h-3.5" />
                  Đã duyệt
                </span>
              )}
            </div>
          )}
        </div>

        {loading && (
          <p role="status" className="text-xs text-[var(--rg-text-muted)]">
            Đang tải hồ sơ tuyến...
          </p>
        )}
        {[...new Set(notices)].map(
          (notice) =>
            notice && (
              <p key={notice} role="status" className="text-xs text-[var(--rg-text-secondary)] break-words">
                {notice}
              </p>
            ),
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold font-display text-[var(--rg-text)] tracking-tight">
            Quản lý hình học tuyến &amp; phân đoạn lý trình
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-0 max-w-full items-center gap-2 bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] px-3 py-1.5 rounded-xl">
              <Building2 className="w-3.5 h-3.5 text-[#f97316] shrink-0" />
              <select
                aria-label="Chọn dự án phụ trách"
                value={selectedProjectId}
                onChange={(e) => onSwitchProject(e.target.value)}
                className="min-w-0 max-w-[260px] text-xs font-bold text-[var(--rg-text)] bg-transparent outline-none cursor-pointer"
              >
                {assignedProjects.length === 0 ? (
                  <option value="">Đang tải dự án...</option>
                ) : (
                  assignedProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name?.trim() ? p.name : 'Chưa có thông tin tên'}
                    </option>
                  ))
                )}
              </select>
            </div>

            {displayTotalKm > 0 ? (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-mono font-bold text-[#f97316] bg-[#f97316]/12 border border-[#f97316]/35 px-2.5 py-1 rounded-xl">
                  Tổng L ={' '}
                  {displayTotalKm >= 1
                    ? `${displayTotalKm.toFixed(2)} km`
                    : `${Math.round(displayTotalKm * 1000)} m`}
                </span>
                {showMainlineLength && (
                  <span className="text-xs font-mono text-[var(--rg-text-secondary)] bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] px-2.5 py-1 rounded-xl">
                    Trục chính:{' '}
                    {importedLengthKm >= 1
                      ? `${importedLengthKm.toFixed(2)} km`
                      : `${Math.round(importedLengthKm * 1000)} m`}
                    {branchesCount > 0
                      ? ` · ${branchesCount} nhánh: ${
                          branchesTotalLengthKm >= 1
                            ? `${branchesTotalLengthKm.toFixed(2)} km`
                            : `${Math.round(branchesTotalLengthKm * 1000)} m`
                        }`
                      : ''}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-xs font-semibold text-rose-500 bg-rose-500/12 border border-rose-500/35 px-2.5 py-1 rounded-xl">
                {serverDraftStatus ? 'Chưa có chiều dài đã xác nhận' : 'Chưa có dữ liệu chiều dài'}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-2.5 border-t border-[var(--rg-border)] pt-3">
        {routeAction && (
          <div role="group" aria-label="Chọn tuyến" className={actionGroup}>
            {routeAction}
          </div>
        )}
        <div role="group" aria-label="Thao tác tim tuyến" className={actionGroup}>
          {!isSupervisor && ['DRAFT', 'REJECTED'].includes(alignmentStatus) && (
            <ArcButton variant="secondary" size="sm" onClick={onOpenImportModal}>
              <Upload className="w-3.5 h-3.5" />
              <span>Nhập tuyến / Tọa độ</span>
            </ArcButton>
          )}

          {!isSupervisor &&
            ['DRAFT', 'REJECTED'].includes(alignmentStatus) &&
            onClearMainline &&
            (currentCoords.length > 0 || importedLengthKm > 0) && (
              <HoldToConfirm
                label="Giữ để xóa tuyến"
                confirmedLabel="Đã xóa tuyến"
                icon={<Trash2 className="w-3.5 h-3.5" />}
                tone="danger"
                duration={1000}
                onConfirm={onClearMainline}
              />
            )}

          {!isSupervisor && (
            <span
              className={saveBlocker ? 'inline-flex min-w-0 cursor-not-allowed' : 'inline-flex min-w-0'}
              title={saveBlocker || undefined}
              tabIndex={saveBlocker ? 0 : undefined}
              aria-describedby={saveBlocker ? saveReasonId : undefined}
            >
              <ArcButton
                variant={
                  alignmentStatus === 'CONFIRMED' || alignmentStatus === 'PENDING_APPROVAL'
                    ? 'secondary'
                    : 'primary'
                }
                size="sm"
                loading={commandBusy}
                disabled={commandBusy || !!saveDisabledReason}
                aria-describedby={saveBlocker ? saveReasonId : undefined}
                onClick={onSubmitAlignment}
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {alignmentStatus === 'SUBMITTED'
                    ? 'Đã trình Giám sát'
                    : alignmentStatus === 'PENDING_APPROVAL'
                    ? 'Đã trình duyệt tim tuyến'
                    : alignmentStatus === 'CONFIRMED'
                    ? 'Đã khóa tim tuyến'
                    : 'Lưu bản nháp'}
                </span>
              </ArcButton>
              {saveBlocker && (
                <span id={saveReasonId} className="sr-only">
                  {saveBlocker}
                </span>
              )}
            </span>
          )}

          {isSupervisor && (
            <>
              <ArcButton
                variant={alignmentStatus === 'CONFIRMED' ? 'secondary' : 'primary'}
                size="sm"
                loading={commandBusy}
                disabled={commandBusy || !!confirmDisabledReason}
                title={confirmDisabledReason || 'Xác nhận phiên bản bản nháp đã xem trước'}
                onClick={onLockAlignment}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {alignmentStatus === 'CONFIRMED'
                    ? 'Đã khóa tim tuyến'
                    : 'Xác nhận & Khóa tim tuyến'}
                </span>
              </ArcButton>
              {confirmDisabledReason && alignmentStatus !== 'CONFIRMED' && (
                <p
                  role="status"
                  className="order-last basis-full text-xs text-[var(--rg-text-muted)] break-words"
                >
                  {confirmDisabledReason}
                </p>
              )}
            </>
          )}
          {alignmentActions}
        </div>
        {segmentActions && (
          <div role="group" aria-label="Thao tác phân đoạn" className={actionGroup}>
            {segmentActions}
          </div>
        )}
        <div role="group" aria-label="Tải lại và đối chiếu" className={actionGroup}>
          {recoveryActions}
        </div>
      </div>
    </section>
  )
}
