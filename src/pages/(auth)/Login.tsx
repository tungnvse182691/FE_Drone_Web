import React, { Suspense, lazy, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { authService } from '../../api/services/authService'
import { webLoginErrorMessage, webSessionErrorMessage } from '../../api/auth'
import { formatLoginRateLimitMessage, isAuthRateLimitError, parseRetryAfterSeconds } from '../../api/authRateLimit'
import { useRateLimitCooldown } from './login/useRateLimitCooldown'
import { normalizeAppError } from '../../utils/errorNormalizer'
import { prefetchRouteIntent } from '../../utils/routePrefetch'
import { LoginViewMode } from './login/types'
import { LoginForm } from './login/LoginForm'
import { LoginHeader, LoginFooter } from './login/LoginHeader'
import brandLogoUrl from '@/assets/brand-logo.webp'
import loginDroneBg from '@/assets/login-drone-bg.webp'

const ForcePasswordSection = lazy(() =>
  import('./login/ForcePasswordSection').then((m) => ({ default: m.ForcePasswordSection })),
)
import { useToastStore } from '../../store/toastStore'
import './auth-light-aurora.css'

export const Login: React.FC = () => {
  const toast = useToastStore.getState()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const authStatus = useAuthStore((state) => state.status)
  const prefetchAnonymousCsrf = useAuthStore((state) => state.prefetchAnonymousCsrf)
  const authError = useAuthStore((state) => state.authError)
  const clearAuthError = useAuthStore((state) => state.clearAuthError)

  useEffect(() => {
    if (authStatus === 'anonymous') {
      void prefetchAnonymousCsrf()
    }
  }, [authStatus, prefetchAnonymousCsrf])

  const [viewMode, setViewMode] = useState<LoginViewMode>('login')

  // State cho Form Đăng nhập
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [loginError, setLoginError] = useState(false)
  const [loginErrorMessage, setLoginErrorMessage] = useState('')
  const [isRateLimited, setIsRateLimited] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const loginCooldown = useRateLimitCooldown()

  useEffect(() => {
    const prevTitle = document.title
    document.title =
      viewMode === 'force'
        ? 'Đổi mật khẩu — HOÀNG HẢI WARRANTY SYSTEM'
        : 'Đăng nhập — HOÀNG HẢI WARRANTY SYSTEM'
    const restoreTitle = () => {
      document.title = prevTitle
    }
    return restoreTitle
  }, [viewMode])

  // State cho Form Đổi mật khẩu bắt buộc
  const [tempPassword, setTempPassword] = useState('')
  const [showTempPassword, setShowTempPassword] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isForceSuccess, setIsForceSuccess] = useState(false)

  const rules = {
    length: newPassword.length >= 8,
    case: /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword),
    number: /[0-9]/.test(newPassword),
    special: /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(newPassword),
  }
  const rulesPassedCount = Object.values(rules).filter(Boolean).length
  const allRulesPassed = rulesPassedCount === 4
  const isConfirmMatched = confirmPassword.length > 0 && newPassword === confirmPassword
  const isConfirmMismatched = confirmPassword.length > 0 && newPassword !== confirmPassword

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isLoading || loginCooldown.isCoolingDown) return
    setIsLoading(true)
    setLoginError(false)
    setLoginErrorMessage('')
    setIsRateLimited(false)
    clearAuthError()

    try {
      const res = await authService.login({ email, password })
      loginCooldown.clearCooldown()

      if (res.user.must_change_password) {
        setViewMode('force')
      } else {
        const dest = res.user.role === RoleCode.SUPERVISOR ? '/sup/dashboard' : '/pm/dashboard'
        prefetchRouteIntent(dest, queryClient)
        navigate(dest)
      }
    } catch (err: any) {
      // ONE ERROR — ONE OWNER — ONE NOTIFICATION:
      // Login form inline alert is the sole owner of login failure presentation.
      if (isAuthRateLimitError(err)) {
        const retrySec = parseRetryAfterSeconds(err)
        loginCooldown.startCooldown(retrySec)
        setIsRateLimited(true)
        setLoginError(true)
        setLoginErrorMessage(formatLoginRateLimitMessage(retrySec))
      } else {
        const detailMsg =
          err?.authContext === 'session' ? webSessionErrorMessage(err) : webLoginErrorMessage(err)
        setIsRateLimited(false)
        setLoginError(true)
        setLoginErrorMessage(detailMsg)
      }
      console.warn('[Web login]', {
        status: err?.response?.status,
        code: err?.response?.data?.code,
        correlationId:
          err?.response?.data?.correlationId || err?.response?.headers?.['x-correlation-id'],
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleForcePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!allRulesPassed || !isConfirmMatched) return

    try {
      const res = await authService.changePassword({ tempPassword, newPassword })
      if (res.requiresLogin || !res.user) {
        navigate('/login', { replace: true })
        return
      }
      const currentUser = res.user
      setIsForceSuccess(true)
      navigate(currentUser.role === RoleCode.SUPERVISOR ? '/sup/dashboard' : '/pm/dashboard')
    } catch (err: any) {
      const normalized = normalizeAppError(err, {
        operation: 'auth:change-password',
        fallbackMessage: 'Đổi mật khẩu thất bại. Vui lòng kiểm tra lại mật khẩu hiện tại.',
      })
      toast.error(normalized.message, {
        id: 'auth:change-password',
        title: normalized.title,
        correlationId: normalized.correlationId,
      })
    }
  }

  // Single unified inline alert inside the Login card (never above Header, never duplicated)
  const hasInlineError = loginError || Boolean(authError)
  const inlineErrorTitle = isRateLimited
    ? 'Tạm giới hạn đăng nhập'
    : loginError
      ? 'Đăng nhập không thành công'
      : 'Trạng thái phiên làm việc'
  const inlineErrorMessage = isRateLimited
    ? loginCooldown.isCoolingDown
      ? formatLoginRateLimitMessage(loginCooldown.remainingSeconds)
      : loginErrorMessage
    : loginError
      ? loginErrorMessage
      : authError || ''
  const showRetryLogout =
    !loginError && Boolean(authError && authError.includes('chưa xác nhận thu hồi'))

  return (
    <div className="min-h-screen bg-[#090c12] text-slate-100 flex flex-col justify-between relative overflow-x-hidden">
      {/* Full-screen original drone-scanning-road visual layer (non-blocking, responsive cover) */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden" aria-hidden="true">
        <img
          src={loginDroneBg}
          alt=""
          decoding="async"
          fetchPriority="high"
          className="w-full h-full object-cover object-[72%_center] md:object-center scale-[1.01]"
        />
        <div className="login-drone-scrim absolute inset-0" />
      </div>

      <LoginHeader />

      {viewMode === 'login' ? (
        <main className="w-full flex-1 relative z-10 flex items-center">
          <div className="mx-auto w-full max-w-[1240px] px-4 sm:px-8 lg:px-10 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-10 lg:gap-14 items-center">
            <div className="flex flex-col justify-center items-center lg:items-start text-center lg:text-left">
              <div className="w-full max-w-[540px] flex flex-col items-center lg:items-start mb-5">
                <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-full border-[3px] border-[#f97316]/75 shadow-[0_16px_44px_rgba(0,0,0,0.55)] overflow-hidden bg-white mb-4">
                  <img
                    src={brandLogoUrl}
                    alt="Logo Hoàng Hải Warranty System"
                    width={144}
                    height={144}
                    decoding="async"
                    className="w-full h-full object-cover rounded-full"
                  />
                </div>

                <div className="inline-flex items-center gap-2 rounded-full border border-[#f97316]/40 bg-[#0d111a]/70 px-3.5 py-1 text-[11px] sm:text-xs font-extrabold tracking-[0.16em] uppercase text-[#fb923c] backdrop-blur-md max-w-full whitespace-nowrap">
                  HOÀNG HẢI WARRANTY SYSTEM
                </div>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight text-white leading-[1.14] mb-4 drop-shadow-[0_2px_14px_rgba(0,0,0,0.6)]">
                Nền tảng số quản lý{' '}
                <span className="orange-gradient-text">bảo hành hạ tầng đường bộ</span>
              </h1>

              <p className="text-sm sm:text-[15px] text-slate-200/90 leading-relaxed mb-6 max-w-[520px] drop-shadow-[0_1px_8px_rgba(0,0,0,0.65)]">
                Từ khảo sát trên không bằng thiết bị bay, trí tuệ nhân tạo thẩm định hư hỏng đến điều phối thi công và nghiệm thu hiện trường — mọi nghiệp vụ bảo hành đường bộ trong một hệ thống duy nhất.
              </p>
            </div>

            <div className="flex justify-center lg:justify-end">
              <div className="w-full max-w-[450px] login-laser-frame">
                <div className="login-glass-card">
                  <LoginForm
                    email={email}
                    setEmail={(val) => {
                      setEmail(val)
                      if (loginError && !loginCooldown.isCoolingDown) {
                        setLoginError(false)
                        setIsRateLimited(false)
                      }
                    }}
                    password={password}
                    setPassword={(val) => {
                      setPassword(val)
                      if (loginError && !loginCooldown.isCoolingDown) {
                        setLoginError(false)
                        setIsRateLimited(false)
                      }
                    }}
                    showPassword={showPassword}
                    setShowPassword={setShowPassword}
                    rememberMe={rememberMe}
                    setRememberMe={setRememberMe}
                    loginError={hasInlineError}
                    setLoginError={(val) => {
                      setLoginError(val)
                      if (!val) setIsRateLimited(false)
                    }}
                    errorTitle={inlineErrorTitle}
                    errorMessage={inlineErrorMessage}
                    onDismissError={clearAuthError}
                    onRetryLogout={
                      showRetryLogout ? () => void useAuthStore.getState().logout() : undefined
                    }
                    isLoading={isLoading}
                    cooldownSeconds={loginCooldown.remainingSeconds}
                    onSubmit={handleLoginSubmit}
                    onSwitchToForce={() => setViewMode('force')}
                  />
                </div>
              </div>
            </div>
          </div>
        </main>
      ) : (
        <main className="w-full flex-1 flex items-center justify-center relative z-10 px-5 py-10 sm:py-12">
          <div className="w-full max-w-[540px]">
            <div className="flex flex-col items-center text-center mb-6">
              <div className="w-24 h-24 rounded-full border-[3px] border-[#f97316]/75 shadow-[0_14px_38px_rgba(0,0,0,0.5)] mb-4 overflow-hidden bg-white">
                <img
                  src={brandLogoUrl}
                  alt="Logo Hoàng Hải Warranty System"
                  width={96}
                  height={96}
                  decoding="async"
                  className="w-full h-full object-cover rounded-full"
                />
              </div>

              <div className="text-xs font-bold tracking-[0.2em] uppercase text-[#fb923c] mb-2 text-center">
                HOÀNG HẢI WARRANTY SYSTEM
              </div>

              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight drop-shadow-[0_2px_12px_rgba(0,0,0,0.6)]">
                Thiết lập <span className="orange-gradient-text">mật khẩu mới</span>
              </h1>
            </div>

            <div className="login-laser-frame">
              <div className="login-glass-card">
                <Suspense fallback={null}>
                  <ForcePasswordSection
                    tempPassword={tempPassword}
                    setTempPassword={setTempPassword}
                    showTempPassword={showTempPassword}
                    setShowTempPassword={setShowTempPassword}
                    newPassword={newPassword}
                    setNewPassword={setNewPassword}
                    showNewPassword={showNewPassword}
                    setShowNewPassword={setShowNewPassword}
                    confirmPassword={confirmPassword}
                    setConfirmPassword={setConfirmPassword}
                    showConfirmPassword={showConfirmPassword}
                    setShowConfirmPassword={setShowConfirmPassword}
                    rules={rules}
                    rulesPassedCount={rulesPassedCount}
                    allRulesPassed={allRulesPassed}
                    isConfirmMatched={isConfirmMatched}
                    isConfirmMismatched={isConfirmMismatched}
                    isForceSuccess={isForceSuccess}
                    onSubmit={handleForcePasswordSubmit}
                    onBackToLogin={() => setViewMode('login')}
                  />
                </Suspense>
              </div>
            </div>
          </div>
        </main>
      )}

      <LoginFooter />
    </div>
  )
}

export default Login
