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
import { TableCellTitle } from '../../../components/ui/DataTable'
import { PackageExecutionTimes } from './PackageExecutionTimes'
import { proposalStatusLabel } from './proposalLabels'
import { ProposalWorkPackage } from './types'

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
  const approvalRatio = pkg.total_items > 0 ? (pkg.approved_items / pkg.total_items) * 100 : 0
  const openDetail = () => {
    if (onReadPackage) onReadPackage(pkg)
    else navigate(`${basePath}/proposals/${pkg.id}`)
  }

  return (
    <tr>
      <td className="rg-stt-cell">{index}</td>

      {/* Cột tên công việc & metadata lý trình có không gian thở */}
      <td>
        <TableCellTitle
          title={pkg.title}
          onClick={openDetail}
          titleAttr={pkg.title}
          meta={
            <span>
              {pkg.code || 'CHƯA CÓ MÃ'} · {pkg.chainage_display}
              {Number.isFinite(pkg.segments_count) ? ` · ${pkg.segments_count} phân đoạn` : ''}
              {pkg.route_name ? ` · ${pkg.route_name}` : ''}
            </span>
          }
        />
      </td>

      {/* Hạng mục lỗi */}
      <td className="whitespace-nowrap">
        <div className="font-semibold text-xs text-[var(--rg-text)]">{pkg.defect_count} mục</div>
        <div className="text-[11px] text-[var(--rg-text-muted)] mt-0.5">{pkg.defect_summary}</div>
      </td>

      {/* Thời gian thi công */}
      <td>
        <PackageExecutionTimes projectId={pkg.route_id} packageId={pkg.id} />
      </td>

      {/* Người lập / Ngày trình */}
      <td className="whitespace-nowrap">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-[#f97316]/15 border border-[#f97316]/35 text-[#f97316] flex items-center justify-center font-bold text-[10px] shrink-0">
            {pkg.created_by_initials}
          </div>
          <div className="min-w-0">
            <div className="font-medium text-[var(--rg-text)] text-xs truncate max-w-[120px]">
              {pkg.created_by_name}
            </div>
            <div className="text-[11px] text-[var(--rg-text-muted)] font-mono">
              {pkg.created_at}
            </div>
          </div>
        </div>
      </td>

      {/* Trạng thái */}
      <td className="whitespace-nowrap">
        {pkg.status === 'SUBMITTED' && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/35">
            <Clock3 className="w-3 h-3" />
            <span>{proposalStatusLabel(pkg.status_label)}</span>
          </span>
        )}
        {pkg.status === 'DECIDED' && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/35">
            <CheckCircle2 className="w-3 h-3" />
            <span>{proposalStatusLabel(pkg.status_label)}</span>
          </span>
        )}
        {pkg.status === 'DISPATCHED' && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-[#f97316]/15 text-[#fb923c] border border-[#f97316]/35">
            <Truck className="w-3 h-3" />
            <span>{proposalStatusLabel(pkg.status_label)}</span>
          </span>
        )}
        {['READY_TO_ASSIGN', 'UNPROPOSED', 'DRAFT'].includes(pkg.status) && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-[var(--rg-surface-subtle)] text-[var(--rg-text-secondary)] border border-[var(--rg-border)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--rg-text-muted)]" />
            <span>{proposalStatusLabel(pkg.status_label)}</span>
          </span>
        )}
      </td>

      {/* Quyết định phê duyệt */}
      <td>
        <div className="flex flex-col gap-1.5 min-w-[130px]">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="font-mono font-semibold text-[var(--rg-text)]">
              {pkg.approved_items}/{pkg.total_items} đã duyệt
            </span>
            <span className="font-mono text-[11px] text-[#f97316] font-bold">
              {Math.round(approvalRatio)}%
            </span>
          </div>
          <div className="w-full h-1.5 bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#f97316] to-[#fb923c] rg-bar-fill"
              style={{ width: `${approvalRatio}%` }}
            />
          </div>
        </div>
      </td>

      {/* Thao tác (UIArc buttons) */}
      <td className="text-right whitespace-nowrap">
        <div className="inline-flex items-center justify-end gap-1.5">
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
