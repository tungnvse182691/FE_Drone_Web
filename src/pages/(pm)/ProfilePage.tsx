import { ProfilePasswordRecovery, useProfilePasswordState } from '../../components/common/ProfilePasswordRecovery'
import React, { useState, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { isOfficeRead, warmOfficeQuery } from '../../api/officeWarmup'
import { webQueryClient } from '../../api/queryClient'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { profileService, UserProfileFact } from '../../api/services/profileService'
import { userDirectory } from '../../api/services/userDirectory'
import { apiClient } from '../../api/client'
import { projectContactsQuery } from '../../api/services/projectQueries'

const profileQuery = (epoch: number, id?: string, role?: string) => ({
  queryKey: ['user-profile', epoch, id, role] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => profileService.getProfile(signal),
})

const organizationQuery = (actor: readonly [number, string | undefined, string | undefined], profile?: UserProfileFact | null) => ({
  queryKey: ['profile-organization', ...actor, profile?.assignedProjects.map(project => project.id)] as const,
  queryFn: async ({ signal }: { signal: AbortSignal }) => {
    if (!profile) throw new Error('Chưa đọc được hồ sơ tài khoản.')
    const id = profile.userId
    if (actor[2] === RoleCode.SUPERVISOR) {
      const { data } = await apiClient.get<{ organization?: string | null }>(`/users/${id}/organization`, { signal })
      return data.organization ?? null
    }
    // PM reads their organization through the projects they are assigned to.
    for (const project of profile.assignedProjects) {
      signal.throwIfAborted()
      const contactsQuery = projectContactsQuery(actor, project.id)
      const contacts = await (isOfficeRead(signal) ? warmOfficeQuery(contactsQuery, signal) : webQueryClient.fetchQuery(contactsQuery))
      const own = contacts.find(contact => contact.userId?.toLowerCase() === id.toLowerCase())
      if (own) return own.organization ?? null
    }
    return null
  },
  enabled: !!profile,
})

export async function warmOfficeMenu(signal: AbortSignal) {
  const { authEpoch, user } = useAuthStore.getState()
  const profile = await warmOfficeQuery(profileQuery(authEpoch, user?.id, user?.role), signal)
  if (profile.userId !== user?.id) throw new Error('Hồ sơ trả về không khớp tài khoản.')
  await warmOfficeQuery(organizationQuery([authEpoch, user.id, user.role], profile), signal)
}

export const ProfilePage: React.FC = () => {
  const { user, updateUser, authEpoch } = useAuthStore()
  const isSupervisor = user?.role === RoleCode.SUPERVISOR

  const passwordState = useProfilePasswordState()
  const [activeTab, setActiveTab] = useState<'profile' | 'security'>('profile')
  const queryClient = useQueryClient()
  const options = profileQuery(authEpoch, user?.id, user?.role)
  const profileRead = useQuery(options)
  const loading = profileRead.isPending
  const [saving, setSaving] = useState<boolean>(false)
  const profile = profileRead.data?.userId === user?.id ? profileRead.data ?? null : null
  // Đơn vị công tác: GET /users/{id}/organization (BE; null = chưa nhập). Không dùng chuỗi cố định.
  const organization = useQuery(organizationQuery([authEpoch, user?.id, user?.role], profile))
  const organizationText = !profile ? 'Chưa có thông tin đơn vị công tác'
    : organization.isError ? (organization.error as { response?: { status?: number } })?.response?.status === 403
      ? 'Không có quyền xem đơn vị công tác' : 'Không tải được đơn vị công tác'
    : organization.isPending ? 'Đang đọc đơn vị công tác…'
    : organization.data || 'Chưa nhập đơn vị công tác'

  // Chỉnh sửa hồ sơ
  const [nameEdit, setNameEdit] = useState<{ epoch: number; profile: UserProfileFact; name: string }>()
  const currentEdit = nameEdit?.epoch === authEpoch && nameEdit.profile.userId === profile?.userId ? nameEdit : undefined
  const fullName = currentEdit?.name ?? profile?.displayName ?? ''
  const setFullName = (name: string) => {
    if (profile) setNameEdit({ epoch: authEpoch, profile: currentEdit?.profile ?? profile, name })
  }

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
    if (profileRead.isError) {
      triggerNotice('error','Không tải được hồ sơ từ máy chủ. Hãy tải lại trước khi sửa.')
    }
  }, [profileRead.errorUpdatedAt])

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
      const original = currentEdit?.profile ?? profile
      const updated = await profileService.updateProfile({
        displayName: trimmed,
        email: original.email || user?.email,
        expectedRowVersion: original.rowVersion
      })
      if (useAuthStore.getState().authEpoch !== authEpoch) return
      await queryClient.cancelQueries({ queryKey: options.queryKey, exact: true })
      if (useAuthStore.getState().authEpoch !== authEpoch) return
      queryClient.setQueryData(options.queryKey, updated)
      setNameEdit(undefined)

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

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      {/* Banner hồ sơ */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="h-32 bg-[#FEF5EF] border-b border-[#EADFD7] relative p-6 flex items-end">
          <div className="absolute top-4 right-4">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                isSupervisor
                  ? 'bg-purple-500/20 text-purple-200 border border-purple-400/40 backdrop-blur-xs'
                  : 'bg-amber-500/20 text-amber-200 border border-amber-400/40 backdrop-blur-xs'
              }`}
            >
              {profile?.roleTitle || (isSupervisor ? 'Kỹ sư Giám sát (SUP)' : 'Chỉ huy trưởng (PM)')}
            </span>
          </div>
        </div>

        <div className="px-6 pb-6 pt-0 relative flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 -mt-12">
          <div className="flex items-end gap-4">
            <div className="w-24 h-24 rounded-full bg-[#FEE9D5] border-4 border-white text-[#A94109] font-bold text-2xl flex items-center justify-center ring-2 ring-brand-gold/40 shadow-md font-mono shrink-0">
              {initials}
            </div>
            <div className="mb-1">
              <h1 className="text-xl font-bold text-slate-900 font-headline">
                {profile?.displayName || user?.full_name || 'Nhân sự Hoàng Hải'}
              </h1>
              <p className="text-xs text-slate-500 font-mono">{profile?.email || user?.email}</p>
              <p className="text-xs text-slate-500 mt-0.5">{organizationText}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className={`w-2 h-2 rounded-full ${profile?.status === 'ACTIVE' ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
              <span>{!profile ? 'Chưa đọc trạng thái tài khoản' : profile.status === 'ACTIVE' ? 'Đang hoạt động (Bình thường)' : 'Đã bị khóa / Đình chỉ'}</span>
            </span>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="flex border-t border-slate-200 px-6 bg-slate-50/50">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`py-3 px-4 text-xs font-bold transition-colors border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'profile'
                ? 'border-[#F47C20] text-[#A94109]'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">badge</span>
            <span>Thông tin cá nhân &amp; Dự án</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`py-3 px-4 text-xs font-bold transition-colors border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'security'
                ? 'border-[#F47C20] text-[#A94109]'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">lock_reset</span>
            <span>Đổi mật khẩu tài khoản</span>
          </button>
        </div>
      </div>

      {/* Thông báo Alert */}
      {notice && (
        <div
          className={`p-4 rounded-xl text-xs flex items-center gap-2.5 border animate-in fade-in duration-150 ${
            notice.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          <span className="material-symbols-outlined text-[18px] shrink-0">
            {notice.type === 'success' ? 'check_circle' : 'error'}
          </span>
          <span className="font-medium text-sm">{notice.message}</span>
        </div>
      )}

      {/* Nội dung theo Tab */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-slate-400 gap-2">
            <span className="material-symbols-outlined text-[36px] animate-spin text-brand-gold">
              progress_activity
            </span>
            <span className="text-xs">Đang tải thông tin hồ sơ từ CSDL Backend...</span>
          </div>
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
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:border-brand-gold focus:ring-1 focus:ring-brand-gold/30"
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
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-xs font-semibold"
                    >
                      <span className="material-symbols-outlined text-[16px] text-brand-gold">
                        route
                      </span>
                      <span>{proj.name}</span>
                      {proj.code && (
                        <span className="text-[11px] text-amber-700 font-mono">({proj.code})</span>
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
            <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-[#C44D0A] hover:bg-[#A83E08] text-white text-xs font-bold flex items-center gap-2 shadow-xs transition cursor-pointer disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]">save</span>
                <span>{saving ? 'Đang lưu...' : 'Lưu Họ và Tên'}</span>
              </button>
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
                  className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-brand-gold"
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
                    className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-brand-gold"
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
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-brand-gold"
                  placeholder="Nhập lại mật khẩu mới..."
                />
              </div>
            </div>

              <ProfilePasswordRecovery onResult={(success,message)=>{triggerNotice(success?'success':'error',message);if(success){setCurrentPassword('');setNewPassword('');setConfirmPassword('')}}} />
            <div className="pt-3">
              <button
                type="submit"
                disabled={saving || passwordState.locked}
                className="px-5 py-2.5 rounded-lg bg-[#C44D0A] hover:bg-[#A83E08] text-white text-xs font-bold flex items-center gap-2 shadow-xs transition cursor-pointer disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]">key</span>
                <span>{saving ? 'Đang cập nhật...' : 'Cập nhật mật khẩu mới'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
