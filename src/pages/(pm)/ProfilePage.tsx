import '../../features/admin-v2/admin.css'
import { ArrowUpRight, KeyRound, LogOut, Pencil } from 'lucide-react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ProfilePasswordRecovery, useProfilePasswordState } from '../../components/common/ProfilePasswordRecovery'
import { SelfPhoneNumberForm } from '../../components/common/SelfPhoneNumberForm'
import React, { useState, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { profileQuery as profileQueryOptions, profileService, UserProfileFact } from '../../api/services/profileService'
import { apiClient } from '../../api/client'
import { projectService } from '../../api/services/projectService'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgInput, RgPasswordField, RgSearchField, StickyFormFooter } from '../../components/ui/FormControls'
import { ErrorState, SkeletonLayout } from '../../components/ui/StateBlocks'
import { adminError, adminSearch } from '../../features/admin-v2/adminPresentation'
import { ControlDialog } from '../(sup)/system-control/ControlDialog'

export const ProfilePage: React.FC = () => {
  const epoch = useAuthStore(s => s.authEpoch)
  return <ProfileWorkspace key={epoch} />
}

const ProfileWorkspace: React.FC = () => {
  const user = useAuthStore((s) => s.user)
  const updateUser = useAuthStore((s) => s.updateUser)
  const logout = useAuthStore(s => s.logout)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const queryClient = useQueryClient()
  const isSupervisor = user?.role === RoleCode.SUPERVISOR

  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const confirmingLogout = location.state?.profileLogoutEpoch === authEpoch
  const [projectSearch, setProjectSearch] = useState('')
  const passwordState = useProfilePasswordState()
  const dialog = params.get('profileTab')
  const setDialog = (value?: 'security' | 'edit') => {
    setNotice(null)
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    const next = new URLSearchParams(params)
    if (value) next.set('profileTab', value)
    else next.delete('profileTab')
    setParams(next, { replace: true })
  }
  const [saving, setSaving] = useState<boolean>(false)
  const profileQuery = useQuery({
    ...profileQueryOptions(authEpoch, user?.id, user?.role),
    enabled: !!user?.id,
    staleTime: 60_000,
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
  const [nameDraft, setNameDraft] = useState<{ userId: string; value: string } | null>(null)
  const fullName = profile && nameDraft?.userId === profile.userId ? nameDraft.value : profile?.displayName ?? ''

  // Đổi mật khẩu
  const [currentPassword, setCurrentPassword] = useState<string>('')
  const [newPassword, setNewPassword] = useState<string>('')
  const [confirmPassword, setConfirmPassword] = useState<string>('')

  // Thông báo
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const triggerNotice = (type: 'success' | 'error', message: string) => {
    setNotice({ type, message })
  }
  useEffect(() => {
    if (notice?.type !== 'success') return
    const timer = window.setTimeout(() => setNotice(null), 4500)
    return () => window.clearTimeout(timer)
  }, [notice])

  // Lưu thông tin cá nhân lên CSDL Backend (API-048)
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile || profileQuery.isError || saving) return

    const trimmed = fullName.trim()
    if (!trimmed || trimmed.length > 200) {
      triggerNotice('error', 'Họ và tên cần từ 1 đến 200 ký tự.')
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
      queryClient.setQueryData(profileQueryOptions(authEpoch, user?.id, user?.role).queryKey, updated)
      setNameDraft(null)

      updateUser({
        full_name: updated.displayName,
        displayName: updated.displayName
      } as any)

      triggerNotice('success', 'Đã lưu thông tin cá nhân.')
    } catch (err: any) {
      if (useAuthStore.getState().authEpoch !== authEpoch) return
      if (err?.response?.status === 409 || err?.response?.status === 412 ||
          err?.message === 'Hồ sơ đã thay đổi hoặc yêu cầu xung đột. Tải lại trang và đối chiếu trước khi lưu tiếp.') {
        const fresh = await profileQuery.refetch()
        if (useAuthStore.getState().authEpoch !== authEpoch) return
        triggerNotice('error', fresh.isSuccess
          ? 'Hồ sơ đã thay đổi. Kiểm tra tên hiển thị rồi lưu lại nếu cần.'
          : 'Hồ sơ đã thay đổi. Hãy tải lại phiên bản mới trước khi lưu.')
        return
      }
      triggerNotice('error', adminError(err, 'Không xác nhận được cập nhật hồ sơ. Kiểm tra lại trước khi lưu tiếp.'))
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

  const displayName = (profile?.username ? profile.displayName : '') || user?.full_name || 'Hồ sơ tài khoản'
  const initials = displayName.trim().split(/\s+/).slice(-2).map(word => word[0]?.toUpperCase()).join('')
  const basePath = isSupervisor ? '/sup' : '/pm'
  const selectedProjectId = params.get('projectId')?.toLowerCase()
  const scoped = !!selectedProjectId && selectedProjectId !== 'all'
  const query = adminSearch(projectSearch)
  const projects = profile?.assignedProjects.filter(project =>
    (!scoped || project.id.toLowerCase() === selectedProjectId) &&
    adminSearch(project.name + ' ' + (project.code ?? '')).includes(query),
  ) ?? []
  const status = profile?.status === 'ACTIVE' ? 'Đang hoạt động' : profile?.status === 'SUSPENDED' ? 'Đã đình chỉ' : 'Chưa xác định'
  const feedback = notice && <p className="lane-feedback" role={notice.type === 'error' ? 'alert' : 'status'}>{notice.message}</p>
  const errorState = <ErrorState title="Không tải được hồ sơ"
    message={adminError(profileQuery.error, 'Hãy thử tải lại hồ sơ từ máy chủ.')}
    onRetry={() => void profileQuery.refetch()} />

  return (
    <div className="lane-admin">
      <PageHeader breadcrumbs={[{ label: 'Trang chủ', to: basePath + '/dashboard' }, { label: 'Hồ sơ cá nhân' }]}
        title="Hồ sơ cá nhân" />
      <div className="office-profile-layout">
        <section className="lane-panel office-person-card" aria-labelledby="profile-identity-title">
          <header>
            <span className="lane-avatar" aria-hidden="true">{initials}</span>
            <div>
              <h2 id="profile-identity-title">{displayName}</h2>
              <p>{profile?.email || user?.email}</p>
            </div>
          </header>
          <dl>
            <div><dt>Đơn vị</dt><dd>{organizationText}</dd></div>
            <div><dt>Vai trò</dt><dd>{profile?.roleTitle || (isSupervisor ? 'Giám sát' : 'Chỉ huy trưởng')}</dd></div>
            <div><dt>Trạng thái</dt><dd>{status}</dd></div>
          </dl>
          <Link className="lane-project-link" to={basePath + '/projects'}>
            Danh mục dự án <ArrowUpRight aria-hidden="true" size={16} />
          </Link>
          <div className="lane-actions">
            {profileQuery.isSuccess && profile && <>
              <ArcButton type="button" size="sm" variant="secondary" aria-haspopup="dialog" onClick={() => {
                setNameDraft(null)
                setDialog('edit')
              }}><Pencil size={15} aria-hidden="true" /> Chỉnh sửa hồ sơ</ArcButton>
              <ArcButton type="button" size="sm" variant="secondary" aria-haspopup="dialog" onClick={() => setDialog('security')}>
                <KeyRound size={15} aria-hidden="true" /> Đổi mật khẩu
              </ArcButton>
            </>}
            <ArcButton type="button" size="sm" variant="secondary" aria-haspopup="dialog" disabled={saving} onClick={() => {
              navigate({ pathname: location.pathname, search: location.search }, { state: { profileLogoutEpoch: authEpoch } })
            }}><LogOut size={15} aria-hidden="true" /> Đăng xuất</ArcButton>
          </div>
        </section>
        <section className="lane-panel office-profile-projects" aria-labelledby="profile-projects-title">
          <header className="lane-section-head"><h2 id="profile-projects-title">Quyền truy cập dự án</h2></header>
          {loading ? <SkeletonLayout variant="table" /> : profileQuery.isError ? errorState : <>
            <div className="sup-admin-filter">
              <RgSearchField label="Tìm dự án" placeholder="Tìm theo tên hoặc mã dự án" value={projectSearch} onValueChange={setProjectSearch} />
            </div>
            {projects.length ? <>
              <div className="office-project-columns lane-column-label" aria-hidden="true"><span>STT</span><span>Dự án</span><span /></div>
              {projects.map((project, index) => <Link className="office-project-columns office-project-row" key={project.id}
                to={basePath + '/projects/' + encodeURIComponent(project.id)}>
                <span className="pm-stt" aria-label={`STT ${index + 1}`}>{index + 1}</span>
                <span><strong>{project.name}</strong>{project.code && <span className="lane-code"> {project.code}</span>}</span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>)}
            </> : <p className="lane-pad">{query || scoped ? 'Không có dự án phù hợp.' : 'Chưa có dự án trong phạm vi truy cập.'}</p>}
          </>}
        </section>
      </div>

      <ControlDialog open={dialog === 'edit' && !confirmingLogout} title="Chỉnh sửa hồ sơ" busy={saving} onClose={() => setDialog()}>
        {loading ? <SkeletonLayout variant="detail" /> : profileQuery.isError ? errorState : profile && <>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <RgInput label="Họ và tên hiển thị" required value={fullName} maxLength={200} disabled={saving}
              onValueChange={value => setNameDraft({ userId: profile.userId, value })} />
            <RgInput label="Email tài khoản" type="email" value={profile.email || user?.email || ''} readOnly />
            <StickyFormFooter>
              <ArcButton type="submit" size="sm" loading={saving} disabled={saving}>Lưu họ và tên</ArcButton>
            </StickyFormFooter>
          </form>
          <div className="mt-4"><SelfPhoneNumberForm /></div>
          {feedback}
        </>}
      </ControlDialog>

      <ControlDialog open={dialog === 'security' && !confirmingLogout} title="Đổi mật khẩu" busy={saving} onClose={() => setDialog()}>
        {loading ? <SkeletonLayout variant="detail" /> : profileQuery.isError ? errorState : profile && (
          <form onSubmit={handleChangePassword} className="space-y-4">
            <p>Mật khẩu mới phải có ít nhất 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt.</p>
            <RgPasswordField label="Mật khẩu hiện tại" required value={currentPassword} onValueChange={setCurrentPassword} />
            <RgPasswordField label="Mật khẩu mới" required value={newPassword} onValueChange={setNewPassword} />
            <RgPasswordField label="Xác nhận mật khẩu mới" required value={confirmPassword} onValueChange={setConfirmPassword}
              error={confirmPassword && newPassword !== confirmPassword ? 'Mật khẩu xác nhận không khớp.' : undefined} />
            <ProfilePasswordRecovery onResult={(success, message) => {
              triggerNotice(success ? 'success' : 'error', message)
              if (success) { setCurrentPassword(''); setNewPassword(''); setConfirmPassword('') }
            }} />
            {feedback}
            <StickyFormFooter>
              <ArcButton type="submit" size="sm" loading={saving} disabled={saving || passwordState.locked}>Cập nhật mật khẩu</ArcButton>
            </StickyFormFooter>
          </form>
        )}
      </ControlDialog>

      <ControlDialog open={confirmingLogout} title="Đăng xuất"
        description="Kết thúc phiên đăng nhập trên trình duyệt này?" closeLabel="Quay lại" onClose={() => navigate(-1)}>
        <ArcButton type="button" variant="primary" size="sm" onClick={() => {
          void logout().finally(() => navigate('/login', { replace: true }))
        }}>Xác nhận đăng xuất</ArcButton>
      </ControlDialog>
    </div>
  )
}
