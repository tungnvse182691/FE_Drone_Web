import React, { useState } from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { RgInput, StickyFormFooter } from '../../../components/ui/FormControls'
import { Icon } from '../../../components/ui/Icon'
import { SystemUserAccount } from '../../../types/domain'

export interface ResetPasswordModalProps {
  blockedReason?: string

  isOpen: boolean
  user: SystemUserAccount | null
  onClose: () => void
  onConfirm: (userId: string, tempPassword: string) => Promise<void>
}

export const ResetPasswordModal: React.FC<ResetPasswordModalProps> = ({
  isOpen,
  blockedReason = '',
  user,
  onClose,
  onConfirm
}) => {
  const [tempPassword, setTempPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)

  const handleGenerateRandom = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$%'
    let res = 'RG@'
    for (let i = 0; i < 6; i++) {
      res += chars.charAt(Math.floor(Math.random() * chars.length))
    }
    setTempPassword(res)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || blockedReason || !tempPassword.trim()) return

    try {
      setIsSubmitting(true)
      await onConfirm(user.id, tempPassword.trim())
      setIsSuccess(true)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleClose = () => {
    if (isSubmitting) return
    setIsSuccess(false)
    setTempPassword('')
    onClose()
  }

  return (
    <PageModalSlot
      isOpen={isOpen && !!user}
      onClose={handleClose}
      breadcrumbs={[
        { label: 'Nhân sự & Phân quyền' },
        { label: 'Đặt lại mật khẩu' }
      ]}
      title="Đặt lại mật khẩu nhân sự"
      subtitle={user ? `${user.full_name} · ${user.email}` : undefined}
      backLabel="Quay lại danh sách nhân sự"
    >
      {user && (
      <div className="rg-holo-card max-w-xl w-full overflow-hidden flex flex-col">
        {/* BODY */}
        {isSuccess ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto">
              <Icon name="check_circle" size={28} />
            </div>
            <div>
              <h4 className="text-sm font-bold">
                Đặt lại mật khẩu thành công!
              </h4>
              <p className="text-xs opacity-80 mt-1 leading-relaxed">
                Đã cấp mật khẩu tạm và kích hoạt cờ buộc đổi mật khẩu{' '}
                <code className="text-orange-400 font-mono bg-orange-500/10 px-1.5 py-0.5 rounded font-bold">
                  must_change_password: true
                </code>{' '}
                cho nhân sự <strong>{user.full_name}</strong>.
              </p>
            </div>

            <div className="p-3.5 bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl text-left space-y-2">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">
                Mật khẩu tạm thời cấp cho nhân sự:
              </span>
              <div className="flex items-center justify-between gap-2 bg-[var(--surface-raised)] px-3 py-2 rounded-lg border border-[var(--border)] font-mono text-sm font-bold text-[var(--foreground)]">
                <span>{tempPassword}</span>
                <CopyButton value={tempPassword} label="Sao chép" />
              </div>
              <p className="text-[10px] text-[var(--text-muted)] italic">
                Hãy gửi mật khẩu này qua kênh nội bộ an toàn. Người dùng bắt buộc phải đổi mật khẩu ngay ở lần đăng nhập tiếp theo.
              </p>
            </div>

            <div className="pt-2">
              <ArcButton type="button" onClick={handleClose} className="w-full">
                Đã hoàn tất
              </ArcButton>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {blockedReason && <p role="status" className="text-xs text-[var(--danger)]">{blockedReason}</p>}
            {/* THÔNG TIN NHÂN SỰ */}
            <div className="p-3.5 bg-[var(--surface-muted)] rounded-xl border border-[var(--border)] text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-[var(--foreground)]">{user.full_name}</span>
                <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--surface-raised)] border border-[var(--border)] font-medium text-[var(--foreground)]">
                  {user.role_label}
                </span>
              </div>
              <div className="text-[var(--text-secondary)] text-[11px] flex items-center gap-1 font-mono">
                <Icon name="mail" size={14} />
                <span>{user.email}</span>
              </div>
            </div>

            {/* NHẬP / TẠO MẬT KHẨU TẠM THỜI */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--foreground)]">
                  Mật khẩu tạm thời an toàn: <span className="text-[var(--danger)]">*</span>
                </span>
                <ArcButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleGenerateRandom}
                  className="text-[11px] h-7 gap-1 text-[var(--accent-ink)]"
                >
                  <Icon name="autorenew" size={13} />
                  <span>Tạo ngẫu nhiên</span>
                </ArcButton>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <RgInput
                    required
                    value={tempPassword}
                    onValueChange={setTempPassword}
                    aria-label="Mật khẩu tạm thời an toàn"
                    className="font-mono"
                    disabled={isSubmitting}
                  />
                </div>
                {tempPassword && <CopyButton value={tempPassword} label="Chép" />}
              </div>
              <p className="text-[10px] text-[var(--text-muted)]">
                Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và ký tự đặc biệt.
              </p>
            </div>

            <StickyFormFooter>
              <ArcButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleClose}
                disabled={isSubmitting}
              >
                Hủy bỏ
              </ArcButton>
              <ArcButton
                type="submit"
                size="sm"
                loading={isSubmitting}
                disabled={!!blockedReason || isSubmitting || !tempPassword.trim()}
                className="gap-1.5"
              >
                <Icon name="lock_reset" size={16} />
                <span>{isSubmitting ? 'Đang cấp mật khẩu...' : 'Xác nhận đặt lại (CN10)'}</span>
              </ArcButton>
            </StickyFormFooter>
          </form>
        )}
      </div>
      )}
    </PageModalSlot>
  )
}
