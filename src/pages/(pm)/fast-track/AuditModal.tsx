import { fastTrackTime, fastTrackTrialLabel } from './defectPresentation'
import React from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { AuditLogItem } from './types'

export interface AuditModalProps {
  projectId: string
  isOpen: boolean
  onClose: () => void
  auditLogs: AuditLogItem[]
}

export const AuditModal: React.FC<AuditModalProps> = ({
  isOpen,
  onClose,
  auditLogs
}) => {
  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Xử lý nhanh' },
        { label: 'Nhật ký kiểm toán chính sách' }
      ]}
      title="Nhật ký kiểm toán thay đổi chính sách"
      subtitle="Lịch sử các thay đổi đã được ghi nhận trong hệ thống"
      backLabel="Quay lại xử lý nhanh"
    >
      <div className="rg-holo-card p-5 space-y-4">
        <div className="space-y-3 text-xs">
          {auditLogs.map((log, idx) => (
            <div key={idx} className="p-3.5 bg-white/[0.04] rounded-xl border border-white/10 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm">{log.title}</span>
                <span className="font-mono text-orange-400/90 text-[11px]">{fastTrackTime(log.time)}</span>
              </div>
              <p className="opacity-85">
                Người thực hiện:{' '}
                <strong>
                  {log.actorDisplay?.trim() ||
                    (log.actorUnavailableReason === 'ACCOUNT_UNAVAILABLE'
                      ? 'Không xác định được tài khoản'
                      : log.actorUnavailableReason === 'DISPLAY_NAME_UNAVAILABLE'
                      ? 'Tài khoản chưa có tên hiển thị'
                      : 'Chưa có thông tin người thực hiện')}
                  {log.actorDisplay?.trim() && log.actorDisplaySemantics === 'CURRENT_ACCOUNT' && (
                    <small className="ml-1 opacity-70">(tên hiện tại)</small>
                  )}
                </strong>
              </p>
              <div className="text-[11px] opacity-75 pt-1">
                {fastTrackTrialLabel(log.provenance) && (
                  <span className="mr-2 font-semibold">{fastTrackTrialLabel(log.provenance)}</span>
                )}{' '}
                {log.note}
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end pt-3 border-t border-white/10">
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
            Đóng
          </ArcButton>
        </div>
      </div>
    </PageModalSlot>
  )
}
