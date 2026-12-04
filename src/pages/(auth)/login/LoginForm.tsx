import React from 'react'
import { useToastStore } from '../../../store/toastStore'
import { requestPasswordRecoveryApi } from '../../../api/auth'
import { Button } from '@/components/arc/button/button'
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail, AlertCircle, X } from 'lucide-react'

export interface LoginFormProps {
  email: string
  setEmail: (val: string) => void
  password: string
  setPassword: (val: string) => void
  showPassword: boolean
  setShowPassword: (val: boolean) => void
  rememberMe: boolean
  setRememberMe: (val: boolean) => void
  loginError: boolean
  setLoginError: (val: boolean) => void
  errorMessage?: string
  isLoading: boolean
  onSubmit: (e: React.FormEvent) => void
  onSwitchToForce?: () => void
}

export const LoginForm: React.FC<LoginFormProps> = ({
  email,
  setEmail,
  password,
  setPassword,
  showPassword,
  setShowPassword,
  rememberMe,
  setRememberMe,
  loginError,
  setLoginError,
  errorMessage,
  isLoading,
  onSubmit,
  onSwitchToForce,
}) => {
  const toast = useToastStore()

  const requestRecovery = async () => {
    if (!email.trim()) {
      toast.info('Nhập email công vụ vào ô Email rồi bấm "Quên mật khẩu?" để gửi yêu cầu khôi phục.')
      return
    }
    try {
      await requestPasswordRecoveryApi(email)
      toast.success('Đã ghi nhận yêu cầu khôi phục mật khẩu. Nếu email thuộc tài khoản hợp lệ, hướng dẫn sẽ được gửi.')
    } catch (e) {
      const err = e as { response?: { status?: number; data?: { code?: string; title?: string } }; message?: string }
      toast.error(
        err.response
          ? `Không gửi được yêu cầu khôi phục: HTTP ${err.response.status} ${err.response.data?.code || err.response.data?.title || ''}`
          : `Không gửi được yêu cầu khôi phục: ${err.message}`,
      )
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-[var(--rg-text)]">Đăng nhập</h2>
        <p className="text-xs sm:text-sm text-[var(--rg-text-secondary)] mt-1 leading-relaxed">
          Hệ thống giám sát bảo hành &amp; điều phối hạ tầng đường bộ
        </p>
      </div>

      {loginError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-[var(--rg-text)] text-xs leading-relaxed flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <span className="font-semibold">Đăng nhập không thành công:</span>{' '}
            {errorMessage || 'Email hoặc mật khẩu không đúng. Vui lòng kiểm tra lại.'}
          </div>
          <button
            type="button"
            onClick={() => setLoginError(false)}
            className="text-[var(--rg-text-muted)] hover:text-[var(--rg-text)] cursor-pointer p-0.5"
            aria-label="Đóng thông báo lỗi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[var(--rg-text-secondary)]">Email công vụ</label>
          <div className="relative">
            <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#f97316] pointer-events-none" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Nhập email tài khoản"
              required
              className="aurora-input-field"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[var(--rg-text-secondary)]">Mật khẩu</label>
          <div className="relative">
            <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#f97316] pointer-events-none" />
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu truy cập"
              required
              className="aurora-input-field pr-10 font-mono"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--rg-text-muted)] hover:text-[var(--rg-text)] transition-colors cursor-pointer"
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 rounded accent-[#f97316] cursor-pointer"
            />
            <span className="text-xs text-[var(--rg-text-secondary)]">Ghi nhớ phiên làm việc</span>
          </label>

          <button
            type="button"
            onClick={() => {
              void requestRecovery()
            }}
            className="text-xs font-semibold text-[var(--rg-brand-text)] hover:underline transition-colors cursor-pointer"
          >
            Quên mật khẩu?
          </button>
        </div>

        <div className="pt-2">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={isLoading}
            className="w-full"
          >
            <span>{isLoading ? 'Đang xác thực...' : 'Vào hệ thống'}</span>
            {!isLoading && <ArrowRight className="w-4 h-4" />}
          </Button>
        </div>
      </form>

      {onSwitchToForce && (
        <div className="p-3.5 rounded-xl bg-[var(--rg-brand-soft)] border border-[var(--rg-border-strong)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-lg bg-[var(--rg-surface-strong)] border border-[var(--rg-border)] text-[#f97316] flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[var(--rg-text)]">Được cấp mật khẩu tạm?</div>
              <div className="text-[11px] text-[var(--rg-text-secondary)] leading-tight mt-0.5">
                Đổi mật khẩu lần đầu để kích hoạt tài khoản
              </div>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={onSwitchToForce} className="shrink-0">
            <span>Đổi ngay</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      )}
    </section>
  )
}

export default LoginForm
