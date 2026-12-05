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
import { Tabs, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs'
import { FormSection, RgInput, RgPasswordField, StickyFormFooter } from '../../components/ui/FormControls'
import { SkeletonLayout } from '../../components/ui/StateBlocks'

export const ProfilePage: React.FC = () => {
  const user = useAuthStore((s) => s.user)
  const updateUser = useAuthStore((s) => s.updateUser)
  const authEpoch = useAuthStore((s) => s.authEpoch)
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
        <div className="border-t border-[var(--border-subtle)] px-6 py-3">
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'profile' | 'security')}>
            <TabsList>
              <TabsTrigger value="profile">
                <span className="inline-flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px]">badge</span>
                  <span>Thông tin cá nhân &amp; Dự án</span>
                </span>
              </TabsTrigger>
              <TabsTrigger value="security">
                <span className="inline-flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px]">lock_reset</span>
                  <span>Đổi mật khẩu tài khoản</span>
                </span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      {/* Thông báo Alert */}
      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`p-4 rounded-xl text-xs flex items-center gap-2.5 border ${
            notice.type === 'success'
              ? 'bg-emerald-500/12 text-[var(--success)] border-emerald-500/30'
              : 'bg-rose-500/12 text-[var(--danger)] border-rose-500/30'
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
            <FormSection
              title="Thông tin nhân sự & Phân quyền"
              subtitle="Đồng bộ trực tiếp với hồ sơ tài khoản trên máy chủ."
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <RgInput
                    label="Họ và tên hiển thị trong hệ thống"
                    required
                    value={profile ? fullName : ''}
                    onValueChange={setFullName}
                    placeholder="Nhập họ và tên thật..."
                    description="Họ và tên sẽ được đồng bộ lên Header, tài liệu dự án và biên bản nghiệm thu."
                  />
                </div>

                <RgInput
                  label="Email tài khoản (Chỉ đọc)"
                  type="email"
                  disabled
                  value={profile?.email || user?.email || ''}
                  className="font-mono"
                />

                <RgInput
                  label="Số điện thoại liên hệ (Chỉ đọc)"
                  disabled
                  value={userDirectory.findUser(user?.id, user?.full_name)?.phone || (user as any)?.phone || '—'}
                  title="Số điện thoại bảo mật được đồng bộ trực tiếp từ CSDL Backend"
                  className="font-mono"
                />

                <RgInput
                  label="Vai trò hệ thống"
                  disabled
                  value={profile?.roleTitle || ''}
                />

                <RgInput
                  label="Đơn vị công tác"
                  disabled
                  value={organizationText}
                />

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-[var(--foreground)]">
                    Trạng thái tài khoản
                  </span>
                  <div className="flex items-center gap-2 h-10 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] text-xs text-[var(--foreground)] font-semibold">
                    <span className={`w-2 h-2 rounded-full ${profile?.status === 'ACTIVE' ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                    <span>{!profile ? 'Chưa đọc trạng thái tài khoản' : profile.status === 'ACTIVE' ? 'Đang hoạt động (Bình thường)' : 'Đã bị khóa / Đình chỉ'}</span>
                  </div>
                </div>
              </div>
            </FormSection>

            {/* Danh sách dự án đang phụ trách thật */}
            <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
              <span className="block text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                Dự án &amp; Tuyến đường đang phụ trách ({profile?.assignedProjects.length || 0})
              </span>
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
                <div className="p-4 rounded-lg border border-dashed border-[var(--border)] text-center text-xs text-[var(--text-muted)] bg-[var(--surface-muted)]/50">
                  Tài khoản hiện chưa được phân công quản lý dự án nào trong CSDL.
                </div>
              )}
            </div>

            <StickyFormFooter>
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
            </StickyFormFooter>
          </form>
        ) : (
          <form onSubmit={handleChangePassword} className="space-y-5 max-w-xl">
            <div className="p-3.5 rounded-xl bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-xs text-[var(--foreground)] flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[20px] text-[var(--accent-ink)] shrink-0 mt-0.5">
                info
              </span>
              <div className="leading-relaxed">
                <strong>Quy định đổi mật khẩu:</strong> Mật khẩu mới phải có tối thiểu 8 ký tự, bao gồm cả chữ hoa, chữ thường, số và ký tự đặc biệt.
              </div>
            </div>

            <RgPasswordField
              label="Mật khẩu hiện tại"
              required
              value={currentPassword}
              onValueChange={setCurrentPassword}
              placeholder="Nhập mật khẩu hiện tại..."
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

            <ProfilePasswordRecovery onResult={(success,message)=>{triggerNotice(success?'success':'error',message);if(success){setCurrentPassword('');setNewPassword('');setConfirmPassword('')}}} />
            <StickyFormFooter>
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
            </StickyFormFooter>
          </form>
        )}
      </div>
    </div>
  )
}
