import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { pm12InfiniteQueryOptions, selectPm12Session } from '../../api/pm12'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { mapRoleCodeToBackendRole } from '../../api/services/personnelService'
import { ProjectMemberDirectory } from '../(pm)/project-overview/ProjectMemberDirectory'
import { ArrowLeftRight, Mail } from 'lucide-react'
import { useToastStore } from '../../store/toastStore'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { AccountsTab } from './system-control/AccountsTab'
import { SuspendUserModal } from './system-control/SuspendUserModal'
import { UserDetailModal } from './system-control/UserDetailModal'
import { EditUserModal } from './system-control/EditUserModal'
import { AddPersonnelModal } from './system-control/AddPersonnelModal'
import { ResetPasswordModal } from './system-control/ResetPasswordModal'
import { accountRow, personnelMessage, type PersonnelNoticeKind } from '../../api/services/personnelScreen'
import '../(pm)/projects/officeProjects.css'
import { EmptyState, ErrorState, PartialFailureBanner } from '../../components/ui/StateBlocks'
import { Button as ArcButton } from '@/components/arc/button/button'
import { usePersonnelState } from './system-control/usePersonnelState'

export const PersonnelManagement: React.FC = () => {
  const session = useAuthStore(useShallow(selectPm12Session))
  if (!session) return null
  const key = JSON.stringify(session)
  if (session[2] === RoleCode.PROJECT_MANAGER) return <PmPersonnel key={key} session={session} />
  if (session[2] === RoleCode.SUPERVISOR) return <SupervisorPersonnel key={key} session={session} />
  return null
}

type SessionProps = { session: NonNullable<ReturnType<typeof selectPm12Session>> }

function PmPersonnel({ session }: SessionProps) {
  const [params] = useSearchParams()
  const catalog = useQuery(projectCatalogQuery(...session))
  const project = catalog.isSuccess
    ? catalog.data.find(row => row.id.toLowerCase() === params.get('projectId')?.toLowerCase())
    : undefined
  return (
    <div className="office-projects-ui">
      <header className="page-head"><h1>Nhân sự dự án</h1></header>
      {catalog.isPending && <p role="status">Đang tải dự án…</p>}
      {catalog.isError && <ErrorState title="Không tải được danh mục dự án"
        message={personnelMessage(catalog.error)} onRetry={() => { void catalog.refetch() }} />}
      {catalog.isSuccess && (!catalog.data.length ? <EmptyState title="Không có dự án trong phạm vi được cấp" /> : (
        <>
          {!project && <EmptyState title="Chọn dự án trên thanh đầu trang để xem nhân sự" />}
          {project && <ProjectMemberDirectory projectId={project.id} projectName={project.name}
            projectActive={project.status === 'ACTIVE'} showToast={message => useToastStore.getState().success(message)} />}
        </>
      ))}
    </div>
  )
}

function SupervisorPersonnel({ session }: SessionProps) {
  const user = useAuthStore((s) => s.user)
  const show = useToastStore(state => state.show)
  const triggerNotice = useCallback((message: string, kind: PersonnelNoticeKind = 'info') => {
    const technical = /HTTP|correlation|[0-9a-f]{8}-[0-9a-f-]{27,}|\b[A-Z][A-Z0-9]+_[A-Z0-9_]+\b|\b[a-z][a-z0-9]+_[a-z0-9_]+\b/.test(message)
    show(kind === 'warning' ? 'info' : kind, technical ? 'Cần kiểm tra lại trạng thái yêu cầu.' : message, 'amber')
  }, [show])

  const p = usePersonnelState(triggerNotice)
  const [params] = useSearchParams()
  const projectId = params.get('projectId') === 'ALL' ? '' : params.get('projectId') ?? ''
  const [status, setStatus] = useState('')
  const directory = useInfiniteQuery(pm12InfiniteQueryOptions(session, 'ReadUsers', {
    projectId: projectId || undefined,
    status: status || undefined,
    search: p.userSearchTerm,
    role: p.userRoleFilter === 'all' ? undefined : mapRoleCodeToBackendRole(p.userRoleFilter as RoleCode),
    sort: projectId ? undefined : 'name',
    limit: 20,
  }))
  const { refetch } = directory
  const wasLoading = useRef(false)
  useEffect(() => {
    if (wasLoading.current && !p.isLoading) void refetch()
    wasLoading.current = p.isLoading
  }, [p.isLoading, refetch])

  const rows = useMemo(() => {
    const assignments = new Map(p.usersList.map(row => [row.id, row]))
    const accounts = new Map<string, ReturnType<typeof accountRow>>()
    try {
      for (const page of directory.data?.pages ?? []) {
        for (const dto of page.items ?? []) {
          const account = accountRow({ ...dto, userId: dto.userId ?? '' })
          const known = assignments.get(account.id)
          if (known) {
            account.project_memberships = known.project_memberships
            account.assigned_project_ids = known.assigned_project_ids
            account.project_scope = known.project_scope
          }
          accounts.set(account.id, account)
        }
      }
      return { items: [...accounts.values()], error: '' }
    } catch (error) {
      return { items: [], error: personnelMessage(error) }
    }
  }, [directory.data, p.usersList])

  return (
    <div className="office-projects-ui">
      <header className="page-head">
        <h1>Nhân sự &amp; Phân quyền</h1>
        <div className="office-line">
          <ArcButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              p.setAddPersonnelTab('ASSIGN')
              p.setShowAddPersonnelModal(true)
            }}
            className="gap-1.5"
          >
            <ArrowLeftRight className="w-4 h-4 shrink-0" />
            <span>Điều chuyển & Bàn giao dự án</span>
          </ArcButton>
          <ArcButton
            type="button"
            size="sm"
            onClick={() => {
              p.setAddPersonnelTab('NEW')
              p.setShowAddPersonnelModal(true)
            }}
            className="gap-1.5"
          >
            <Mail className="w-4 h-4 shrink-0" />
            <span>Gửi lời mời nhân sự mới</span>
          </ArcButton>
        </div>
      </header>

      {p.projectsError && (
        <PartialFailureBanner
          title="Không tải được danh mục dự án và phân công"
          message={p.projectsError}
          onRetry={() => { void p.loadUsers() }}
          retryLabel="Tải lại dự án và phân công"
        />
      )}
      <div className="office-panel section-head office-account-filters">
        <select aria-label="Trạng thái tài khoản" className="rg-field max-w-full" value={status}
          onChange={event => setStatus(event.target.value)}>
          <option value="">Mọi trạng thái tài khoản</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="PENDING">Chờ kích hoạt</option>
          <option value="SUSPENDED">Đã đình chỉ</option>
        </select>
        <ArcButton type="button" size="sm" variant="secondary"
          disabled={!status && !p.userSearchTerm && p.userRoleFilter === 'all'}
          onClick={() => { setStatus(''); p.setUserSearchTerm(''); p.setUserRoleFilter('all') }}>
          Đặt lại
        </ArcButton>
      </div>
      {p.userRoleFilter === 'all' && (
        <p className="text-xs text-[var(--text-secondary)]">Chọn vai trò Người phản ánh để tra tài khoản phản ánh.</p>
      )}
      {/* Nội dung danh sách nhân sự */}
      <div className="min-w-0 office-account-directory">
        <AccountsTab
          isSupervisor
          currentUser={user}
          filteredUsers={directory.isError && !directory.isFetchNextPageError ? [] : rows.items}
          isLoading={directory.isPending}
          error={directory.isError ? personnelMessage(directory.error) : rows.error || p.error}
          onRetry={() => {
            if (directory.isFetchNextPageError) void directory.fetchNextPage()
            else { void refetch(); void p.loadUsers() }
          }}
          userSearchTerm={p.userSearchTerm}
          setUserSearchTerm={value => p.setUserSearchTerm(value.slice(0, 255))}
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
        {!directory.isError && !rows.error && directory.hasNextPage && (
          <ArcButton type="button" size="sm" variant="secondary" className="mt-3"
            disabled={directory.isFetching} loading={directory.isFetchingNextPage}
            onClick={() => { void directory.fetchNextPage() }}>Tải thêm</ArcButton>
        )}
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
        isSupervisor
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
