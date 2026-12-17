import './officeSupport.css'
import { ArrowUpRight } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { ProfilePasswordRecovery, useProfilePasswordState } from '../../components/common/ProfilePasswordRecovery'
import { SelfPhoneNumberForm } from '../../components/common/SelfPhoneNumberForm'
import React, { useState, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { profileService, UserProfileFact } from '../../api/services/profileService'
import { apiClient } from '../../api/client'
import { projectService } from '../../api/services/projectService'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs'
import { FormSection, RgInput, RgPasswordField, RgSearchField, StickyFormFooter } from '../../components/ui/FormControls'
import { SkeletonLayout } from '../../components/ui/StateBlocks'

export const ProfilePage: React.FC = () => {
  const user = useAuthStore((s) => s.user)
  const updateUser = useAuthStore((s) => s.updateUser)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const queryClient = useQueryClient()
  const isSupervisor = user?.role === RoleCode.SUPERVISOR

  const [params] = useSearchParams()
  const [projectSearch, setProjectSearch] = useState('')
  const passwordState = useProfilePasswordState()
  const [activeTab, setActiveTab] = useState<'profile' | 'security'>('profile')
  const [saving, setSaving] = useState<boolean>(false)
  const profileKey = ['profile-me', authEpoch, user?.id, user?.role] as const
  const profileQuery = useQuery({
    queryKey: profileKey,
    enabled: !!user?.id,
    staleTime: 60_000,
    queryFn: ({ signal }) => profileService.getProfile(signal),
  })
  const loading = profileQuery.isPending
  const profile =
    profileQuery.data && profileQuery.data.userId === user?.id ? profileQuery.data : null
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
    if (profile) {
      setFullName(profile.displayName)
    }
  }, [profile?.userId, profile?.displayName])

  useEffect(() => {
    if (profileQuery.isError) {
      console.error('Lỗi khi tải thông tin profile từ Backend:', profileQuery.error)
      triggerNotice('error', 'Không tải được hồ sơ từ máy chủ. Hãy tải lại trước khi sửa.')
    }
  }, [profileQuery.isError, profileQuery.error])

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
      queryClient.setQueryData(profileKey, updated)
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
    (profile?.displayName || user?.full_name || 'HH')
      .split(' ')
      .filter(Boolean)
      .slice(-2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || 'HH'

  const basePath = isSupervisor ? '/sup' : '/pm'

  const selectedProjectId = params.get('projectId')?.toLowerCase()
  const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim()
  const projectQueryText = normalize(projectSearch)
  const projects = profile?.assignedProjects.filter(project =>
    (!selectedProjectId || selectedProjectId === 'all' || project.id.toLowerCase() === selectedProjectId) &&
    normalize(`${project.name} ${project.code ?? ''}`).includes(projectQueryText),
  ) ?? []
  const status = !profile ? 'Chưa đọc trạng thái' : profile.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đã bị khóa / đình chỉ'

  return (
    <div className="office-support">
      <PageHeader
        breadcrumbs={[
          { label: 'Trang chủ', to: `${basePath}/dashboard` },
          { label: 'Hồ sơ cá nhân' }
        ]}
        title="Hồ sơ cá nhân & Bảo mật"
      />

      <div className="office-profile-layout">
        <section className="office-support-panel office-profile-identity" aria-labelledby="profile-identity-title">
          <div className="flex items-center gap-3">
            <span className="office-profile-avatar" aria-hidden="true">{initials}</span>
            <div className="min-w-0">
              <h2 id="profile-identity-title">{profile?.displayName || user?.full_name || 'Hồ sơ tài khoản'}</h2>
              <p className="office-support-meta">{profile?.email || user?.email}</p>
            </div>
          </div>
          <dl className="office-profile-facts">
            <div><dt>Đơn vị</dt><dd>{organizationText}</dd></div>
            <div><dt>Vai trò</dt><dd>{profile?.roleTitle || (isSupervisor ? 'Giám sát' : 'Chỉ huy trưởng')}</dd></div>
            <div><dt>Trạng thái</dt><dd>{status}</dd></div>
          </dl>
          <Link className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-[var(--accent-ink)]" to={`${basePath}/projects`}>
            Danh mục dự án <ArrowUpRight aria-hidden="true" size={16} />
          </Link>
        </section>
        <section className="office-support-panel" aria-labelledby="profile-projects-title">
          <div className="office-support-head"><h2 id="profile-projects-title">Quyền truy cập dự án</h2></div>
          {loading ? <SkeletonLayout variant="table" /> : profileQuery.isError ? (
            <div className="office-support-empty">
              <p role="alert">Không tải được danh sách dự án.</p>
              <ArcButton type="button" size="sm" variant="secondary" className="mt-3" onClick={() => void profileQuery.refetch()}>Tải lại</ArcButton>
            </div>
          ) : (
            <>
              <div className="office-support-tools">
                <RgSearchField aria-label="Tìm dự án" placeholder="Tìm theo tên hoặc mã dự án" value={projectSearch} onValueChange={setProjectSearch} />
              </div>
              {projects.length ? (
                <>
                  <div className="office-support-row office-support-columns" aria-hidden="true"><span>STT</span><span>Dự án</span><span /></div>
                  {projects.map((project, index) => (
                    <Link className="office-support-row" key={project.id} to={`${basePath}/projects/${encodeURIComponent(project.id)}`}>
                      <span className="office-support-number" aria-label={`STT ${index + 1}`}>{index + 1}</span>
                      <span>
                        <strong className="office-support-title">{project.name}</strong>
                        {project.code && <span className="office-support-meta office-support-code">{project.code}</span>}
                      </span>
                      <ArrowUpRight className="office-support-arrow text-[var(--text-secondary)]" size={16} aria-hidden="true" />
                    </Link>
                  ))}
                </>
              ) : <p className="office-support-empty">{projectSearch ? 'Không có dự án phù hợp.' : 'Chưa có dự án trong phạm vi này.'}</p>}
            </>
          )}
        </section>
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

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'profile' | 'security')}>
        <TabsList aria-label="Hồ sơ cá nhân và bảo mật">
          <TabsTrigger value="profile">Thông tin cá nhân</TabsTrigger>
          <TabsTrigger value="security">Đổi mật khẩu tài khoản</TabsTrigger>
        </TabsList>
        <TabsContent value="profile" className="office-support-panel p-4 sm:p-5">
        {loading ? (
          <SkeletonLayout variant="detail" />
        ) : (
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
                  label="Vai trò hệ thống"
                  disabled
                  value={profile?.roleTitle || ''}
                />

                <div className="md:col-span-2">
                  <SelfPhoneNumberForm />
                </div>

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

            <StickyFormFooter>
              <ArcButton
                type="submit"
                size="sm"
                loading={saving}
                disabled={saving || !profile}
                className="gap-2"
              >
                <span className="material-symbols-outlined text-[18px]">save</span>
                <span>{saving ? 'Đang lưu...' : 'Lưu Họ và Tên'}</span>
              </ArcButton>
            </StickyFormFooter>
          </form>
        )}
        </TabsContent>
        <TabsContent value="security" className="office-support-panel p-4 sm:p-5">
        {loading ? <SkeletonLayout variant="detail" /> : (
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
                disabled={saving || !profile || passwordState.locked}
                className="gap-2"
              >
                <span className="material-symbols-outlined text-[18px]">key</span>
                <span>{saving ? 'Đang cập nhật...' : 'Cập nhật mật khẩu mới'}</span>
              </ArcButton>
            </StickyFormFooter>
          </form>
        )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
