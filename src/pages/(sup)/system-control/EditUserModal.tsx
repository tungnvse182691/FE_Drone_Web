import React from 'react'
import { CheckCircle2, XCircle, Check, FolderKanban } from 'lucide-react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgInput, RgSelect, StickyFormFooter } from '../../../components/ui/FormControls'
import { personnelBlocks } from '../../../api/services/personnelScreen'
import { RoleCode } from '../../../types/enums'
import { SystemUserAccount } from '../../../types/domain'
import { useAuthStore } from '../../../store/authStore'
import { UserOrganizationEditor } from './UserOrganizationEditor'

export interface EditUserModalProps {
  detailLoading?: boolean
  snapshotReady?: boolean
  detailError?: string
  commandBusy?: boolean
  phonePending?: { receipt?: boolean; conflict?: boolean; rejected?: boolean; keyConflict?: boolean } | null
  onRetryDetail?: () => void
  onReadFresh?: () => void
  onAcceptFresh?: () => void
  hasFresh?: boolean
  onRevisePhone?: () => void

  userToEdit: SystemUserAccount | null
  setUserToEdit: (u: SystemUserAccount | null) => void
  editFullName: string
  setEditFullName: (val: string) => void
  editEmail: string
  setEditEmail: (val: string) => void
  editPhone: string
  setEditPhone: (val: string) => void
  editRole: RoleCode
  setEditRole: (val: RoleCode) => void
  editProjectScope: string
  setEditProjectScope: (val: string) => void
  editSelectedProjectIds: string[]
  toggleEditProject: (projectId: string) => void
  selectAllEditProjects: () => void
  clearAllEditProjects: () => void
  editStatus: 'ACTIVE' | 'SUSPENDED'
  setEditStatus: (val: 'ACTIVE' | 'SUSPENDED') => void
  projectsList: Array<{ id: string; name: string; code?: string; pm_user_id?: string; pm_name?: string }>
  handleSaveEdit: (e: React.FormEvent) => void
}

export const EditUserModal: React.FC<EditUserModalProps> = ({
  userToEdit,
  detailLoading = false, snapshotReady = false, detailError = '', commandBusy = false, phonePending = null, onRetryDetail, onReadFresh, onAcceptFresh, hasFresh = false, onRevisePhone,
  setUserToEdit,
  editFullName,
  setEditFullName,
  editEmail,
  setEditEmail,
  editPhone,
  setEditPhone,
  editRole,
  setEditRole,
  editProjectScope,
  setEditProjectScope,
  editSelectedProjectIds,
  toggleEditProject,
  selectAllEditProjects,
  clearAllEditProjects,
  editStatus,
  setEditStatus,
  projectsList,
  handleSaveEdit,
}) => {
  const currentUser = useAuthStore((s) => s.user)
  if (!userToEdit) return null
  const isSupervisorUser = currentUser?.role === RoleCode.SUPERVISOR
  const isReporter = userToEdit.role === RoleCode.REPORTER

  // Áp dụng đổi SĐT chỉ cho tài khoản active có role PM, OPERATOR, CREW (Người dân tự quản lý SĐT qua OTP, Sup không can thiệp)
  const targetRoleAllowsPhoneEdit =
    userToEdit.role === RoleCode.PROJECT_MANAGER ||
    userToEdit.role === RoleCode.DRONE_OPERATOR ||
    userToEdit.role === RoleCode.REPAIR_CREW
  const phoneEligible = !isReporter && isSupervisorUser && targetRoleAllowsPhoneEdit && userToEdit.status === 'ACTIVE'
  const canEditPhone = phoneEligible && snapshotReady && !detailLoading && !commandBusy && !phonePending

  const isSupervisorRole = editRole === RoleCode.SUPERVISOR
  const isPmRole = editRole === RoleCode.PROJECT_MANAGER

  // Kiểm tra dự án có bị PM khác nắm giữ hay không
  const isProjectLockedForPm = (p: { pm_user_id?: string; pm_name?: string }) => {
    if (!isPmRole) return false
    return Boolean(
      p.pm_user_id &&
      p.pm_user_id !== userToEdit.id &&
      p.pm_name &&
      !p.pm_name.toLowerCase().includes('chưa')
    )
  }

  // Chọn tất cả các dự án hợp lệ (bỏ qua những dự án đã có PM khác)
  const handleSelectAllValidProjects = () => {
    if (isPmRole) {
      const validIds = projectsList.filter((p) => !isProjectLockedForPm(p)).map((p) => p.id)
      validIds.forEach((id) => {
        if (!editSelectedProjectIds.includes(id)) toggleEditProject(id)
      })
    } else {
      selectAllEditProjects()
    }
  }

  const editTitle = isReporter
    ? 'Quản lý tài khoản Người dân'
    : `Chỉnh sửa nhân sự: ${userToEdit.full_name}`
  const editSub = isReporter
    ? 'Kiểm soát trạng thái hoạt động và đình chỉ tài khoản người phản ánh'
    : 'Cập nhật vai trò chuyên môn, phân công dự án và trạng thái hoạt động'

  return (
    <PageModalSlot
      isOpen
      onClose={() => setUserToEdit(null)}
      breadcrumbs={[
        { label: 'Nhân sự & Phân quyền' },
        { label: editTitle }
      ]}
      title={editTitle}
      subtitle={editSub}
      backLabel="Quay lại danh sách nhân sự"
    >
      <div className="rg-holo-card flex flex-col overflow-hidden">
        {/* Form */}
        <form onSubmit={handleSaveEdit} className="min-h-0 min-w-0 flex-1 flex flex-col text-xs"><div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          <p className="text-xs text-[var(--text-secondary)]">{personnelBlocks.account} Họ tên/email và phân công dự án là thông tin chỉ đọc ở form này.</p>
          {detailLoading && <p role="status" className="text-[var(--text-secondary)]">Đang đọc hồ sơ và phiên bản...</p>}
          {detailError && <p role="alert" className="text-xs text-[var(--danger)]">{detailError}</p>}
          {!snapshotReady && !detailLoading && <button type="button" className="underline text-[var(--accent-ink)] cursor-pointer" onClick={onRetryDetail}>Đọc lại hồ sơ</button>}
          {phonePending && <div className="text-xs space-y-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3">
            <p className="text-[var(--foreground)]">{phonePending.receipt ? 'Số mới đã được lưu; chỉ đọc lại kết quả.' : 'Đang giữ nguyên yêu cầu số điện thoại trước để đối chiếu.'}</p>
            {phonePending.conflict && <><button type="button" onClick={onReadFresh} disabled={detailLoading || commandBusy} className="underline text-[var(--accent-ink)] cursor-pointer">Đọc hồ sơ mới để đối chiếu</button><button type="button" onClick={onAcceptFresh} disabled={!hasFresh || commandBusy} className="ml-3 underline text-[var(--accent-ink)] cursor-pointer">Giữ số mới và dùng phiên bản vừa đọc</button></>}
            {phonePending.rejected && <button type="button" onClick={onRevisePhone} className="underline text-[var(--accent-ink)] cursor-pointer">Giữ bản nhập để sửa yêu cầu bị từ chối</button>}
            {phonePending.keyConflict && <p className="text-[var(--danger)]">Khóa yêu cầu xung đột nội dung; không tự tạo khóa mới để gửi lại.</p>}
          </div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <RgInput
              label={isReporter ? 'Họ và tên người phản ánh' : 'Họ và tên nhân sự'}
              disabled
              value={editFullName}
              onValueChange={setEditFullName}
              title={isReporter ? 'Họ và tên do người dân tự đặt khi đăng ký tài khoản' : 'Họ và tên do nhân sự tự quản lý trong hồ sơ cá nhân'}
            />
            <RgInput
              label={isReporter ? 'Email liên hệ' : 'Email công vụ'}
              type="email"
              disabled
              value={editEmail}
              onValueChange={setEditEmail}
              title="Email tài khoản được cố định"
              className="font-mono"
            />
          </div>

          {!isReporter && isSupervisorUser && <UserOrganizationEditor key={userToEdit.id} userId={userToEdit.id} />}
          <div className={`grid grid-cols-1 ${isReporter ? '' : 'sm:grid-cols-2'} gap-3`}>
            <RgInput
              label={isReporter ? 'Số điện thoại định danh (OTP)' : 'Số điện thoại công vụ'}
              type="tel"
              disabled={!canEditPhone}
              value={editPhone}
              placeholder="VD: 0901234567"
              onValueChange={(val) => setEditPhone(val.replace(/[^\d+]/g, ''))}
              className="font-mono"
              description={isReporter ? 'Theo quy định bảo mật, Số điện thoại định danh nhận OTP do người dân tự quản lý qua Mobile App.' : undefined}
              title={
                isReporter
                  ? 'Số điện thoại là tài khoản định danh nhận mã OTP, do người dân tự đăng ký và quản lý trên ứng dụng Mobile.'
                  : canEditPhone
                  ? 'Supervisor có thẩm quyền đặt/sửa số điện thoại liên lạc công vụ'
                  : 'Chỉ Supervisor mới có quyền cập nhật số điện thoại cho PM, Operator, Crew'
              }
            />

            {/* Vai trò phân quyền: Ẩn hoàn toàn cho Reporter (người dân không có chức vụ nhà thầu) */}
            {!isReporter && (
              <RgSelect
                label="Vai trò phân quyền"
                required
                disabled
                value={editRole}
                onValueChange={(v) => setEditRole(v as RoleCode)}
                options={[
                  { value: RoleCode.PROJECT_MANAGER, label: 'PROJECT_MANAGER (Chỉ huy trưởng PM)' },
                  { value: RoleCode.SUPERVISOR, label: 'SUPERVISOR (Giám sát / Chủ đầu tư)' },
                  { value: RoleCode.DRONE_OPERATOR, label: 'DRONE_OPERATOR (Phi công UAV)' },
                  { value: RoleCode.REPAIR_CREW, label: 'REPAIR_CREW (Đội thi công hiện trường)' },
                ]}
              />
            )}
          </div>

          {/* Thông tin dự án đang phụ trách trong CSDL - chỉ hiện cho nhân sự nội bộ (non-Supervisor & non-Reporter) */}
          {!isSupervisorRole && !isReporter && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <FolderKanban className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                <label className="font-semibold text-[var(--foreground)]">
                  Dự án bảo hành đang phụ trách (CSDL):
                </label>
              </div>

              {userToEdit.assigned_project_ids && userToEdit.assigned_project_ids.length > 0 ? (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {projectsList
                      .filter((p) => userToEdit.assigned_project_ids?.includes(p.id))
                      .map((p) => (
                        <span
                          key={p.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-ink)] font-semibold text-xs"
                        >
                          <span className="font-mono opacity-80">{p.code || 'PRJ'}</span>
                          <span>{p.name}</span>
                          {userToEdit.project_memberships?.some(m => m.projectId === p.id && m.isPrimary) && (
                            <span className="text-[10px] text-[var(--success)] bg-emerald-500/15 px-1.5 py-0.5 rounded border border-emerald-500/30 font-bold">
                              Chỉ huy trưởng chính
                            </span>
                          )}
                        </span>
                      ))}
                  </div>
                  {isPmRole && (
                    <p className="text-[11px] text-[var(--text-secondary)] italic leading-relaxed pt-1 border-t border-[var(--border-subtle)]">
                      <strong>Lưu ý nghiệp vụ:</strong> Phân công hoặc bàn giao dự án cho Chỉ huy trưởng (PM) phải thực hiện qua quy trình pháp lý tại nút <strong>"Điều chuyển &amp; Bàn giao dự án"</strong> (API-113) ngoài danh bạ, không thể tự ý gỡ bỏ qua form cập nhật thông tin chung.
                    </p>
                  )}
                </div>
              ) : (
                <div className="p-3 bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl text-[var(--text-secondary)] text-[11px]">
                  Nhân sự hiện chưa được phân công quản lý dự án nào trong CSDL.
                </div>
              )}
            </div>
          )}

          <div className="space-y-1">
            <label className="font-semibold text-[var(--foreground)]">
              {isReporter ? 'Trạng thái tài khoản:' : 'Trạng thái làm việc:'}
            </label>
            {userToEdit.status === 'UNKNOWN' ? <p className="text-[var(--text-secondary)]">Chưa có thông tin trạng thái tài khoản.</p> : <fieldset disabled title={personnelBlocks.account} className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditStatus('ACTIVE')}
                className={`p-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  editStatus === 'ACTIVE'
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-[var(--success)]'
                    : 'bg-[var(--surface-muted)] border-[var(--border)] text-[var(--text-secondary)]'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 text-[var(--success)]" />
                <span>Đang hoạt động (ACTIVE)</span>
              </button>
              <button
                type="button"
                onClick={() => setEditStatus('SUSPENDED')}
                className={`p-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  editStatus === 'SUSPENDED'
                    ? 'bg-rose-500/15 border-rose-500/35 text-[var(--danger)]'
                    : 'bg-[var(--surface-muted)] border-[var(--border)] text-[var(--text-secondary)]'
                }`}
              >
                <XCircle className="w-4 h-4 text-[var(--danger)]" />
                <span>{isReporter ? 'Khóa tài khoản (SUSPENDED)' : 'Đình chỉ phiên (SUSPENDED)'}</span>
              </button>
            </fieldset>}
          </div>

          </div>
          <StickyFormFooter className="mx-6 mb-5">
            <ArcButton type="button" variant="secondary" size="sm" onClick={() => setUserToEdit(null)}>
              Hủy
            </ArcButton>
            <ArcButton
              type="submit"
              size="sm"
              loading={commandBusy}
              disabled={!phoneEligible || !snapshotReady || detailLoading || commandBusy || !!phonePending?.conflict || !!phonePending?.keyConflict}
              className="gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>{commandBusy ? 'Đang đối chiếu...' : phonePending?.receipt ? 'Đọc lại kết quả' : phonePending ? 'Gửi lại đúng yêu cầu' : 'Lưu số điện thoại'}</span>
            </ArcButton>
          </StickyFormFooter>
        </form>
      </div>
    </PageModalSlot>
  )
}
