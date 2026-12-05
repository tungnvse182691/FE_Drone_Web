import { ProfilePasswordRecovery, useProfilePasswordState } from './ProfilePasswordRecovery'
import React, { useState, useEffect } from 'react'
import { PageModalSlot } from '../ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs'
import { FormSection, RgInput, RgPasswordField, StickyFormFooter } from '../ui/FormControls'
import { SkeletonLayout } from '../ui/StateBlocks'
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
  const updateUser = useAuthStore((s) => s.updateUser)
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
        <div className="border-b border-[var(--border-subtle)] px-6 py-3">
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'profile' | 'security')}>
            <TabsList>
              <TabsTrigger value="profile">
                <span className="inline-flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px]">badge</span>
                  <span>Hồ sơ cá nhân</span>
                </span>
              </TabsTrigger>
              <TabsTrigger value="security">
                <span className="inline-flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px]">lock_reset</span>
                  <span>Đổi mật khẩu</span>
                </span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Thông báo Alert */}
        {notice && (
          <div
            role={notice.type === 'error' ? 'alert' : 'status'}
            className={`mx-5 mt-4 p-3 rounded-lg text-xs flex items-center gap-2 border ${
              notice.type === 'success'
                ? 'bg-emerald-500/12 text-[var(--success)] border-emerald-500/30'
                : 'bg-rose-500/12 text-[var(--danger)] border-rose-500/30'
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
            <SkeletonLayout variant="detail" />
          ) : activeTab === 'profile' ? (
            /* TAB 1: THÔNG TIN CÁ NHÂN */
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <FormSection
                title="Thông tin nhân sự & Phân quyền"
                subtitle="Hồ sơ được đồng bộ trực tiếp với CSDL Backend."
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <RgInput
                      label="Họ và tên hiển thị trong hệ thống"
                      required
                      value={fullName}
                      onValueChange={setFullName}
                      placeholder="Nhập họ và tên thật của bạn..."
                      description="Tên này sẽ hiển thị trên góc Header, biên bản nghiệm thu và nhật ký hoạt động dự án."
                    />
                  </div>

                  <RgInput
                    label="Email đăng nhập (Chỉ đọc)"
                    type="email"
                    disabled
                    value={profile?.email || currentUser?.email || ''}
                    className="font-mono"
                  />

                  <div className="space-y-1">
                    <RgInput
                      label="Số điện thoại liên hệ (Chỉ đọc)"
                      disabled
                      aria-label="Số điện thoại liên hệ"
                      value={selfPhone.status === 'loading' ? 'Đang tải…' : selfPhone.status === 'error' ? 'Không đọc được' : selfPhone.phone || 'Chưa có thông tin'}
                      title="Số điện thoại đọc từ máy chủ (GET /me/phone-number)"
                      className="font-mono"
                    />
                    {selfPhone.status === 'error' && (
                      <p role="alert" className="text-[11px] text-[var(--danger)]">
                        {selfPhone.error}{' '}
                        <button type="button" className="underline cursor-pointer" onClick={() => setPhoneReload(n => n + 1)}>
                          Thử lại
                        </button>
                      </p>
                    )}
                    {selfPhone.status === 'ready' && selfPhone.phone && (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {selfPhone.confirmed ? 'Đã xác minh' : 'Chưa xác minh'}
                      </p>
                    )}
                  </div>

                  <RgInput
                    label="Vai trò nhiệm vụ"
                    disabled
                    value={profile?.roleTitle || ''}
                  />

                  <RgInput
                    label="Đơn vị chủ quản"
                    disabled
                    value="Công ty TNHH Xây dựng Bê tông Hoàng Hải"
                  />

                  <div className="sm:col-span-2 space-y-1.5">
                    <span className="block text-xs font-medium text-[var(--foreground)]">
                      Trạng thái tài khoản
                    </span>
                    <div className="flex items-center gap-2 h-10 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] text-xs text-[var(--foreground)] font-semibold">
                      <span className={`w-2 h-2 rounded-full ${profile?.status === 'ACTIVE' ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                      <span>{profile?.status === 'ACTIVE' ? 'Đang hoạt động (Bình thường)' : 'Đã bị khóa / Đình chỉ'}</span>
                    </div>
                  </div>
                </div>
              </FormSection>

              {/* Dự án đang phụ trách thật từ CSDL */}
              <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                <span className="block text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                  Dự án &amp; Tuyến đường đang phụ trách ({profile?.assignedProjects.length || 0})
                </span>
                {profile?.assignedProjects && profile.assignedProjects.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {profile.assignedProjects.map((proj) => (
                      <span
                        key={proj.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-subtle)] text-[var(--accent-ink)] border border-[var(--accent-border)] text-xs font-medium"
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          route
                        </span>
                        <span>{proj.name}</span>
                        {proj.code && (
                          <span className="text-[10px] opacity-80 font-mono">({proj.code})</span>
                        )}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 rounded-lg border border-dashed border-[var(--border)] text-center text-xs text-[var(--text-muted)] bg-[var(--surface-muted)]/50">
                    Tài khoản hiện chưa được phân công quản lý dự án nào trong CSDL.
                  </div>
                )}
              </div>

              {/* Footer nút hành động */}
              <ProfilePasswordRecovery onResult={(success,message)=>{triggerNotice(success?'success':'error',message);if(success){setCurrentPassword('');setNewPassword('');setConfirmPassword('')}}} />
              <StickyFormFooter>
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
              </StickyFormFooter>
            </form>
          ) : (
            /* TAB 2: ĐỔI MẬT KHẨU */
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div className="p-3 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-xs text-[var(--foreground)] flex items-start gap-2">
                <span className="material-symbols-outlined text-[18px] text-[var(--accent-ink)] shrink-0 mt-0.5">
                  info
                </span>
                <div className="leading-relaxed">
                  <strong>Quy tắc bảo mật Hoàng Hải (API-004):</strong> Mật khẩu mới phải có tối thiểu 8 ký tự, bao gồm cả chữ hoa, chữ thường, số và ký tự đặc biệt.
                </div>
              </div>

              <RgPasswordField
                label="Mật khẩu hiện tại"
                required
                value={currentPassword}
                onValueChange={setCurrentPassword}
                placeholder="Nhập mật khẩu đang sử dụng..."
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <RgPasswordField
                  label="Mật khẩu mới"
                  required
                  value={newPassword}
                  onValueChange={setNewPassword}
                  placeholder="Tối thiểu 8 ký tự..."
                />

                <RgPasswordField
                  label="Xác nhận mật khẩu mới"
                  required
                  value={confirmPassword}
                  onValueChange={setConfirmPassword}
                  placeholder="Nhập lại mật khẩu mới..."
                  error={confirmPassword && newPassword !== confirmPassword ? 'Mật khẩu xác nhận không khớp.' : undefined}
                />
              </div>

              <StickyFormFooter>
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
              </StickyFormFooter>
            </form>
          )}
        </div>
      </div>
    </PageModalSlot>
  )
}
