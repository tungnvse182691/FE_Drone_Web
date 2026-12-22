import React, { useState } from 'react'
import { useToastStore } from '../../../store/toastStore'
import { requestPasswordRecoveryApi } from '../../../api/auth'
import {
  formatRecoveryRateLimitMessage,
  formatRetryButtonLabel,
  isAuthRateLimitError,
  parseRetryAfterSeconds,
} from '../../../api/authRateLimit'
import { useRateLimitCooldown } from './useRateLimitCooldown'
import { normalizeAppError } from '../../../utils/errorNormalizer'
import { Button } from '@/components/arc/button/button'
import { Alert as ArcAlert } from '@/components/arc/alert/alert'
import { RgCheckbox, RgInput, RgPasswordField } from '../../../components/ui/BasicFormControls'
import { ArrowRight, KeyRound } from 'lucide-react'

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
  errorTitle?: string
  errorMessage?: string
  onDismissError?: () => void
  onRetryLogout?: () => void
  isLoading: boolean
  cooldownSeconds?: number
  onSubmit: (e: React.FormEvent) => void
  onSwitchToForce?: () => void
}

export const LoginForm: React.FC<LoginFormProps> = ({
  email,
  setEmail,
  password,
  setPassword,
  showPassword: _showPassword,
  setShowPassword: _setShowPassword,
  rememberMe,
  setRememberMe,
  loginError,
  setLoginError,
  errorTitle,
  errorMessage,
  onDismissError,
  onRetryLogout,
  isLoading,
  cooldownSeconds = 0,
  onSubmit,
  onSwitchToForce,
}) => {
  const toast = useToastStore.getState()
  const [recoveryLoading, setRecoveryLoading] = useState(false)
  const recoveryCooldown = useRateLimitCooldown()

  const requestRecovery = async () => {
    if (recoveryLoading || recoveryCooldown.isCoolingDown) return
    if (!email.trim()) {
      toast.info('Nhập email công vụ vào ô Email rồi bấm "Quên mật khẩu?" để gửi yêu cầu khôi phục.', {
        id: 'auth:password-recovery',
      })
      return
    }
    setRecoveryLoading(true)
    try {
      await requestPasswordRecoveryApi(email)
      recoveryCooldown.clearCooldown()
      toast.success('Đã ghi nhận yêu cầu khôi phục mật khẩu. Nếu email thuộc tài khoản hợp lệ, hướng dẫn sẽ được gửi.', {
        id: 'auth:password-recovery',
      })
    } catch (e) {
      if (isAuthRateLimitError(e)) {
        const waitSec = parseRetryAfterSeconds(e)
        recoveryCooldown.startCooldown(waitSec)
        toast.warning(formatRecoveryRateLimitMessage(waitSec), {
          id: 'auth:password-recovery',
          title: 'Tạm giới hạn yêu cầu',
        })
      } else {
        const normalized = normalizeAppError(e, {
          operation: 'auth:password-recovery',
          fallbackMessage: 'Không thể gửi yêu cầu khôi phục mật khẩu. Vui lòng thử lại.',
        })
        toast.error(normalized.message, {
          id: 'auth:password-recovery',
          title: normalized.title,
          correlationId: normalized.correlationId,
        })
      }
    } finally {
      setRecoveryLoading(false)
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

      <ArcAlert
        open={loginError}
        tone="danger"
        title={errorTitle || 'Đăng nhập không thành công'}
        onDismiss={() => {
          setLoginError(false)
          onDismissError?.()
        }}
      >
        <span>{errorMessage || 'Email hoặc mật khẩu chưa chính xác.'}</span>
        {onRetryLogout && (
          <button
            type="button"
            className="ml-2 font-semibold underline cursor-pointer"
            onClick={onRetryLogout}
          >
            Thử đăng xuất lại
          </button>
        )}
      </ArcAlert>

      <form onSubmit={onSubmit} className="space-y-4">
        <RgInput
          label="Email công vụ"
          type="email"
          value={email}
          onValueChange={setEmail}
          placeholder="Nhập email tài khoản"
          autoComplete="username"
          required
        />

        <RgPasswordField
          label="Mật khẩu"
          value={password}
          onValueChange={setPassword}
          placeholder="Nhập mật khẩu truy cập"
          autoComplete="current-password"
          required
        />

        <div className="flex items-center justify-between pt-1">
          <RgCheckbox
            checked={rememberMe}
            onCheckedChange={setRememberMe}
            label="Ghi nhớ phiên làm việc"
          />

          <button
            type="button"
            disabled={recoveryLoading || recoveryCooldown.isCoolingDown}
            onClick={() => {
              void requestRecovery()
            }}
            data-testid="forgot-password-btn"
            className="text-xs font-semibold text-[var(--rg-brand-text)] hover:underline transition-colors cursor-pointer shrink-0 disabled:opacity-60 disabled:cursor-not-allowed disabled:no-underline"
          >
            {recoveryLoading
              ? 'Đang gửi…'
              : recoveryCooldown.isCoolingDown
                ? formatRetryButtonLabel(recoveryCooldown.remainingSeconds)
                : 'Quên mật khẩu?'}
          </button>
        </div>

        <div className="pt-2">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={isLoading}
            disabled={isLoading || cooldownSeconds > 0}
            data-testid="login-submit-btn"
            className="w-full"
          >
            <span>
              {isLoading
                ? 'Đang xác thực...'
                : cooldownSeconds > 0
                  ? formatRetryButtonLabel(cooldownSeconds)
                  : 'Vào hệ thống'}
            </span>
            {!isLoading && cooldownSeconds <= 0 && <ArrowRight className="w-4 h-4" />}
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
