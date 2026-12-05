import React, { useCallback } from 'react'
import { useToastStore } from '../../store/toastStore'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { AccountsTab } from './system-control/AccountsTab'
import { SuspendUserModal } from './system-control/SuspendUserModal'
import { UserDetailModal } from './system-control/UserDetailModal'
import { EditUserModal } from './system-control/EditUserModal'
import { AddPersonnelModal } from './system-control/AddPersonnelModal'
import { ResetPasswordModal } from './system-control/ResetPasswordModal'
import { personnelBlocks, type PersonnelNoticeKind } from '../../api/services/personnelScreen'
import { usePersonnelState } from './system-control/usePersonnelState'
export { warmOfficePersonnel as warmOfficeMenu } from './system-control/usePersonnelState'

export const PersonnelManagement: React.FC = () => {
  const { user } = useAuthStore()
  const isSupervisor = user?.role === RoleCode.SUPERVISOR

  const show = useToastStore(state => state.show)
  const triggerNotice = useCallback((message: string, kind: PersonnelNoticeKind = 'info') => {
    const technical = /HTTP|correlation|[0-9a-f]{8}-[0-9a-f-]{27,}|\b[A-Z][A-Z0-9]+_[A-Z0-9_]+\b|\b[a-z][a-z0-9]+_[a-z0-9_]+\b/.test(message)
    show(kind === 'warning' ? 'info' : kind, technical ? 'Cần kiểm tra lại trạng thái yêu cầu.' : message, 'amber')
  }, [show])

  const p = usePersonnelState(triggerNotice)

  return (
    <div className="flex flex-col gap-4 min-w-0 max-w-[1720px] mx-auto w-full pb-8">
      {/* Header trang Quản lý nhân sự */}
      <div className="flex flex-col gap-2 bg-white border border-brand-border p-4 rounded-xl shadow-2xs relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-[#F47C20]" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-medium">
            <span className="hover:text-slate-800 transition-colors cursor-pointer">
              Trang chủ
            </span>
            <span className="text-slate-300">/</span>
            <span className="hover:text-slate-800 transition-colors cursor-pointer">
              {isSupervisor ? 'Báo cáo & Quản trị' : 'Báo cáo & Hồ sơ'}
            </span>
            <span className="text-slate-300">/</span>
            <span className="text-slate-900 font-semibold">
              {isSupervisor ? 'Nhân sự & Phân quyền' : 'Nhân sự dự án'}
            </span>
          </nav>

        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 max-w-4xl">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Nhân sự &amp; Phân quyền
            </h1>
          </div>

          {/* Nút hành động chuyên biệt cho nhân sự */}
          {isSupervisor && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  p.setAddPersonnelTab('ASSIGN')
                  p.setShowAddPersonnelModal(true)
                }}
                className="px-3.5 py-2 rounded-[10px] bg-[#C44D0A] hover:bg-[#A83E08] text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer border border-[#B38E1F]"
              >
                <span className="material-symbols-outlined text-[16px] text-white">swap_horiz</span>
                <span>Điều chuyển & Bàn giao dự án</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  p.setAddPersonnelTab('NEW')
                  p.setShowAddPersonnelModal(true)
                }}
                className="px-3.5 py-2 rounded-[10px] bg-[#C44D0A] hover:bg-[#A83E08] text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer border border-[#B38E1F]"
              >
                <span className="material-symbols-outlined text-[16px] text-white">mail</span>
                <span>+ Gửi lời mời nhân sự mới</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {p.projectsError && <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">{p.projectsError}<button type="button" className="ml-3 underline" onClick={() => { void p.loadUsers() }}>Tải lại dự án và phân công</button></div>}
      {/* Nội dung danh sách nhân sự */}
      <div className="w-full">
        <AccountsTab
          isSupervisor={isSupervisor}
          currentUser={user}
          filteredUsers={p.filteredUsers}
          isLoading={p.isLoading}
          error={p.error}
          onRetry={p.loadUsers}
          userSearchTerm={p.userSearchTerm}
          setUserSearchTerm={p.setUserSearchTerm}
          userRoleFilter={p.userRoleFilter}
          setUserRoleFilter={p.setUserRoleFilter}
          setAddPersonnelTab={p.setAddPersonnelTab}
          setShowAddPersonnelModal={p.setShowAddPersonnelModal}
          setSelectedUserDetail={p.openDetail}
          handleOpenEdit={p.handleOpenEdit}
          handleRestoreUser={p.handleRestoreUser}
          setUserToSuspend={p.setUserToSuspend}
          setShowSuspendModal={p.setShowSuspendModal}
          setUserToResetPassword={p.setUserToResetPassword}
          setShowResetPasswordModal={p.setShowResetPasswordModal}
        />
      </div>

      {/* Các Modals quản lý tài khoản & nhân sự */}
      <SuspendUserModal
        showSuspendModal={p.showSuspendModal}
        setShowSuspendModal={p.setShowSuspendModal}
        userToSuspend={p.userToSuspend}
        suspendReason={p.suspendReason}
        setSuspendReason={p.setSuspendReason}

        handleConfirmSuspend={p.handleConfirmSuspend}
        blockedReason={p.statusBlockedReason}
        action={p.statusAction}
        busy={p.statusBusy}
        pending={!!p.statusPending}
        rejected={!!p.statusPending?.rejected}
        conflict={!!p.statusPending?.conflict}
        compared={!!p.statusComparison}
        onCancel={p.abandonStatus}
        error={p.statusError}
      />

      <UserDetailModal
        selectedUserDetail={p.selectedUserDetail}
        setSelectedUserDetail={p.openDetail}
        isSupervisor={isSupervisor}
        handleOpenEdit={p.handleOpenEdit}
        history={p.history}
        historyError={p.historyError}
        historyLoading={p.historyLoading}
        historyLoaded={p.historyLoaded}
        onLoadHistory={p.loadMembershipHistory}
      />

      <EditUserModal
        userToEdit={p.userToEdit}
        detailLoading={p.detailLoading}
        snapshotReady={p.snapshotReady}
        detailError={p.detailError}
        commandBusy={p.commandBusy}
        phonePending={p.phonePending}
        onRetryDetail={() => { if (p.userToEdit) void p.handleOpenEdit(p.userToEdit) }}
        onReadFresh={p.readFreshPhone}
        onAcceptFresh={p.acceptFreshPhone}
        hasFresh={!!p.freshSnapshot}
        onRevisePhone={p.revisePhone}
        setUserToEdit={() => p.closeEdit()}
        editFullName={p.editFullName}
        setEditFullName={p.setEditFullName}
        editEmail={p.editEmail}
        setEditEmail={p.setEditEmail}
        editPhone={p.editPhone}
        setEditPhone={p.setEditPhone}
        editRole={p.editRole}
        setEditRole={p.setEditRole}
        editProjectScope={p.editProjectScope}
        setEditProjectScope={p.setEditProjectScope}
        editSelectedProjectIds={p.editSelectedProjectIds}
        toggleEditProject={p.toggleEditProject}
        selectAllEditProjects={p.selectAllEditProjects}
        clearAllEditProjects={p.clearAllEditProjects}
        editStatus={p.editStatus}
        setEditStatus={p.setEditStatus}
        projectsList={p.projectsList}
        handleSaveEdit={p.handleSaveEdit}
      />

      <AddPersonnelModal
        invitationBusy={p.invitationBusy}
        blockedReason=""
        assignmentBusy={p.primaryBusy}
        assignmentBlockedReason={p.primaryBlockedReason}
        assignmentDateError={p.primaryDateError}
        assignmentReasonError={p.primaryReasonError}
        currentPrimaryPmId={p.primarySnapshot?.current.userId}
        currentPrimaryPmName={p.primarySnapshot?.current.displayName||undefined}
        assignmentMessage={p.primaryMessage}
        assignmentLabel={p.primaryPending?.conflict || p.primaryPending?.rejected ? p.primaryComparison ? 'Dùng snapshot mới' : 'Đọc lại để đối chiếu' : p.primaryPending?.receipt ? 'Đọc lại kết quả' : p.primaryPending ? 'Gửi lại đúng yêu cầu' : 'Xác nhận điều chuyển'}
        assignmentPending={!!p.primaryPending}
        assignmentCompared={!!p.primaryComparison}
        onCancel={p.cancelAdd}
        usersList={p.usersList}
        showAddPersonnelModal={p.showAddPersonnelModal}
        setShowAddPersonnelModal={p.setShowAddPersonnelModal}
        addPersonnelTab={p.addPersonnelTab}
        setAddPersonnelTab={p.setAddPersonnelTab}
        newPersonnelName={p.newPersonnelName}
        setNewPersonnelName={p.setNewPersonnelName}
        newPersonnelEmail={p.newPersonnelEmail}
        setNewPersonnelEmail={p.setNewPersonnelEmail}
        newPersonnelPhone={p.newPersonnelPhone}
        setNewPersonnelPhone={p.setNewPersonnelPhone}
        newPersonnelRole={p.newPersonnelRole}
        setNewPersonnelRole={p.setNewPersonnelRole}
        newPersonnelProjectIds={p.newPersonnelProjectIds}
        toggleNewPersonnelProject={p.toggleNewPersonnelProject}
        selectAllNewPersonnelProjects={p.selectAllNewPersonnelProjects}
        clearAllNewPersonnelProjects={p.clearAllNewPersonnelProjects}
        assignExistingUserId={p.assignExistingUserId}
        setAssignExistingUserId={p.setAssignExistingUserId}
        assignExistingProjectIds={p.assignExistingProjectIds}
        toggleAssignExistingProject={p.toggleAssignExistingProject}
        selectAllAssignExistingProjects={p.selectAllAssignExistingProjects}
        clearAllAssignExistingProjects={p.clearAllAssignExistingProjects}
        assignEffectiveFrom={p.assignEffectiveFrom}
        setAssignEffectiveFrom={p.setAssignEffectiveFrom}
        assignReason={p.assignReason}
        setAssignReason={p.setAssignReason}

        projectsList={p.projectsList}
        handleAddPersonnelSubmit={p.handleAddPersonnelSubmit}
      />

      <ResetPasswordModal
        isOpen={p.showResetPasswordModal}
        blockedReason=""
        user={p.userToResetPassword}
        onClose={() => p.setShowResetPasswordModal(false)}
        onConfirm={p.handleConfirmResetPassword}
      />
    </div>
  )
}

export default PersonnelManagement
