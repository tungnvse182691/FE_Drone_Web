import React, { useState, useRef, useEffect } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { invitationAcceptService, type InvitationPreview } from '../../api/services/invitationAcceptService'
import { RoleCode } from '../../types/enums'
import { ShieldCheck } from 'lucide-react'
import { InvitationDemoState } from './accept-invitation/types'
import { InvitationCard } from './accept-invitation/InvitationCard'
import { AcceptForm } from './accept-invitation/AcceptForm'
import { LoginHeader, LoginFooter } from './login/LoginHeader'
import { ExpiredInvitationView } from './accept-invitation/ExpiredInvitationView'
import { useToastStore } from '../../store/toastStore'
import { Alert as ArcAlert } from '@/components/arc/alert/alert'

export const AcceptInvitation: React.FC = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  useEffect(() => {
    const prevTitle = document.title
    document.title = 'Kích hoạt tài khoản — HOÀNG HẢI WARRANTY SYSTEM'
    return () => {
      document.title = prevTitle
    }
  }, [])
  const { token: paramToken } = useParams<{ token?: string }>()
  const activeToken = searchParams.get('token') || paramToken || ''

  // Trạng thái lời mời do máy chủ quyết định (POST /invitations/preview): hợp lệ → form; 404 → màn "hết hạn/không hợp lệ".
  const [demoState, setDemoState] = useState<InvitationDemoState>('valid')
  const [preview, setPreview] = useState<InvitationPreview | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')
  useEffect(() => {
    if (!activeToken) { setPreview(null); setPreviewError('Không tìm thấy mã lời mời trong đường dẫn.'); setDemoState('expired'); return }
    const ctl = new AbortController()
    setPreviewLoading(true); setPreviewError(''); setPreview(null)
    invitationAcceptService.preview(activeToken, ctl.signal).then((data) => { if (!ctl.signal.aborted) { setPreview(data); setDemoState('valid') } }).catch((e: any) => {
      if (ctl.signal.aborted) return
      if (e?.response?.status === 404) { setDemoState('expired'); setPreviewError('Lời mời không hợp lệ, đã hết hạn, bị thu hồi hoặc đã được dùng.') }
      else setPreviewError(e?.response ? `Không đọc được lời mời: HTTP ${e.response.status} ${e.response.data?.code || ''}` : (e?.message || 'Không đọc được lời mời.'))
    }).finally(() => { if (!ctl.signal.aborted) setPreviewLoading(false) })
    return () => ctl.abort()
  }, [activeToken])

  // Form state
  const [fullName, setFullName] = useState('')
  const projectName = ''
  const currentToken=useRef(activeToken);currentToken.current=activeToken
  useEffect(()=>{setFullName('');setPassword('');setConfirmPassword('');setStatusMessage(null);setIsSubmitting(false)},[activeToken])
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [agreementChecked, setAgreementChecked] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Password rules validation
  const rules = {
    length: password.length >= 8,
    case: /[a-z]/.test(password) && /[A-Z]/.test(password),
    special: /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password),
  }

  // Password strength score (0 to 4 vạch)
  const getStrength = () => {
    if (!password) {
      return { score: 0, label: 'Chưa nhập mật khẩu', color: 'text-slate-400', barColor: 'bg-slate-200' }
    }
    let passed = 0
    if (rules.length) passed++
    if (rules.case) passed++
    if (rules.special) passed++
    if (password.length >= 12) passed++

    if (password.length < 8) {
      return { score: 1, label: 'Yếu (Weak)', color: 'text-rose-500', barColor: 'bg-rose-500' }
    }
    if (passed <= 2) {
      return { score: 2, label: 'Trung bình (Fair)', color: 'text-amber-500', barColor: 'bg-amber-500' }
    }
    if (passed === 3) {
      return { score: 3, label: 'Khá mạnh (Good)', color: 'text-brand-goldMuted', barColor: 'bg-brand-gold' }
    }
    return { score: 4, label: 'Rất mạnh — Chuẩn Enterprise', color: 'text-emerald-600', barColor: 'bg-emerald-600' }
  }

  const strength = getStrength()
  const isMatched = confirmPassword.length > 0 && password === confirmPassword
  const isFormValid = Boolean(fullName.trim()) && rules.length && rules.case && rules.special && isMatched && agreementChecked

  const handleFillStrongPassword = () => {
    setStatusMessage('Người nhận tự nhập mật khẩu riêng; không dùng mật khẩu mẫu dùng chung.')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isFormValid || isSubmitting) return

    if (!activeToken) {
      const msg = 'Không tìm thấy token kích hoạt trong đường dẫn thư mời.'
      setStatusMessage(msg)
      useToastStore.getState().warning(msg)
      return
    }

    const startedToken=activeToken
    setIsSubmitting(true)
    setStatusMessage(null)

    try {
      await invitationAcceptService.accept({invitationToken:activeToken,displayName:fullName,password})
      if(currentToken.current!==startedToken)return
      setPassword('');setConfirmPassword('')
      useToastStore.getState().success('Đã chấp nhận lời mời. Vui lòng đăng nhập bằng tài khoản được mời để xác minh vai trò và phân công.')
      navigate('/login')
    } catch (err: any) {
      if(currentToken.current!==startedToken)return
      const code=err?.response?.data?.code
      setStatusMessage(code==='identity_email_conflict'?'Email đã có tài khoản hoặc xung đột với lời mời. Hãy đối chiếu trước khi thử lại.':code==='not_found'?'Không tìm thấy lời mời hợp lệ. Kiểm tra lại đường dẫn từ email.':err?.response ? `Không chấp nhận được lời mời: HTTP ${err.response.status} ${code||''}. Chưa xác nhận kích hoạt tài khoản.` : err?.message||'Chưa rõ kết quả chấp nhận lời mời. Giữ nguyên nội dung, không bấm lại bằng yêu cầu mới.')
    } finally {
      if(currentToken.current===startedToken)setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--rg-canvas)] text-[var(--rg-text)] flex flex-col justify-between relative selection:bg-[#f97316] selection:text-white">
      <div className="rg-ambient-stage" aria-hidden="true">
        <div className="rg-orb rg-orb-1" />
        <div className="rg-orb rg-orb-2" />
        <div className="rg-orb rg-orb-3" />
        <div className="rg-ambient-grid" />
      </div>

      <LoginHeader loginPage={false} />

      {/* Main Content */}
      <main className="relative z-10 w-full flex-1 flex flex-col items-center justify-center px-4 py-6">
        <div className="flex flex-col w-full items-center justify-center relative">
          {/* STATE A: VALID INVITATION CARD */}
          {demoState === 'valid' ? (
            <div className="w-full max-w-[580px] rg-holo-card overflow-hidden">
              <div className="h-1.5 w-full bg-gradient-to-r from-[#f97316] via-[#fb923c] to-[#ea580c]" />
              <div className="p-6 sm:p-8 flex flex-col">
                {previewError && demoState === 'valid' && (
                  <div className="mb-4">
                    <ArcAlert tone="warning" title="Lưu ý mã lời mời">
                      <span>{previewError}</span>
                    </ArcAlert>
                  </div>
                )}
                {statusMessage && (
                  <div className="mb-4">
                    <ArcAlert tone="danger" title="Không thể chấp nhận lời mời">
                      <span>{statusMessage}</span>
                    </ArcAlert>
                  </div>
                )}
                <InvitationCard projectName={projectName} preview={preview} previewLoading={previewLoading} />
                <AcceptForm
                  fullName={fullName}
                  setFullName={setFullName}
                  password={password}
                  setPassword={setPassword}
                  showPassword={showPassword}
                  setShowPassword={setShowPassword}
                  confirmPassword={confirmPassword}
                  setConfirmPassword={setConfirmPassword}
                  showConfirmPassword={showConfirmPassword}
                  setShowConfirmPassword={setShowConfirmPassword}
                  agreementChecked={agreementChecked}
                  setAgreementChecked={setAgreementChecked}
                  isSubmitting={isSubmitting}
                  isFormValid={isFormValid}
                  isMatched={isMatched}
                  rules={rules}
                  strength={strength}
                  onFillStrongPassword={handleFillStrongPassword}
                  onSubmit={handleSubmit}
                  onReject={() => navigate('/login')}
                />
              </div>
            </div>
          ) : (
            <ExpiredInvitationView
              onBackToLogin={() => navigate('/login')}
              onSwitchToValidDemo={() => setDemoState('valid')}
              reason={previewError}
            />
          )}
        </div>
      </main>
      <LoginFooter />
    </div>
  )
}
export default AcceptInvitation
