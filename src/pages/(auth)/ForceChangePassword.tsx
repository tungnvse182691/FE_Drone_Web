import React, { useEffect, useState } from 'react'
import brandLogoUrl from '@/assets/brand-logo.webp'
import { useNavigate } from 'react-router-dom'
import { RoleCode } from '../../types/enums'
import { authService } from '../../api/services/authService'
import { ForcePasswordForm } from './force-change-password/ForcePasswordForm'
import { useToastStore } from '../../store/toastStore'
import { LoginHeader, LoginFooter } from './login/LoginHeader'
import './auth-light-aurora.css'

export const ForceChangePassword: React.FC = () => {
  const toast = useToastStore.getState()
  const navigate = useNavigate()

  useEffect(() => {
    const prevTitle = document.title
    document.title = 'Đổi mật khẩu — HOÀNG HẢI WARRANTY SYSTEM'
    return () => {
      document.title = prevTitle
    }
  }, [])

  // State cho Form Đổi mật khẩu bắt buộc
  const [tempPassword, setTempPassword] = useState('')
  const [showTempPassword, setShowTempPassword] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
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

  const handleForcePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!allRulesPassed || !isConfirmMatched || isSubmitting || isForceSuccess) return
    setIsSubmitting(true)

    try {
      const res = await authService.changePassword({ tempPassword, newPassword })
      if (res.requiresLogin || !res.user) { navigate('/login', { replace: true }); return }
      const updatedUser = res.user
      setIsForceSuccess(true)
      navigate(updatedUser.role === RoleCode.SUPERVISOR ? '/sup/dashboard' : '/pm/dashboard')
    } catch (err: any) {
      const detailMsg =
        err?.response?.data?.detail ||
        err?.response?.data?.title ||
        err?.message ||
        'Đổi mật khẩu thất bại, vui lòng kiểm tra lại mật khẩu hiện tại.'
      toast.error(detailMsg)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--rg-canvas)] text-[var(--rg-text)] flex flex-col justify-between relative overflow-x-hidden">
      <div className="rg-ambient-stage" aria-hidden="true">
        <div className="rg-orb rg-orb-1" />
        <div className="rg-orb rg-orb-2" />
        <div className="rg-orb rg-orb-3" />
        <div className="rg-ambient-grid" />
      </div>

      <LoginHeader loginPage={false} />

      <main className="w-full flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-10 z-10 my-2">
        <div className="w-full max-w-[540px] flex flex-col items-center">
          <div className="w-24 h-24 rounded-full border-3 border-[#f97316]/60 shadow-[0_14px_40px_rgba(249,115,22,0.25)] float-logo mb-4 overflow-hidden bg-white shrink-0">
            <img
              src={brandLogoUrl}
              alt="Logo Hoàng Hải Warranty System"
              width={96}
              height={96}
              decoding="async"
              className="w-full h-full object-cover rounded-full"
            />
          </div>

          <div className="text-xs font-bold tracking-[0.2em] uppercase text-[#f97316] mb-2 text-center">
            HOÀNG HẢI WARRANTY SYSTEM
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[var(--rg-text)] leading-tight mb-6 text-center">
            Thiết lập <span className="orange-gradient-text">mật khẩu mới</span>
          </h1>

          <div className="w-full card-border-animated">
            <div className="glass-card-auth">
              <ForcePasswordForm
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
                isSubmitting={isSubmitting}
                onSubmit={handleForcePasswordSubmit}
              />
            </div>
          </div>
        </div>
      </main>

      <LoginFooter />
    </div>
  )
}

export default ForceChangePassword
