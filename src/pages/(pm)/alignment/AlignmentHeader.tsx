import React, { useId } from 'react'
import { Building2, Lock, Send, Trash2, Upload, Verified, AlertCircle } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { HoldToConfirm } from '@/components/arc/hold-to-confirm/hold-to-confirm'
import { AssignedProjectOption } from './types'

const controlSize =
  'inline-flex h-8 min-w-0 max-w-full items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer'
export const alignmentControl = `${controlSize} border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--foreground)] hover:border-[var(--accent)] hover:bg-[var(--hover-bg)]`
export const alignmentPrimary = `${controlSize} border-transparent [background:var(--cta-bg)] text-[var(--cta-fg)] hover:[background:var(--cta-hover-bg)]`
const actionGroup = 'flex min-w-0 flex-wrap items-center gap-1.5 empty:hidden'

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
  basePath: _basePath,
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
  const saveReasonId = useId()
  const saveBlocker =
    saveDisabledReason || (commandBusy ? 'Đang lưu hoặc đọc lại hồ sơ; vui lòng chờ.' : '')
  const displayTotalKm =
    totalProjectLengthKm !== undefined ? totalProjectLengthKm : importedLengthKm
  const displayedMeters = (km: number) =>
    Math.round((km >= 1 ? Number(km.toFixed(2)) : km) * 1000)
  const showMainlineLength =
    displayedMeters(displayTotalKm) !== displayedMeters(importedLengthKm)

  const uniqueNotices = [...new Set(
    [
      loading ? 'Đang tải hồ sơ tuyến...' : '',
      isSupervisor && confirmDisabledReason && alignmentStatus !== 'CONFIRMED' ? confirmDisabledReason : '',
      ...notices,
    ].filter((n): n is string => Boolean(n && typeof n === 'string' && n.trim())),
  )]

  return (
    <section className="rg-holo-surface px-4 py-3 flex flex-col gap-2">
      {/* Row 1: Title + Status Badge + Project Selector + Length KPIs + Compact Notices */}
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h1 className="text-base sm:text-lg font-bold font-display text-[var(--foreground)] tracking-tight">
            Quản lý hình học tuyến &amp; phân đoạn
          </h1>

          {!serverDraftStatus &&
          alignmentStatus !== 'CONFIRMED' &&
          displayTotalKm <= 0 &&
          (!currentCoords || currentCoords.length === 0) ? (
            <span className="inline-flex items-center gap-1.5 rg-badge-neutral px-2.5 py-0.5 rounded-full border font-semibold text-[11px]">
              Chưa có tim tuyến
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {alignmentStatus === 'REJECTED' && (
                <span className="inline-flex items-center gap-1 rg-badge-danger px-2.5 py-0.5 rounded-full border font-semibold text-[11px]">
                  Đã từ chối — cần sửa &amp; trình lại
                </span>
              )}
              {alignmentStatus === 'SUBMITTED' && (
                <span className="inline-flex items-center gap-1 rg-badge-accent px-2.5 py-0.5 rounded-full border font-semibold text-[11px]">
                  Đã trình — chờ Giám sát xác nhận
                </span>
              )}
              {alignmentStatus === 'DRAFT' && serverDraftStatus === 'DRAFT' && (
                <span className="inline-flex items-center gap-1.5 rg-badge-warning px-2.5 py-0.5 rounded-full border font-semibold text-[11px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  Bản nháp
                </span>
              )}
              {alignmentStatus === 'PENDING_APPROVAL' && (
                <span className="inline-flex items-center gap-1.5 rg-badge-accent px-2.5 py-0.5 rounded-full border font-semibold text-[11px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                  Chờ duyệt
                </span>
              )}
              {alignmentStatus === 'CONFIRMED' && (
                <span className="inline-flex items-center gap-1.5 rg-badge-success px-2.5 py-0.5 rounded-full border font-bold text-[11px]">
                  <Verified className="w-3.5 h-3.5" />
                  Đã duyệt
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex h-8 min-w-0 max-w-full items-center gap-1.5 bg-[var(--surface-subtle)] border border-[var(--border)] px-2.5 rounded-lg">
            <Building2 className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" />
            <span className="sr-only">Dự án phụ trách</span>
            <select
              aria-label="Chọn dự án phụ trách"
              value={selectedProjectId}
              onChange={(e) => onSwitchProject(e.target.value)}
              className="h-full min-w-0 max-w-[230px] text-xs font-bold text-[var(--foreground)] bg-transparent outline-none cursor-pointer"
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
          </label>

          {displayTotalKm > 0 ? (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-mono font-bold text-[var(--accent-ink)] bg-[var(--accent-subtle)] border border-[var(--accent-border)] px-2.5 py-1 rounded-lg">
                Tổng L ={' '}
                {displayTotalKm >= 1
                  ? `${displayTotalKm.toFixed(2)} km`
                  : `${Math.round(displayTotalKm * 1000)} m`}
              </span>
              {showMainlineLength && (
                <span className="text-xs font-mono text-[var(--text-secondary)] bg-[var(--surface-subtle)] border border-[var(--border)] px-2.5 py-1 rounded-lg">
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
            <span className="text-xs font-semibold rg-badge-danger border px-2.5 py-1 rounded-lg">
              {serverDraftStatus ? 'Chưa có chiều dài đã xác nhận' : 'Chưa có dữ liệu chiều dài'}
            </span>
          )}
        </div>
      </div>

      {/* Row 2: Unified Single Command Bar (Route select + Workflows + Segment Actions + Recovery) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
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
            )}
            {alignmentActions}
          </div>
          {segmentActions && (
            <div role="group" aria-label="Thao tác phân đoạn" className={actionGroup}>
              {segmentActions}
            </div>
          )}
        </div>

        <div role="group" aria-label="Tải lại và đối chiếu" className={`${actionGroup} ml-auto`}>
          {recoveryActions}
        </div>
      </div>

      {/* Collapsible single-line notice summary so alerts never push the map below the fold */}
      {uniqueNotices.length > 0 && (
        <details className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs">
          <summary
            role="status"
            className="flex cursor-pointer items-center justify-between gap-2 font-medium text-[var(--text-secondary)] select-none"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" />
              <span className="truncate">{uniqueNotices[0]}</span>
            </span>
            {uniqueNotices.length > 1 && (
              <span className="shrink-0 rounded-full bg-[var(--accent-subtle)] text-[var(--accent-ink)] px-2 py-0.5 text-[10px] font-bold">
                +{uniqueNotices.length - 1} ghi chú
              </span>
            )}
          </summary>
          {uniqueNotices.length > 1 && (
            <div className="mt-1.5 space-y-1 border-t border-[var(--border-subtle)] pt-1.5 text-[11px] text-[var(--text-secondary)]">
              {uniqueNotices.map((notice) => (
                <p key={notice} role="status" className="break-words">
                  {notice}
                </p>
              ))}
            </div>
          )}
        </details>
      )}
    </section>
  )
}
