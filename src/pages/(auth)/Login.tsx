import React, { Suspense, lazy, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { authService } from '../../api/services/authService'
import { webLoginErrorMessage, webSessionErrorMessage } from '../../api/auth'
import { LoginViewMode } from './login/types'
import { LoginForm } from './login/LoginForm'
import { LoginHeader, LoginFooter } from './login/LoginHeader'

const ForcePasswordSection = lazy(() =>
  import('./login/ForcePasswordSection').then((m) => ({ default: m.ForcePasswordSection })),
)
import { useToastStore } from '../../store/toastStore'
import { Alert as ArcAlert } from '@/components/arc/alert/alert'
import './auth-light-aurora.css'

export const Login: React.FC = () => {
  const toast = useToastStore.getState()
  const navigate = useNavigate()
  const authError = useAuthStore(state => state.authError)

  // Chế độ xem: 'login' (Form Đăng nhập chính) hoặc 'force' (Chặn đổi mật khẩu lần đầu)
  const [viewMode, setViewMode] = useState<LoginViewMode>('login')

  // State cho Form Đăng nhập
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [loginError, setLoginError] = useState(false)
  const [loginErrorMessage, setLoginErrorMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  // State cho Form Đổi mật khẩu bắt buộc
  const [tempPassword, setTempPassword] = useState('')
  const [showTempPassword, setShowTempPassword] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isForceSuccess, setIsForceSuccess] = useState(false)

  // Validation quy tắc mật khẩu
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
    setIsLoading(true)
    setLoginError(false)
    setLoginErrorMessage('')

    try {
      const res = await authService.login({ email, password })

      if (res.user.must_change_password) {
        toast.error('Bạn phải đổi mật khẩu trước khi tiếp tục.')
        setViewMode('force')
      } else {
        const dest = res.user.role === RoleCode.SUPERVISOR ? '/sup/dashboard' : '/pm/dashboard'
        navigate(dest)
      }
    } catch (err: any) {
      setLoginError(true)
      const detailMsg = err?.authContext === 'session' ? webSessionErrorMessage(err) : webLoginErrorMessage(err)
      console.warn('[Web login]', { status: err?.response?.status, code: err?.response?.data?.code,
        correlationId: err?.response?.data?.correlationId || err?.response?.headers?.['x-correlation-id'] })
      setLoginErrorMessage(detailMsg)
      toast.error(detailMsg)
    } finally {
      setIsLoading(false)
    }
  }

  const handleForcePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!allRulesPassed || !isConfirmMatched) return

    try {
      const res = await authService.changePassword({ tempPassword, newPassword })
      if (res.requiresLogin || !res.user) { navigate('/login', { replace: true }); return }
      const currentUser = res.user
      setIsForceSuccess(true)
      navigate(currentUser.role === RoleCode.SUPERVISOR ? '/sup/dashboard' : '/pm/dashboard')
    } catch (err: any) {
      const detailMsg =
        err?.response?.data?.detail ||
        err?.response?.data?.title ||
        err?.message ||
        'Đổi mật khẩu thất bại, vui lòng kiểm tra lại mật khẩu hiện tại.'
      toast.error(detailMsg)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--rg-canvas)] text-[var(--rg-text)] flex flex-col justify-between relative overflow-x-hidden">
      {authError && (
        <div className="relative z-20 max-w-5xl mx-auto w-full px-4 pt-3">
          <ArcAlert tone="danger" title="Trạng thái phiên đăng nhập">
            <span>{authError}</span>
            {authError.includes('chưa xác nhận thu hồi') && (
              <button
                type="button"
                className="ml-2 font-semibold underline cursor-pointer"
                onClick={() => useAuthStore.getState().logout()}
              >
                Thử đăng xuất lại
              </button>
            )}
          </ArcAlert>
        </div>
      )}
      <div className="rg-ambient-stage" aria-hidden="true">
        <div className="rg-orb rg-orb-1" />
        <div className="rg-orb rg-orb-2" />
        <div className="rg-orb rg-orb-3" />
        <div className="rg-ambient-grid" />
      </div>

      <LoginHeader />

      {viewMode === 'login' ? (
        <main className="w-full flex-1 relative z-10 flex items-center">
          <div className="mx-auto w-full max-w-[1240px] px-4 sm:px-8 lg:px-10 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-10 lg:gap-14 items-center">
            <div className="flex flex-col justify-center items-center text-center">
              <div className="w-full max-w-[540px] flex flex-col items-center mb-6">
                <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-full border-4 border-[#f97316]/60 shadow-[0_20px_52px_rgba(249,115,22,0.28)] float-logo overflow-hidden bg-white mb-4">
                  <img
                    src="/logo.png"
                    alt="Logo Hoàng Hải RoadGuard"
                    className="w-full h-full object-cover rounded-full"
                  />
                </div>

                <div className="text-xs sm:text-sm font-extrabold tracking-[0.34em] uppercase text-[#f97316] text-center pl-[0.34em]">
                  HOÀNG HẢI ROADGUARD
                </div>
              </div>

              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--rg-text)] leading-[1.15] mb-4 text-center">
                Nền tảng số quản lý{' '}
                <span className="orange-gradient-text">bảo hành hạ tầng đường bộ</span>
              </h1>

              <p className="text-sm sm:text-[15px] text-[var(--rg-text-secondary)] leading-relaxed mb-6 max-w-[520px] text-center mx-auto">
                Từ khảo sát trên không, trí tuệ nhân tạo thẩm định hư hỏng đến điều phối thi công và nghiệm thu hiện trường — mọi nghiệp vụ bảo hành đường bộ trong một hệ thống duy nhất.
              </p>
            </div>

            <div className="flex justify-center lg:justify-end">
              <div className="w-full max-w-[460px] card-border-animated">
                <div className="glass-card-auth">
                  <LoginForm
                    email={email}
                    setEmail={setEmail}
                    password={password}
                    setPassword={setPassword}
                    showPassword={showPassword}
                    setShowPassword={setShowPassword}
                    rememberMe={rememberMe}
                    setRememberMe={setRememberMe}
                    loginError={loginError}
                    setLoginError={setLoginError}
                    errorMessage={loginErrorMessage}
                    isLoading={isLoading}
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
              <div className="w-24 h-24 rounded-full border-3 border-[#f97316]/60 shadow-[0_14px_40px_rgba(249,115,22,0.25)] float-logo mb-4 overflow-hidden bg-white">
                <img
                  src="/logo.png"
                  alt="Logo Hoàng Hải RoadGuard"
                  className="w-full h-full object-cover rounded-full"
                />
              </div>

              <div className="text-xs font-bold tracking-[0.34em] uppercase text-[#f97316] mb-2">
                HOÀNG HẢI ROADGUARD
              </div>

              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[var(--rg-text)] leading-tight">
                Thiết lập <span className="orange-gradient-text">mật khẩu mới</span>
              </h1>
            </div>

            <div className="card-border-animated">
              <div className="glass-card-auth">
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
