import React from 'react'
import { CheckCheck, FileText, MapPin, Truck, User } from 'lucide-react'
import { ActionButton } from '@/components/arc/action-button/action-button'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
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
  onNavigateHome,
  onNavigateProposals,
  onOpenBatchApprove,
  onExportPdf,
  onOpenDispatch,
}) => {
  const statusBadge =
    status === 'DISPATCHED' ? (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#f97316]/15 text-[#fb923c] border border-[#f97316]/35">
        <Truck className="w-3.5 h-3.5" />
        <span>Đã giao việc</span>
      </span>
    ) : status === 'DRAFT' ? (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[var(--rg-surface-subtle)] text-[var(--rg-text-secondary)] border border-[var(--rg-border)]">
        Bản nháp
      </span>
    ) : status === 'DECIDED' || (stats.total > 0 && stats.approved === stats.total) ? (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/35">
        Đã duyệt {Math.round(stats.percent)}%
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-400 border border-amber-500/35">
        Chờ Giám sát phê duyệt
      </span>
    )

  return (
    <PageHeader
      breadcrumbs={[
        { label: 'Tổng quan', onClick: onNavigateHome },
        { label: 'Gói đề xuất', onClick: onNavigateProposals },
        { label: packageCode },
      ]}
      onBack={onNavigateProposals}
      backLabel="Quay lại danh sách"
      title={packageName}
      subtitle={`${routeDisplay || '—'} · ${chainageDisplay || '—'}`}
      badge={
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton value={packageCode} label={packageCode} variant="outline" />
          {statusBadge}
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
          {isSupervisor && (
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
