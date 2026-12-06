import React from 'react'
import { PasswordRules } from './types'
import { Button } from '@/components/arc/button/button'
import { RgPasswordField } from '../../../components/ui/BasicFormControls'
import { ArrowRight, CheckCircle2, Circle, ShieldCheck } from 'lucide-react'

export interface ForcePasswordFormProps {
  tempPassword: string
  setTempPassword: (val: string) => void
  showTempPassword: boolean
  setShowTempPassword: (val: boolean) => void
  newPassword: string
  setNewPassword: (val: string) => void
  showNewPassword: boolean
  setShowNewPassword: (val: boolean) => void
  confirmPassword: string
  setConfirmPassword: (val: string) => void
  showConfirmPassword: boolean
  setShowConfirmPassword: (val: boolean) => void
  rules: PasswordRules
  rulesPassedCount: number
  allRulesPassed: boolean
  isConfirmMatched: boolean
  isConfirmMismatched: boolean
  isSubmitting?: boolean
  isForceSuccess: boolean
  onSubmit: (e: React.FormEvent) => void
}

export const ForcePasswordForm: React.FC<ForcePasswordFormProps> = ({
  tempPassword,
  setTempPassword,
  showTempPassword: _showTempPassword,
  setShowTempPassword: _setShowTempPassword,
  newPassword,
  setNewPassword,
  showNewPassword: _showNewPassword,
  setShowNewPassword: _setShowNewPassword,
  confirmPassword,
  setConfirmPassword,
  showConfirmPassword: _showConfirmPassword,
  setShowConfirmPassword: _setShowConfirmPassword,
  rules,
  rulesPassedCount,
  allRulesPassed,
  isConfirmMatched,
  isConfirmMismatched,
  isForceSuccess,
  isSubmitting = false,
  onSubmit,
}) => {
  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-[var(--rg-text)]">Thiết lập mật khẩu mới</h2>
        <p className="text-xs sm:text-sm text-[var(--rg-text-secondary)] mt-1 leading-relaxed">
          Bảo vệ tài khoản trước khi truy cập dữ liệu đường bộ
        </p>
      </div>

      <div className="p-3.5 rounded-xl bg-[var(--rg-brand-soft)] border border-[var(--rg-border-strong)] text-[var(--rg-text)] text-xs leading-relaxed flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-[#f97316] shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold">Yêu cầu bảo mật:</span> Đây là lần đầu bạn đăng nhập bằng mật khẩu tạm. Vui lòng thiết lập mật khẩu mới trước khi tiếp tục.
        </div>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <RgPasswordField
          label="Mật khẩu hiện tại (Mật khẩu tạm)"
          required
          value={tempPassword}
          onValueChange={setTempPassword}
          placeholder="Nhập mật khẩu tạm đã được cấp"
          autoComplete="current-password"
        />

        <RgPasswordField
          label="Mật khẩu mới"
          required
          value={newPassword}
          onValueChange={setNewPassword}
          placeholder="Tối thiểu 8 ký tự, chữ hoa, số & ký tự đặc biệt"
          autoComplete="new-password"
        />

        <RgPasswordField
          label="Xác nhận mật khẩu mới"
          required
          value={confirmPassword}
          onValueChange={setConfirmPassword}
          placeholder="Nhập lại mật khẩu mới vừa đặt"
          autoComplete="new-password"
          error={isConfirmMismatched ? 'Mật khẩu xác nhận không trùng khớp' : undefined}
        />

        <div className="bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--rg-text-secondary)]">Tiêu chuẩn độ an toàn</span>
            <span className={`text-[11px] font-mono font-semibold ${allRulesPassed ? 'text-emerald-400' : 'text-[var(--rg-text-muted)]'}`}>
              {rulesPassedCount}/4 điều kiện
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {[
              { ok: rules.length, label: 'Ít nhất 8 ký tự' },
              { ok: rules.case, label: 'Chữ hoa & chữ thường' },
              { ok: rules.number, label: 'Ít nhất 1 chữ số' },
              { ok: rules.special, label: 'Ký tự đặc biệt (!@#$)' },
            ].map((item) => (
              <div key={item.label} className={`flex items-center gap-1.5 ${item.ok ? 'text-emerald-400 font-semibold' : 'text-[var(--rg-text-muted)]'}`}>
                {item.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <Circle className="w-3.5 h-3.5 shrink-0" />}
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-2">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={isSubmitting}
            disabled={!allRulesPassed || !isConfirmMatched || isForceSuccess}
            className="w-full"
          >
            {isForceSuccess ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Đã đổi thành công! Đang chuyển hướng...</span>
              </>
            ) : (
              <>
                <span>Cập nhật &amp; Vào hệ thống</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </Button>
        </div>
      </form>
    </section>
  )
}

export default ForcePasswordForm
