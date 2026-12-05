import { ProfilePasswordRecovery, useProfilePasswordState } from '../../components/common/ProfilePasswordRecovery'
import React, { useState, useEffect } from 'react'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { profileService, UserProfileFact } from '../../api/services/profileService'
import { userDirectory } from '../../api/services/userDirectory'
import { apiClient } from '../../api/client'
import { projectService } from '../../api/services/projectService'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button as ArcButton } from '@/components/arc/button/button'
import { SkeletonLayout } from '../../components/ui/StateBlocks'

export const ProfilePage: React.FC = () => {
  const { user, updateUser, authEpoch } = useAuthStore()
  const isSupervisor = user?.role === RoleCode.SUPERVISOR

  const passwordState = useProfilePasswordState()
  const [activeTab, setActiveTab] = useState<'profile' | 'security'>('profile')
  const [loading, setLoading] = useState<boolean>(false)
  const [saving, setSaving] = useState<boolean>(false)
  const [profileRead, setProfile] = useState<{ epoch: number; value: UserProfileFact } | null>(null)
  const profile = profileRead?.epoch === authEpoch && profileRead.value.userId === user?.id ? profileRead.value : null
  // Đơn vị công tác: GET /users/{id}/organization (BE; null = chưa nhập). Không dùng chuỗi cố định.
  const [organizationRead, setOrganization] = useState<{ profile: UserProfileFact; value: string | null; error: string } | null>(null)
  const organization = organizationRead?.profile === profile ? organizationRead : null
  useEffect(() => {
    if (!profile) { setOrganization(null); return }
    const id = profile.userId
    const controller = new AbortController()
    setOrganization(null)
    const read: Promise<string | null> = isSupervisor
      ? apiClient.get<{ organization?: string | null }>(`/users/${id}/organization`, { signal: controller.signal }).then((r) => r.data.organization ?? null)
      // PM không được đọc /users/{id}/organization (403): lấy đơn vị công tác hiện hành của chính mình từ member-contacts của các dự án đang tham gia.
      : (async () => {
          for (const project of profile.assignedProjects) {
            controller.signal.throwIfAborted()
            const contacts = await projectService.fetchMemberContacts(project.id, controller.signal)
            const own = contacts.find(contact => contact.userId?.toLowerCase() === id.toLowerCase())
            if (own) return own.organization ?? null
          }
          return null
        })()
    read.then(value => { if (!controller.signal.aborted) setOrganization({ profile, value, error: '' }) })
      .catch(error => { if (!controller.signal.aborted) setOrganization({ profile, value: null, error: error?.response?.status === 403 ? 'Không có quyền xem đơn vị công tác' : 'Không tải được đơn vị công tác' }) })
    return () => controller.abort()
  }, [profile, isSupervisor])
  const organizationText = !profile ? 'Chưa có thông tin đơn vị công tác' : organization ? (organization.value || organization.error || 'Chưa nhập đơn vị công tác') : 'Đang đọc đơn vị công tác…'

  // Chỉnh sửa hồ sơ
  const [fullName, setFullName] = useState<string>('')

  // Đổi mật khẩu
  const [currentPassword, setCurrentPassword] = useState<string>('')
  const [newPassword, setNewPassword] = useState<string>('')
  const [confirmPassword, setConfirmPassword] = useState<string>('')
  const [showCurrentPass, setShowCurrentPass] = useState<boolean>(false)
  const [showNewPass, setShowNewPass] = useState<boolean>(false)

  // Thông báo
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const triggerNotice = (type: 'success' | 'error', message: string) => {
    setNotice({ type, message })
    setTimeout(() => setNotice(null), 4500)
  }

  useEffect(() => {
    let isMounted = true
    setLoading(true)

    profileService
      .getProfile()
      .then((prof) => {
        if (!isMounted || useAuthStore.getState().authEpoch !== authEpoch) return
        setProfile({ epoch: authEpoch, value: prof })
        setFullName(prof.displayName)
      })
      .catch((err) => {
        if (!isMounted) return
        console.error('Lỗi khi tải thông tin profile từ Backend:', err)
        setProfile(null)
        triggerNotice('error','Không tải được hồ sơ từ máy chủ. Hãy tải lại trước khi sửa.')
      })
      .finally(() => {
        if (isMounted) setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [user, authEpoch])

  // Lưu thông tin cá nhân lên CSDL Backend (API-048)
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile || saving) return

    const trimmed = fullName.trim()
    if (!trimmed || trimmed.length>200) {
      triggerNotice('error', 'Họ và tên không được để trống.')
      return
    }

    try {
      setSaving(true)
      const updated = await profileService.updateProfile({
        displayName: trimmed,
        email: profile.email || user?.email,
        expectedRowVersion: profile.rowVersion
      })
      if (useAuthStore.getState().authEpoch !== authEpoch) return
      setProfile({ epoch: authEpoch, value: updated })
      setFullName(updated.displayName)

      updateUser({
        full_name: updated.displayName,
        displayName: updated.displayName
      } as any)

      triggerNotice('success', `Đã cập nhật Họ và tên thành [${updated.displayName}] trên CSDL thành công!`)
    } catch (err: any) {
      console.error('Lỗi khi cập nhật profile:', err)
      const data = err?.response?.data
      const msg = data?.detail || data?.title || err?.message || 'Lỗi khi cập nhật thông tin hồ sơ.'
      triggerNotice('error', msg)
    } finally {
      setSaving(false)
    }
  }

  // Đổi mật khẩu qua Backend (API-004)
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
      triggerNotice('error', err?.message || 'Lỗi khi đổi mật khẩu.')
    } finally {
      setSaving(false)
    }
  }

  const initials =
    ((profile && fullName) || profile?.displayName || user?.full_name || 'HH')
      .split(' ')
      .filter(Boolean)
      .slice(-2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || 'HH'

  const basePath = isSupervisor ? '/sup' : '/pm'

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <PageHeader
        breadcrumbs={[
          { label: 'Trang chủ', to: `${basePath}/dashboard` },
          { label: 'Hồ sơ cá nhân' }
        ]}
        title="Hồ sơ cá nhân & Bảo mật"
      />

      {/* Banner hồ sơ */}
      <div className="rg-holo-card rounded-xl overflow-hidden">
        <div className="h-24 bg-gradient-to-r from-[#f97316]/25 via-[#fb923c]/10 to-transparent border-b border-white/10 relative p-6 flex items-end">
          <div className="absolute top-4 right-4">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border ${
                isSupervisor
                  ? 'bg-purple-500/20 text-purple-300 border-purple-400/40'
                  : 'bg-orange-500/20 text-orange-300 border-orange-400/40'
              }`}
            >
              {profile?.roleTitle || (isSupervisor ? 'Kỹ sư Giám sát (SUP)' : 'Chỉ huy trưởng (PM)')}
            </span>
          </div>
        </div>

        <div className="px-6 pb-6 pt-0 relative flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 -mt-10">
          <div className="flex items-end gap-4">
            <div className="w-20 h-20 rounded-full bg-orange-500/20 border-2 border-orange-500 text-orange-400 font-bold text-2xl flex items-center justify-center shadow-md font-mono shrink-0">
              {initials}
            </div>
            <div className="mb-1">
              <h2 className="text-xl font-bold font-headline">
                {profile?.displayName || user?.full_name || 'Nhân sự Hoàng Hải'}
              </h2>
              <p className="text-xs opacity-75 font-mono">{profile?.email || user?.email}</p>
              <p className="text-xs opacity-70 mt-0.5">{organizationText}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <span className={`w-2 h-2 rounded-full ${profile?.status === 'ACTIVE' ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
              <span>{!profile ? 'Chưa đọc trạng thái tài khoản' : profile.status === 'ACTIVE' ? 'Đang hoạt động (Bình thường)' : 'Đã bị khóa / Đình chỉ'}</span>
            </span>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="flex border-t border-white/10 px-6 py-3">
          <div className="inline-flex items-center gap-1.5 flex-wrap">
            <ArcButton
              type="button"
              size="sm"
              variant={activeTab === 'profile' ? 'primary' : 'secondary'}
              onClick={() => setActiveTab('profile')}
              className="gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">badge</span>
              <span>Thông tin cá nhân &amp; Dự án</span>
            </ArcButton>
            <ArcButton
              type="button"
              size="sm"
              variant={activeTab === 'security' ? 'primary' : 'secondary'}
              onClick={() => setActiveTab('security')}
              className="gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">lock_reset</span>
              <span>Đổi mật khẩu tài khoản</span>
            </ArcButton>
          </div>
        </div>
      </div>

      {/* Thông báo Alert */}
      {notice && (
        <div
          className={`p-4 rounded-xl text-xs flex items-center gap-2.5 border ${
            notice.type === 'success'
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
              : 'bg-rose-500/10 text-rose-300 border-rose-500/30'
          }`}
        >
          <span className="material-symbols-outlined text-[18px] shrink-0">
            {notice.type === 'success' ? 'check_circle' : 'error'}
          </span>
          <span className="font-medium text-sm">{notice.message}</span>
        </div>
      )}

      {/* Nội dung theo Tab */}
      <div className="rg-holo-card rounded-xl p-6">
        {loading ? (
          <SkeletonLayout variant="detail" />
        ) : activeTab === 'profile' ? (
          <form onSubmit={handleSaveProfile} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Họ và tên hiển thị trong hệ thống <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={profile ? fullName : ''}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-sm font-semibold text-[var(--foreground)] focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]"
                  placeholder="Nhập họ và tên thật..."
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Họ và tên sẽ được đồng bộ lên Header, tài liệu dự án và biên bản nghiệm thu.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Email tài khoản (Chỉ đọc)
                </label>
                <input
                  type="email"
                  disabled
                  value={profile?.email || user?.email || ''}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-xs text-slate-500 bg-slate-100 font-mono cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Số điện thoại liên hệ (Chỉ đọc)
                </label>
                <input
                  type="text"
                  disabled
                  value={userDirectory.findUser(user?.id, user?.full_name)?.phone || (user as any)?.phone || '—'}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-xs text-slate-700 bg-slate-100 font-mono cursor-not-allowed"
                  title="Số điện thoại bảo mật được đồng bộ trực tiếp từ CSDL Backend"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Vai trò hệ thống
                </label>
                <input
                  type="text"
                  disabled
                  value={profile?.roleTitle || ''}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-xs text-slate-700 bg-slate-100 cursor-not-allowed font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Đơn vị công tác
                </label>
                <input
                  type="text"
                  disabled
                  value={organizationText}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-xs text-slate-600 bg-slate-100 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Trạng thái tài khoản
                </label>
                <div className="flex items-center gap-2 h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-emerald-700 font-bold">
                  <span className={`w-2 h-2 rounded-full ${profile?.status === 'ACTIVE' ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                  <span>{!profile ? 'Chưa đọc trạng thái tài khoản' : profile.status === 'ACTIVE' ? 'Đang hoạt động (Bình thường)' : 'Đã bị khóa / Đình chỉ'}</span>
                </div>
              </div>
            </div>

            {/* Danh sách dự án đang phụ trách thật */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Dự án &amp; Tuyến đường đang phụ trách ({profile?.assignedProjects.length || 0})
              </label>
              {profile?.assignedProjects && profile.assignedProjects.length > 0 ? (
                <div className="flex flex-wrap gap-2.5">
                  {profile.assignedProjects.map((proj) => (
                    <span
                      key={proj.id}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[var(--accent-subtle)] text-[var(--accent-ink)] border border-[var(--accent-border)] text-xs font-semibold"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        route
                      </span>
                      <span>{proj.name}</span>
                      {proj.code && (
                        <span className="text-[11px] opacity-80 font-mono">({proj.code})</span>
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-lg border border-dashed border-slate-200 text-center text-xs text-slate-400 bg-slate-50/50">
                  Tài khoản hiện chưa được phân công quản lý dự án nào trong CSDL.
                </div>
              )}
            </div>

            {/* Nút lưu thay đổi */}
            <div className="pt-4 flex items-center justify-end gap-3 border-t border-[var(--border)]">
              <ArcButton
                type="submit"
                size="sm"
                loading={saving}
                disabled={saving}
                className="gap-2"
              >
                <span className="material-symbols-outlined text-[18px]">save</span>
                <span>{saving ? 'Đang lưu...' : 'Lưu Họ và Tên'}</span>
              </ArcButton>
            </div>
          </form>
        ) : (
          <form onSubmit={handleChangePassword} className="space-y-5 max-w-xl">
            <div className="p-3.5 rounded-lg bg-blue-50/70 border border-blue-200 text-xs text-blue-900 flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[20px] text-blue-600 shrink-0 mt-0.5">
                info
              </span>
              <div className="leading-relaxed">
                <strong>Quy định đổi mật khẩu:</strong> Mật khẩu mới phải có tối thiểu 8 ký tự, bao gồm cả chữ hoa, chữ thường, số và ký tự đặc biệt.
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Mật khẩu hiện tại <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showCurrentPass ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--accent)]"
                  placeholder="Nhập mật khẩu hiện tại..."
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPass(!showCurrentPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {showCurrentPass ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Mật khẩu mới <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showNewPass ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--accent)]"
                    placeholder="Tối thiểu 8 ký tự..."
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass(!showNewPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {showNewPass ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Xác nhận mật khẩu mới <span className="text-rose-500">*</span>
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--accent)]"
                  placeholder="Nhập lại mật khẩu mới..."
                />
              </div>
            </div>

              <ProfilePasswordRecovery onResult={(success,message)=>{triggerNotice(success?'success':'error',message);if(success){setCurrentPassword('');setNewPassword('');setConfirmPassword('')}}} />
            <div className="pt-3">
              <ArcButton
                type="submit"
                size="sm"
                loading={saving}
                disabled={saving || passwordState.locked}
                className="gap-2"
              >
                <span className="material-symbols-outlined text-[18px]">key</span>
                <span>{saving ? 'Đang cập nhật...' : 'Cập nhật mật khẩu mới'}</span>
              </ArcButton>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
