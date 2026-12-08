import React from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle2,
  Clock3,
  Eye,
  Send,
  ShieldCheck,
  Trash2,
  Truck,
  UserCheck,
} from 'lucide-react'
import { ActionButton } from '@/components/arc/action-button/action-button'
import { Button as ArcButton } from '@/components/arc/button/button'
import { ConfirmMorph } from '@/components/arc/confirm-morph/confirm-morph'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { proposalStatusLabel } from './proposalLabels'
import { ProposalWorkPackage } from './types'

const GENERATED_TITLES = new Set([
  'Hồ sơ sửa chữa xử lý nhanh',
  'Hồ sơ sửa chữa thông thường',
  'Hồ sơ sửa chữa Fast Track',
  'Hồ sơ sửa chữa Normal',
])

function resolvePackageDisplay(pkg: ProposalWorkPackage) {
  const isFastTrack =
    pkg.status_label.startsWith('Fast Track') ||
    /xử lý nhanh|fast\s*track/i.test(pkg.title)
  const displayTitle = GENERATED_TITLES.has(pkg.title.trim())
    ? 'Hồ sơ sửa chữa'
    : pkg.title
  return {
    displayTitle,
    modeTag: isFastTrack ? 'Nhanh' : 'Chậm',
    isFastTrack,
  }
}

export interface ProposalTableRowProps {
  index: number
  onReadPackage?: (pkg: ProposalWorkPackage) => void
  pkg: ProposalWorkPackage
  basePath: string
  isSupervisor: boolean
  isPM: boolean
  onSubmitDraft: (id: string, code: string) => void
  onDeleteDraft: (id: string, code: string) => void
  onQuickApprove: (id: string, code: string) => void
  showToast: (msg: string) => void
}

export const ProposalTableRow: React.FC<ProposalTableRowProps> = ({
  index,
  pkg,
  onReadPackage,
  basePath,
  isSupervisor,
  isPM,
  onSubmitDraft,
  onDeleteDraft,
  onQuickApprove,
  showToast,
}) => {
  const navigate = useNavigate()
  const totalItems = pkg.total_items ?? 0
  const approvedItems = pkg.approved_items ?? 0
  const approvalRatio = totalItems > 0 ? (approvedItems / totalItems) * 100 : 0
  const openDetail = () => {
    if (onReadPackage) onReadPackage(pkg)
    else navigate(`${basePath}/proposals/${pkg.id}`)
  }
  const { displayTitle, modeTag, isFastTrack } = resolvePackageDisplay(pkg)

  return (
    <tr>
      <td className="rg-stt-cell">{index}</td>

      {/* Gói sửa chữa: Tên + Tag Nhanh/Chậm + Mã gói (nếu có), không nhồi metadata dài */}
      <td className="min-w-0 max-w-[260px]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={openDetail}
            title={pkg.title}
            className="text-left font-semibold text-[13px] text-[var(--foreground)] hover:text-[var(--accent-ink)] truncate cursor-pointer"
          >
            {displayTitle}
          </button>
          <span
            className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
              isFastTrack ? 'rg-badge-accent' : 'rg-badge-neutral'
            }`}
          >
            {modeTag}
          </span>
        </div>
        {pkg.code && (
          <div className="font-mono text-[11px] text-[var(--text-muted)] truncate mt-0.5" title={pkg.code}>
            {pkg.code}
          </div>
        )}
      </td>

      {/* Người lập / Ngày trình (ưu tiên 1 dòng, ellipsis) */}
      <td className="min-w-0 max-w-[180px]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-full bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-ink)] flex items-center justify-center font-bold text-[10px] shrink-0">
            {pkg.created_by_initials || '•'}
          </div>
          <div className="min-w-0">
            <div className="font-medium text-[var(--foreground)] text-xs truncate" title={pkg.created_by_name}>
              {pkg.created_by_name}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] font-mono whitespace-nowrap tabular-nums">
              {pkg.created_at}
            </div>
          </div>
        </div>
      </td>

      {/* Trạng thái */}
      <td className="whitespace-nowrap">
        {pkg.status === 'SUBMITTED' && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border rg-badge-warn">
            <Clock3 className="w-3 h-3 shrink-0" />
            <span>{proposalStatusLabel(pkg.status_label)}</span>
          </span>
        )}
        {pkg.status === 'DECIDED' && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border rg-badge-success">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span>{proposalStatusLabel(pkg.status_label)}</span>
          </span>
        )}
        {pkg.status === 'DISPATCHED' && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border rg-badge-accent">
            <Truck className="w-3 h-3 shrink-0" />
            <span>{proposalStatusLabel(pkg.status_label)}</span>
          </span>
        )}
        {['READY_TO_ASSIGN', 'UNPROPOSED', 'DRAFT'].includes(pkg.status) && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border rg-badge-neutral">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-muted)]" />
            <span>{proposalStatusLabel(pkg.status_label)}</span>
          </span>
        )}
      </td>

      {/* Quyết định phê duyệt */}
      <td className="whitespace-nowrap">
        <div className="flex flex-col gap-1 min-w-[110px] max-w-[140px]">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="font-mono font-semibold text-[var(--foreground)] tabular-nums">
              {pkg.approved_items}/{pkg.total_items}
            </span>
            <span className="font-mono text-[11px] text-[var(--accent-ink)] font-semibold tabular-nums">
              {Math.round(approvalRatio)}%
            </span>
          </div>
          <div className="w-full h-1.5 bg-[var(--surface-subtle)] border border-[var(--border)] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent)] rg-bar-fill"
              style={{ width: `${approvalRatio}%` }}
            />
          </div>
        </div>
      </td>

      {/* Thao tác (UIArc buttons) */}
      <td className="text-right whitespace-nowrap">
        <div className="flex items-center justify-end gap-1.5">
          {pkg.code && (
            <CopyButton
              value={pkg.code}
              label={`Sao chép mã ${pkg.code}`}
              iconOnly
              variant="plain"
              onCopied={() => showToast(`Đã sao chép mã gói ${pkg.code}`)}
            />
          )}

          {isSupervisor && pkg.status === 'SUBMITTED' && (
            <ActionButton
              label="Duyệt"
              pendingLabel="Đang duyệt"
              successLabel="Đã duyệt"
              onAction={async () => {
                await Promise.resolve(onQuickApprove(pkg.id, pkg.code))
              }}
            />
          )}

          {isSupervisor && pkg.status === 'DECIDED' && (
            <ArcButton variant="secondary" size="sm" onClick={openDetail}>
              <UserCheck className="w-3.5 h-3.5" />
              <span>Theo dõi</span>
            </ArcButton>
          )}

          {isPM && pkg.status === 'DRAFT' && (
            <>
              <ActionButton
                label="Trình duyệt"
                pendingLabel="Đang gửi"
                successLabel="Đã gửi"
                onAction={async () => {
                  await Promise.resolve(onSubmitDraft(pkg.id, pkg.code))
                }}
              />
              <ConfirmMorph
                label="Xóa"
                icon={<Trash2 className="w-3.5 h-3.5" />}
                prompt="Xác nhận xóa?"
                confirmLabel="Xóa"
                cancelLabel="Hủy"
                tone="danger"
                onConfirm={() => onDeleteDraft(pkg.id, pkg.code)}
              />
            </>
          )}

          {isPM && pkg.status_label.startsWith('Normal: đã duyệt') && (
            <ArcButton
              variant="secondary"
              size="sm"
              onClick={() =>
                navigate(
                  `/pm/repair-batches/assign?${new URLSearchParams({
                    projectId: pkg.route_id,
                    packageId: pkg.id,
                  })}`,
                )
              }
            >
              <Send className="w-3.5 h-3.5 text-[#f97316]" />
              <span>Giao việc</span>
            </ArcButton>
          )}

          <ArcButton variant="primary" size="sm" onClick={openDetail}>
            {isSupervisor ? <ShieldCheck className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{isSupervisor ? 'Thẩm định' : 'Xem hồ sơ'}</span>
          </ArcButton>
        </div>
      </td>
    </tr>
  )
}
