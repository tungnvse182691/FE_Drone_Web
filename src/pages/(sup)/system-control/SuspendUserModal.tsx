import { personnelBlocks } from '../../../api/services/personnelScreen'
import React from 'react'
import { AlertOctagon, Lock } from 'lucide-react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { SystemUserAccount } from '../../../types/domain'

export interface SuspendUserModalProps {
  action?: 'ACTIVE' | 'SUSPENDED'
  busy?: boolean
  pending?: boolean
  onCancel?: () => void
  conflict?: boolean
  compared?: boolean
  rejected?: boolean
  error?: string
  blockedReason?: string

  showSuspendModal: boolean
  setShowSuspendModal: (show: boolean) => void
  userToSuspend: SystemUserAccount | null
  suspendReason?: string
  setSuspendReason?: (val: string) => void
  handleConfirmSuspend: () => void
}

export const SuspendUserModal: React.FC<SuspendUserModalProps> = ({
  showSuspendModal,
  onCancel,
  action = 'SUSPENDED', busy = false, pending = false, conflict = false, compared = false, rejected = false, error = '',
  blockedReason = personnelBlocks.account,
  setShowSuspendModal,
  userToSuspend,
  suspendReason = '',
  setSuspendReason,
  handleConfirmSuspend,
}) => {
  const titleText = action === 'ACTIVE' ? 'Khôi phục tài khoản nhân sự' : 'Đình chỉ tài khoản nhân sự'

  return (
    <PageModalSlot
      isOpen={showSuspendModal && !!userToSuspend}
      onClose={onCancel || (() => setShowSuspendModal(false))}
      breadcrumbs={[
        { label: 'Nhân sự & Phân quyền' },
        { label: titleText }
      ]}
      title={titleText}
      subtitle={userToSuspend ? `${userToSuspend.full_name} (${userToSuspend.email})` : undefined}
      backLabel="Quay lại danh sách nhân sự"
    >
      {userToSuspend && (
      <div className="rg-holo-card p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
          <AlertOctagon className="w-5 h-5" />
          <span>{titleText}</span>
        </div>

        <div className="text-xs space-y-3">
          <p role="status" className="text-amber-300">{error || blockedReason}</p>
          <p className="opacity-85">
            Bạn đang chuẩn bị {action === 'ACTIVE' ? 'khôi phục' : 'đình chỉ'} quyền truy cập của{' '}
            <strong>{userToSuspend.full_name}</strong> ({userToSuspend.email}).
          </p>

          <div className="p-3 bg-white/[0.04] border border-white/10 rounded-xl flex items-center justify-between text-xs">
            <span className="opacity-70">Vai trò tài khoản:</span>
            <span className="font-bold px-2.5 py-0.5 bg-white/10 rounded-md">
              {userToSuspend.role}
            </span>
          </div>

          <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 space-y-1">
            <div className="font-bold flex items-center gap-1.5 text-rose-400">
              <Lock className="w-4 h-4" />
              {action === 'ACTIVE' ? 'Khôi phục trạng thái tài khoản (API-239):' : 'Quy trình thu hồi token trên CSDL Backend (API-239):'}
            </div>
            <p className="text-[11px] leading-relaxed">
              {action === 'ACTIVE' ? 'Trạng thái sẽ chuyển thành ACTIVE. Tài khoản cần đăng nhập lại; lịch sử và phân công dự án được giữ nguyên.' : 'Trạng thái sẽ chuyển thành SUSPENDED trên Backend. Các phiên làm việc bị thu hồi; lịch sử thao tác và phân công được giữ nguyên.'}
            </p>
          </div>

          {/* Lý do đình chỉ */}
          <div className="space-y-1.5">
            <label className="font-semibold block">
              Lý do {action === 'ACTIVE' ? 'khôi phục' : 'đình chỉ'} tài khoản:
            </label>
            <textarea
              disabled={busy || pending}
              rows={2}
              value={suspendReason}
              onChange={(e) => setSuspendReason?.(e.target.value)}
              placeholder={action === 'ACTIVE' ? 'Nhập lý do khôi phục tài khoản...' : 'Nhập lý do đình chỉ tài khoản...'}
              className="rg-input w-full px-3 py-2 rounded-lg text-xs resize-none"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
          <ArcButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={onCancel || (() => setShowSuspendModal(false))}
          >
            {compared ? 'Bỏ ý định cũ và đóng' : 'Hủy bỏ'}
          </ArcButton>
          <ArcButton
            type="button"
            variant="danger"
            size="sm"
            loading={busy}
            disabled={!!blockedReason}
            title={blockedReason}
            onClick={handleConfirmSuspend}
          >
            {conflict ? compared ? 'Dùng snapshot mới' : 'Đọc snapshot để đối chiếu' : rejected ? 'Sửa yêu cầu đã từ chối' : pending ? 'Thử lại đúng yêu cầu' : action === 'ACTIVE' ? 'Xác nhận khôi phục tài khoản' : 'Xác nhận đình chỉ tài khoản'}
          </ArcButton>
        </div>
      </div>
      )}
    </PageModalSlot>
  )
}
