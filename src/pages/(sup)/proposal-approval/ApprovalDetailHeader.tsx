import React from 'react'
import { CheckCheck, FileText, MapPin, Truck, User } from 'lucide-react'
import { ActionButton } from '@/components/arc/action-button/action-button'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { shortDisplayCode } from '../../../utils/shortDisplayCodes'
import { proposalStatusLabel } from '../../(pm)/repair-proposals/proposalLabels'
import { PageHeader } from '../../../components/ui/PageHeader'

export interface ApprovalDetailHeaderProps {
  packageCode: string
  packageName: string
  basePath: string
  stats: {
    total: number
    approved: number
    evidence: number
    reconsider: number
    rejected: number
    pending: number
    percent: number
    approvedArea: number
    totalProposedArea: number
  }
  isSupervisor: boolean
  routeDisplay?: string
  chainageDisplay?: string
  createdByName?: string
  createdAt?: string
  status?: string
  statusLabel: string
  onNavigateHome: () => void
  onNavigateProposals: () => void
  onOpenBatchApprove: () => void
  onExportPdf: () => void | Promise<void>
  onOpenDispatch: () => void
}

export const ApprovalDetailHeader: React.FC<ApprovalDetailHeaderProps> = ({
  packageCode,
  packageName,
  stats,
  isSupervisor,
  routeDisplay,
  chainageDisplay,
  createdByName,
  createdAt,
  status,
  statusLabel,
  onNavigateProposals,
  onOpenBatchApprove,
  onExportPdf,
  onOpenDispatch,
}) => {
  return (
    <PageHeader
      onBack={onNavigateProposals}
      backLabel="Quay lại danh sách"
      backInBreadcrumb
      title={packageName}
      subtitle={`${routeDisplay || '—'} · ${chainageDisplay || '—'}`}
      badge={
        <div className="flex flex-wrap items-center gap-2">
          {packageCode && <CopyButton value={packageCode} label={shortDisplayCode(packageCode, 'PKG')} variant="outline" />}
          {statusLabel && <span className="rg-badge">{proposalStatusLabel(statusLabel)}</span>}
        </div>
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {!isSupervisor && (
            <ActionButton
              label="Xuất hồ sơ gói (PDF)"
              pendingLabel="Đang xuất PDF"
              successLabel="Đã tải PDF"
              onAction={async () => {
                await Promise.resolve(onExportPdf())
              }}
            />
          )}
          {isSupervisor && stats.pending > 0 && (
            <ArcButton variant="primary" size="sm" onClick={onOpenBatchApprove}>
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Duyệt nhanh tất cả mục</span>
            </ArcButton>
          )}
          {!isSupervisor && (
            <ArcButton variant="primary" size="sm" onClick={onOpenDispatch}>
              <Truck className="w-3.5 h-3.5" />
              <span>
                {status === 'DISPATCHED'
                  ? 'Đã giao việc (Xem / Điều chỉnh)'
                  : 'Giao việc cho đội thi công'}
              </span>
            </ArcButton>
          )}
        </div>
      }
      filters={
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--rg-text-secondary)]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-mono text-[#f97316]">
              <MapPin className="w-3.5 h-3.5" />
              {chainageDisplay || '—'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[var(--rg-text-muted)]" />
              Lập bởi: <strong className="text-[var(--rg-text)]">{createdByName || '—'}</strong> ·{' '}
              {createdAt || '—'}
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[var(--rg-text-muted)]">
            <FileText className="w-3.5 h-3.5 text-[#f97316]" />
            <span>
              Giám sát duyệt hạng mục · PM điều phối thi công sau khi đạt{' '}
              <strong className="text-emerald-400">ĐÃ DUYỆT</strong>
            </span>
          </span>
        </div>
      }
    />
  )
}
