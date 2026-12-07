import React from 'react'
import {
  Sparkles,
  CheckCircle2,
  Circle,
  ArrowRight
} from 'lucide-react'
import { PasswordRules, PasswordStrength } from './types'
import { Button } from '@/components/arc/button/button'
import { ConfirmMorph } from '@/components/arc/confirm-morph/confirm-morph'
import { RgCheckbox, RgInput, RgPasswordField } from '../../../components/ui/BasicFormControls'

export interface AcceptFormProps {
  fullName?: string
  setFullName?: (val: string) => void
  password: string
  setPassword: (val: string) => void
  showPassword: boolean
  setShowPassword: (val: boolean) => void
  confirmPassword: string
  setConfirmPassword: (val: string) => void
  showConfirmPassword: boolean
  setShowConfirmPassword: (val: boolean) => void
  agreementChecked: boolean
  setAgreementChecked: (val: boolean) => void
  isSubmitting: boolean
  isFormValid: boolean
  isMatched: boolean
  rules: PasswordRules
  strength: PasswordStrength
  onFillStrongPassword: () => void
  onSubmit: (e: React.FormEvent) => void
  onReject: () => void
}

export const AcceptForm: React.FC<AcceptFormProps> = ({
  fullName,
  setFullName,
  password,
  setPassword,
  showPassword: _showPassword,
  setShowPassword: _setShowPassword,
  confirmPassword,
  setConfirmPassword,
  showConfirmPassword: _showConfirmPassword,
  setShowConfirmPassword: _setShowConfirmPassword,
  agreementChecked,
  setAgreementChecked,
  isSubmitting,
  isFormValid,
  isMatched,
  rules,
  strength,
  onFillStrongPassword,
  onSubmit,
  onReject
}) => {
  return (
    <>
      <form onSubmit={onSubmit} className="space-y-4">
        <RgInput
          label="Họ và tên hiển thị trong hệ thống"
          required
          value={fullName || ''}
          onValueChange={(v) => setFullName?.(v)}
          placeholder="Nhập họ và tên đầy đủ của bạn..."
        />

        {/* Field 1: Mật khẩu mới */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={onFillStrongPassword}
              className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-ink)] hover:text-[var(--accent-strong)] font-semibold transition cursor-pointer"
              title="Tự động điền mật khẩu mẫu đạt chuẩn Enterprise"
            >
              <Sparkles className="w-3 h-3" />
              <span>Gợi ý mật khẩu mẫu</span>
            </button>
          </div>
          <RgPasswordField
            label="Thiết lập mật khẩu đăng nhập mới"
            required
            value={password}
            onValueChange={setPassword}
            placeholder="Nhập ít nhất 8 ký tự..."
            autoComplete="new-password"
          />

          {/* Password Strength Meter */}
          {password && (
            <div className="pt-1.5 space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--text-secondary)] flex items-center gap-1 font-medium">
                  Mức độ: <strong className={strength.color}>{strength.label}</strong>
                </span>
                <span className="text-[var(--text-muted)] font-mono text-[10px]">
                  Yêu cầu: Khá mạnh
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 h-1.5">
                {[1, 2, 3, 4].map((step) => (
                  <div
                    key={step}
                    className={`h-full rounded-full transition-all duration-300 ${
                      step <= strength.score ? strength.barColor : 'bg-[var(--border)]'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Rules Check list */}
          <div className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
            <div className={`flex items-center gap-1.5 ${rules.length ? 'text-[var(--success)] font-semibold' : 'text-[var(--text-muted)]'}`}>
              {rules.length ? <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)]" /> : <Circle className="w-3.5 h-3.5" />}
              <span>Tối thiểu 8 ký tự</span>
            </div>
            <div className={`flex items-center gap-1.5 ${rules.case ? 'text-[var(--success)] font-semibold' : 'text-[var(--text-muted)]'}`}>
              {rules.case ? <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)]" /> : <Circle className="w-3.5 h-3.5" />}
              <span>Chữ hoa &amp; thường</span>
            </div>
            <div className={`flex items-center gap-1.5 ${rules.special ? 'text-[var(--success)] font-semibold' : 'text-[var(--text-muted)]'}`}>
              {rules.special ? <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)]" /> : <Circle className="w-3.5 h-3.5" />}
              <span>Số &amp; ký tự đặc biệt</span>
            </div>
          </div>
        </div>

        <RgPasswordField
          label="Xác nhận mật khẩu mới"
          required
          value={confirmPassword}
          onValueChange={setConfirmPassword}
          placeholder="Nhập lại chính xác mật khẩu..."
          autoComplete="new-password"
          error={confirmPassword.length > 0 && !isMatched ? 'Mật khẩu xác nhận không khớp' : undefined}
        />

        {/* Agreement Checkbox */}
        <div className="pt-2">
          <RgCheckbox
            checked={agreementChecked}
            onCheckedChange={setAgreementChecked}
            label="Tôi cam kết tuân thủ quy chế bảo mật số liệu công trình, Nghị định 130/2018/NĐ-CP và tính toàn vẹn của chuỗi bằng chứng pháp lý (Nhật ký kiểm toán)."
          />
        </div>

        {/* Action Buttons Row */}
        <div className="pt-4 flex flex-col sm:flex-row items-center gap-3">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={isSubmitting}
            disabled={!isFormValid}
            className="w-full sm:flex-1"
          >
            <span>{isSubmitting ? 'Đang kích hoạt tài khoản...' : 'Kích hoạt tài khoản & Đăng nhập'}</span>
            {!isSubmitting && <ArrowRight className="w-4 h-4" />}
          </Button>

          <ConfirmMorph
            label="Từ chối lời mời"
            prompt="Từ chối lời mời này?"
            confirmLabel="Từ chối"
            cancelLabel="Hủy"
            doneLabel="Đã từ chối"
            disabled={isSubmitting}
            onConfirm={onReject}
          />
        </div>
      </form>
    </>
  )
}

export default AcceptForm
