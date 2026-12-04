import { ProfilePasswordRecovery, useProfilePasswordState } from './ProfilePasswordRecovery'
import React, { useState, useEffect } from 'react'
import { PageModalSlot } from '../ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RoleCode } from '../../types/enums'
import { User } from '../../types/domain'
import { profileService, selfPhoneService, UserProfileFact } from '../../api/services/profileService'
import { useAuthStore } from '../../store/authStore'

interface UserProfileModalProps {
  isOpen: boolean
  onClose: () => void
  currentUser: User | null
  onUpdateCurrentUser?: (data: Partial<User>) => void
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onUpdateCurrentUser
}) => {
  const { updateUser } = useAuthStore()
  const passwordState = useProfilePasswordState()
  const [activeTab, setActiveTab] = useState<'profile' | 'security'>('profile')
  const [loading, setLoading] = useState<boolean>(false)
  const [saving, setSaving] = useState<boolean>(false)
  const [profile, setProfile] = useState<UserProfileFact | null>(null)
  // SĐT lấy từ GET /me/phone-number (số Giám sát đã cập nhật); không dùng bản lưu cục bộ/danh bạ cũ.
  const [selfPhone, setSelfPhone] = useState<{ status: 'loading' | 'ready' | 'error'; phone: string | null; confirmed: boolean; error: string }>({ status: 'loading', phone: null, confirmed: false, error: '' })
  const [phoneReload, setPhoneReload] = useState(0)

  // State chỉnh sửa thông tin cá nhân
  const [fullName, setFullName] = useState<string>('')

  // State đổi mật khẩu
  const [currentPassword, setCurrentPassword] = useState<string>('')
  const [newPassword, setNewPassword] = useState<string>('')
  const [confirmPassword, setConfirmPassword] = useState<string>('')
  const [showCurrentPass, setShowCurrentPass] = useState<boolean>(false)
  const [showNewPass, setShowNewPass] = useState<boolean>(false)

  // Thông báo phản hồi
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const triggerNotice = (type: 'success' | 'error', message: string) => {
    setNotice({ type, message })
    setTimeout(() => setNotice(null), 4500)
  }

  // Load profile khi mở modal từ CSDL Backend thật
  useEffect(() => {
    if (!isOpen) return

    let isMounted = true
    setLoading(true)
    setNotice(null)

    profileService
      .getProfile()
      .then((prof) => {
        if (!isMounted) return
        setProfile(prof)
        setFullName(prof.displayName)
      })
      .catch((err) => {
        if (!isMounted) return
        console.error('Lỗi khi tải profile từ Backend:', err)
        setProfile(null)
        triggerNotice('error','Không tải được hồ sơ từ máy chủ. Hãy tải lại trước khi sửa.')
      })
      .finally(() => {
        if (isMounted) setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [isOpen, currentUser])

  useEffect(() => {
    if (!isOpen) return
    const controller = new AbortController()
    setSelfPhone({ status: 'loading', phone: null, confirmed: false, error: '' })
    selfPhoneService.read(controller.signal)
      .then(f => { if (!controller.signal.aborted) setSelfPhone({ status: 'ready', phone: f.phoneNumber, confirmed: f.phoneNumberConfirmed, error: '' }) })
      .catch(e => { if (!controller.signal.aborted) setSelfPhone({ status: 'error', phone: null, confirmed: false, error: `Không đọc được số điện thoại: HTTP ${e?.response?.status || ''} ${e?.response?.data?.code || e?.message || ''}`.trim() }) })
    return () => controller.abort()
  }, [isOpen, currentUser?.id, phoneReload])

  if (!isOpen) return null

  // Xử lý lưu thông tin cá nhân lên CSDL Backend (API-048)
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile || saving) return

    const trimmedName = fullName.trim()
    if (!trimmedName || trimmedName.length>200) {
      triggerNotice('error', 'Họ và tên không được để trống.')
      return
    }

    try {
      setSaving(true)
      const updated = await profileService.updateProfile({
        displayName: trimmedName,
        email: profile.email || currentUser?.email,
        expectedRowVersion: profile.rowVersion
      })

      setProfile(updated)
      setFullName(updated.displayName)

      // Cập nhật ngay vào AuthStore và callback
      updateUser({
        full_name: updated.displayName,
        displayName: updated.displayName
      } as any)

      if (onUpdateCurrentUser) {
        onUpdateCurrentUser({
          full_name: updated.displayName,
          displayName: updated.displayName
        } as any)
      }

      triggerNotice('success', `Đã cập nhật Họ và tên thành [${updated.displayName}] trên CSDL thành công!`)
    } catch (err: any) {
      console.error('Lỗi khi cập nhật profile:', err)
      const data = err?.response?.data
      const msg = data?.detail || data?.title || err?.message || 'Lỗi khi cập nhật thông tin hồ sơ lên Backend.'
      triggerNotice('error', msg)
    } finally {
      setSaving(false)
    }
  }

  // Xử lý đổi mật khẩu qua Backend (API-004)
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile || saving || passwordState.locked) return

    if (!currentPassword) {
      triggerNotice('error', 'Vui lòng nhập mật khẩu hiện tại.')
      return
    }
    if (newPassword.length < 8) {
      triggerNotice('error', 'Mật khẩu mới phải có tối thiểu 8 ký tự theo quy định BR-02.')
      return
    }
    if (newPassword !== confirmPassword) {
      triggerNotice('error', 'Xác nhận mật khẩu mới không khớp.')
      return
    }

    try {
      setSaving(true)
      const res = await profileService.changePassword(currentPassword, newPassword)
      triggerNotice(res.success ? 'success' : 'error', res.message)
      if (!res.success) return
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err: any) {
      console.warn('[Profile password]', { status: err?.response?.status, code: err?.response?.data?.code })
      triggerNotice('error', err?.message || 'Lỗi khi đổi mật khẩu trên hệ thống bảo mật.')
    } finally {
      setSaving(false)
    }
  }

  const isSupervisor = (profile?.roleCode || currentUser?.role) === RoleCode.SUPERVISOR
  const initials =
    (fullName || profile?.displayName || 'HH')
      .split(' ')
      .filter(Boolean)
      .slice(-2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || 'HH'

  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Trang chủ' },
        { label: 'Hồ sơ cá nhân' }
      ]}
      title={profile?.displayName || fullName || 'Nhân sự Hoàng Hải'}
      subtitle={`${profile?.email || currentUser?.email || ''} · Công ty TNHH Xây dựng Bê tông Hoàng Hải`}
      badge={
        <span
          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
            isSupervisor
              ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
              : 'bg-orange-500/15 text-orange-300 border-orange-500/30'
          }`}
        >
          {isSupervisor ? 'Giám sát (SUP)' : 'Chỉ huy trưởng (PM)'}
        </span>
      }
      backLabel="Đóng hồ sơ"
    >
      <div className="rg-holo-card max-w-2xl w-full flex flex-col overflow-hidden">
        {/* Tab chuyển đổi: Hồ sơ & Bảo mật */}
        <div className="flex border-b border-white/10 px-6 py-3">
          <div className="inline-flex items-center gap-1.5 flex-wrap">
            <ArcButton
              type="button"
              size="sm"
              variant={activeTab === 'profile' ? 'primary' : 'secondary'}
              onClick={() => setActiveTab('profile')}
              className="gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">badge</span>
              <span>Hồ sơ cá nhân</span>
            </ArcButton>

            <ArcButton
              type="button"
              size="sm"
              variant={activeTab === 'security' ? 'primary' : 'secondary'}
              onClick={() => setActiveTab('security')}
              className="gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">lock_reset</span>
              <span>Đổi mật khẩu</span>
            </ArcButton>
          </div>
        </div>

        {/* Thông báo Alert */}
        {notice && (
          <div
            className={`mx-5 mt-4 p-3 rounded-lg text-xs flex items-center gap-2 border animate-in fade-in duration-150 ${
              notice.type === 'success'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                : 'bg-rose-50 text-rose-900 border-rose-200'
            }`}
          >
            <span className="material-symbols-outlined text-[16px] shrink-0">
              {notice.type === 'success' ? 'check_circle' : 'error'}
            </span>
            <span className="font-medium">{notice.message}</span>
          </div>
        )}

        {/* Nội dung Modal */}
        <div className="p-5 overflow-y-auto flex-1">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <span className="material-symbols-outlined text-[32px] animate-spin text-brand-gold">
                progress_activity
              </span>
              <span className="text-xs">Đang tải hồ sơ từ CSDL Backend...</span>
            </div>
          ) : activeTab === 'profile' ? (
            /* TAB 1: THÔNG TIN CÁ NHÂN */
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Họ và tên (Cho phép chỉnh sửa để cập nhật database) */}
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Họ và tên hiển thị trong hệ thống <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:border-brand-gold focus:ring-1 focus:ring-brand-gold/30"
                    placeholder="Nhập họ và tên thật của bạn..."
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Tên này sẽ hiển thị trên góc Header, biên bản nghiệm thu và nhật ký hoạt động dự án.
                  </p>
                </div>

                {/* Email hệ thống */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Email đăng nhập (Chỉ đọc)
                  </label>
                  <input
                    type="email"
                    disabled
                    value={profile?.email || currentUser?.email || ''}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-500 bg-slate-100 font-mono cursor-not-allowed"
                  />
                </div>

                {/* Số điện thoại liên hệ */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Số điện thoại liên hệ (Chỉ đọc)
                  </label>
                  <input
                    type="text"
                    disabled
                    aria-label="Số điện thoại liên hệ"
                    value={selfPhone.status === 'loading' ? 'Đang tải…' : selfPhone.status === 'error' ? 'Không đọc được' : selfPhone.phone || 'Chưa có thông tin'}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-700 bg-slate-100 font-mono cursor-not-allowed"
                    title="Số điện thoại đọc từ máy chủ (GET /me/phone-number)"
                  />
                  {selfPhone.status === 'error' && <p role="alert" className="text-[11px] text-rose-700 mt-1">{selfPhone.error} <button type="button" className="underline" onClick={() => setPhoneReload(n => n + 1)}>Thử lại</button></p>}
                  {selfPhone.status === 'ready' && selfPhone.phone && <p className="text-[11px] text-slate-500 mt-1">{selfPhone.confirmed ? 'Đã xác minh' : 'Chưa xác minh'}</p>}
                </div>

                {/* Vai trò */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Vai trò nhiệm vụ
                  </label>
                  <input
                    type="text"
                    disabled
                    value={profile?.roleTitle || ''}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-700 bg-slate-100 cursor-not-allowed font-medium"
                  />
                </div>

                {/* Đơn vị công tác */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Đơn vị chủ quản
                  </label>
                  <input
                    type="text"
                    disabled
                    value="Công ty TNHH Xây dựng Bê tông Hoàng Hải"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-600 bg-slate-100 cursor-not-allowed"
                  />
                </div>

                {/* Trạng thái tài khoản (Chuẩn ngữ cảnh thực tế) */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Trạng thái tài khoản
                  </label>
                  <div className="flex items-center gap-2 h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-emerald-700 font-bold">
                    <span className={`w-2 h-2 rounded-full ${profile?.status === 'ACTIVE' ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                    <span>{profile?.status === 'ACTIVE' ? 'Đang hoạt động (Bình thường)' : 'Đã bị khóa / Đình chỉ'}</span>
                  </div>
                </div>
              </div>

              {/* Dự án đang phụ trách thật từ CSDL */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Dự án &amp; Tuyến đường đang phụ trách ({profile?.assignedProjects.length || 0})
                </label>
                {profile?.assignedProjects && profile.assignedProjects.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {profile.assignedProjects.map((proj) => (
                      <span
                        key={proj.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-xs font-medium"
                      >
                        <span className="material-symbols-outlined text-[14px] text-brand-gold">
                          route
                        </span>
                        <span>{proj.name}</span>
                        {proj.code && (
                          <span className="text-[10px] text-amber-700 font-mono">({proj.code})</span>
                        )}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 rounded-lg border border-dashed border-slate-200 text-center text-xs text-slate-400 bg-slate-50/50">
                    Tài khoản hiện chưa được phân công quản lý dự án nào trong CSDL.
                  </div>
                )}
              </div>

              {/* Footer nút hành động */}
              <ProfilePasswordRecovery onResult={(success,message)=>{triggerNotice(success?'success':'error',message);if(success){setCurrentPassword('');setNewPassword('');setConfirmPassword('')}}} />
              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-white/10">
                <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
                  Đóng
                </ArcButton>
                <ArcButton
                  type="submit"
                  size="sm"
                  loading={saving}
                  disabled={saving}
                  className="gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">save</span>
                  <span>{saving ? 'Đang lưu...' : 'Lưu Họ và Tên'}</span>
                </ArcButton>
              </div>
            </form>
          ) : (
            /* TAB 2: ĐỔI MẬT KHẨU */
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div className="p-3 rounded-lg bg-blue-50/70 border border-blue-200 text-xs text-blue-900 flex items-start gap-2">
                <span className="material-symbols-outlined text-[18px] text-blue-600 shrink-0 mt-0.5">
                  info
                </span>
                <div className="leading-relaxed">
                  <strong>Quy tắc bảo mật Hoàng Hải (API-004):</strong> Mật khẩu mới phải có tối thiểu 8 ký tự, bao gồm cả chữ hoa, chữ thường, số và ký tự đặc biệt.
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Mật khẩu hiện tại <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showCurrentPass ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full px-3 py-2 pr-9 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-brand-gold"
                    placeholder="Nhập mật khẩu đang sử dụng..."
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPass(!showCurrentPass)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      {showCurrentPass ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Mật khẩu mới <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPass ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-3 py-2 pr-9 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-brand-gold"
                      placeholder="Tối thiểu 8 ký tự..."
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPass(!showNewPass)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {showNewPass ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Xác nhận mật khẩu mới <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-brand-gold"
                    placeholder="Nhập lại mật khẩu mới..."
                    required
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-white/10">
                <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
                  Đóng
                </ArcButton>
                <ArcButton
                  type="submit"
                  size="sm"
                  loading={saving}
                  disabled={saving || passwordState.locked}
                  className="gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">key</span>
                  <span>{saving ? 'Đang cập nhật...' : 'Đổi mật khẩu'}</span>
                </ArcButton>
              </div>
            </form>
          )}
        </div>
      </div>
    </PageModalSlot>
  )
}
