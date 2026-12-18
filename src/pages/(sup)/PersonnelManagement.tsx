import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { isAxiosError } from 'axios'
import { pm12InfiniteQueryOptions, selectPm12Session } from '../../api/pm12'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { mapRoleCodeToBackendRole, personnelService } from '../../api/services/personnelService'
import { ProjectMemberDirectory } from '../(pm)/project-overview/ProjectMemberDirectory'
import { ArrowLeftRight, Mail } from 'lucide-react'
import { useToastStore } from '../../store/toastStore'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { PrimaryPmDialog } from './system-control/PrimaryPmDialog'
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
  const { pathname } = useLocation()
  if (!session) return null
  const key = JSON.stringify(session)
  if (session[2] === RoleCode.PROJECT_MANAGER) return <PmPersonnel key={key} session={session} />
  if (session[2] === RoleCode.SUPERVISOR && pathname === '/sup/team') return <SupervisorProjectTeam key={key} session={session} />
  if (session[2] === RoleCode.SUPERVISOR) return <SupervisorPersonnel key={key} session={session} />
  return null
}

type SessionProps = { session: NonNullable<ReturnType<typeof selectPm12Session>> }

function PmPersonnel({ session }: SessionProps) {
  const [params, setParams] = useSearchParams()
  const catalog = useQuery(projectCatalogQuery(...session))
  const project = catalog.isSuccess
    ? catalog.data.find(row => row.id.toLowerCase() === params.get('projectId')?.toLowerCase())
    : undefined
  return (
    <div className="office-projects-ui project-team">
      <header className="page-head">
        <div>
          <h1>Nhân sự dự án</h1>
          {project && <p className="mt-1 text-sm text-[var(--muted)]">{project.name}</p>}
        </div>
        {project && (
          <nav className="office-line" aria-label="Công việc liên quan">
            <Link className="btn office-ghost" to={'/pm/field-tasks?' + new URLSearchParams({ projectId: project.id })}>Công việc</Link>
            <Link className="btn office-ghost" to={'/pm/surveys?' + new URLSearchParams({ projectId: project.id, flightMode: 'b6' })}>Chuyến bay</Link>
            <Link className="btn office-ghost" to={'/pm/dashboard?' + new URLSearchParams({ projectId: project.id }) + '#work-calendar'}>Lịch công việc</Link>
          </nav>
        )}
      </header>
      {catalog.isPending && <p role="status">Đang tải dự án…</p>}
      {catalog.isError && <ErrorState title="Không tải được danh mục dự án"
        message={personnelMessage(catalog.error)} onRetry={() => { void catalog.refetch() }} />}
      {catalog.isSuccess && (!catalog.data.length ? <EmptyState title="Không có dự án trong phạm vi được cấp" /> : (
        <>
          {!project && <section className="office-panel team-picker" aria-labelledby="team-picker-title">
            <h2 id="team-picker-title">Chọn dự án để xem nhân sự</h2>
            <select className="ux-field" aria-label="Chọn dự án" value="" onChange={event => {
              const next = new URLSearchParams(params)
              next.set('projectId', event.target.value)
              setParams(next)
            }}>
              <option disabled value="">Chọn dự án</option>
              {catalog.data.map(row => <option key={row.id} value={row.id}>{row.name} · {row.code}</option>)}
            </select>
          </section>}
          {project && (
            <ProjectMemberDirectory projectId={project.id} projectName={project.name}
              projectActive={project.status === 'ACTIVE'} showToast={message => useToastStore.getState().success(message)} />
          )}
        </>
      ))}
    </div>
  )
}

function SupervisorProjectTeam({ session }: SessionProps) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const catalog = useQuery(projectCatalogQuery(...session))
  const projectId = params.get('projectId') || ''
  const project = catalog.isSuccess ? catalog.data.find(row => row.id.toLowerCase() === projectId.toLowerCase()) : undefined
  const primary = useQuery({
    queryKey: ['project-primary-pm', ...session, project?.id],
    enabled: !!project,
    queryFn: ({ signal }) => personnelService.getPrimaryProjectManager(project!.id, signal),
  })
  const canAssign = project?.status === 'ACTIVE' && primary.isSuccess && !!primary.data?.membershipVersion
  return (
    <div className="office-projects-ui project-team team-supervisor">
      <header className="page-head">
        <h1>Nhân sự dự án</h1>
        {canAssign && <ArcButton type="button" aria-haspopup="dialog" onClick={() => {
          const next = new URLSearchParams(params)
          next.set('assignPm', '1')
          navigate('/sup/team?' + next)
        }}>Phân công PM chính</ArcButton>}
      </header>
      {catalog.isPending && <p role="status">Đang tải danh mục dự án…</p>}
      {catalog.isError && <ErrorState title="Không tải được danh mục dự án"
        message={personnelMessage(catalog.error)} onRetry={() => { void catalog.refetch() }} />}
      {project && <section className="office-panel" aria-labelledby="team-pm-title">
        <div className="section-head"><h2 id="team-pm-title">PM chính</h2></div>
        {primary.isPending && <p className="p-5" role="status">Đang tải phân công…</p>}
        {primary.isError && <ErrorState title="Không tải được phân công PM chính"
          message={personnelMessage(primary.error)} onRetry={() => { void primary.refetch() }} />}
        {primary.isSuccess && (primary.data ? <dl className="team-facts">
          <div><dt>Đang phụ trách</dt><dd>{primary.data.displayName?.trim() || 'Chưa cập nhật tên'}</dd></div>
          <div><dt>Hiệu lực từ</dt><dd>{primary.data.validFrom?.split('-').reverse().join('/') || '—'}</dd></div>
          <div><dt>Kết thúc</dt><dd>{primary.data.validTo?.split('-').reverse().join('/') || '—'}</dd></div>
        </dl> : <p className="p-5">Chưa có PM chính.</p>)}
      </section>}
      {project && canAssign && params.get('assignPm') === '1' &&
        <PrimaryPmDialog key={project.id} projectId={project.id} projectName={project.name} onClose={() => {
          const next = new URLSearchParams(params)
          next.delete('assignPm')
          navigate('/sup/team?' + next, { replace: true })
        }} />}
      {project && <ProjectMemberDirectory projectId={project.id} projectName={project.name}
        view="memberships" projectActive={project.status === 'ACTIVE'} showToast={message => useToastStore.getState().success(message)} />}
      {!project && catalog.isSuccess && <EmptyState title={catalog.data.length
        ? 'Chọn dự án trên thanh đầu trang để xem nhân sự' : 'Không có dự án trong phạm vi được cấp'} />}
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
  const location = useLocation()
  const navigate = useNavigate()
  const inEditor = location.state?.personnelEditor === true
  const editorWasOpen = useRef(false)
  const requestedAccount = useRef<Parameters<typeof p.handleOpenEdit>[0] | null>(null)
  const { userToEdit, closeEdit, commandBusy, handleOpenEdit } = p

  const openEditor = (account: NonNullable<typeof requestedAccount.current>) => {
    if (commandBusy) return
    requestedAccount.current = account
    navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, {
      state: { ...location.state, personnelEditor: true },
    })
  }

  useEffect(() => {
    if (inEditor && requestedAccount.current) {
      const account = requestedAccount.current
      requestedAccount.current = null
      void handleOpenEdit(account)
      return
    }
    if (!inEditor && userToEdit && !commandBusy) closeEdit()
    if (inEditor && !userToEdit && editorWasOpen.current) navigate(-1)
    editorWasOpen.current = inEditor && Boolean(userToEdit)
  }, [inEditor, userToEdit, commandBusy, closeEdit, handleOpenEdit, navigate])

  const queryClient = useQueryClient()
  const [params] = useSearchParams()
  const projectId = params.get('projectId') === 'ALL' ? '' : params.get('projectId') ?? ''
  const [status, setStatus] = useState('')
  const options = pm12InfiniteQueryOptions(session, 'ReadUsers', {
    projectId: projectId || undefined,
    status: status || undefined,
    search: p.userSearchTerm,
    role: p.userRoleFilter === 'all' ? undefined : mapRoleCodeToBackendRole(p.userRoleFilter as RoleCode),
    sort: projectId ? undefined : 'name',
    limit: 20,
  })
  const directory = useInfiniteQuery({ ...options, gcTime: 0 })
  const directoryDenied = isAxiosError(directory.error) && [401, 403].includes(directory.error.response?.status ?? 0)
  const resetDirectory = useCallback(() => queryClient.resetQueries({
    queryKey: ['pm12', ...session, 'ReadUsers', 'infinite'],
  }), [queryClient, session])
  const wasLoading = useRef(false)
  useEffect(() => {
    if (wasLoading.current && !p.isLoading) void resetDirectory()
    wasLoading.current = p.isLoading
  }, [p.isLoading, resetDirectory])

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
      {/* Nội dung danh sách nhân sự */}
      <div className="min-w-0">
        <AccountsTab
          isSupervisor
          currentUser={user}
          filteredUsers={directoryDenied || (directory.isError && !directory.isFetchNextPageError) ? [] : rows.items}
          isLoading={directory.isPending}
          error={directory.isError ? personnelMessage(directory.error) : rows.error || p.error}
          onRetry={() => {
            if (directory.isFetchNextPageError && !directoryDenied) void directory.fetchNextPage()
            else { void resetDirectory(); void p.loadUsers() }
          }}
          userSearchTerm={p.userSearchTerm}
          setUserSearchTerm={value => p.setUserSearchTerm(value.slice(0, 255))}
          userRoleFilter={p.userRoleFilter}
          setUserRoleFilter={p.setUserRoleFilter}
          accountStatus={status}
          setAccountStatus={setStatus}
          onResetFilters={() => { setStatus(''); p.setUserSearchTerm(''); p.setUserRoleFilter('all') }}
          setSelectedUserDetail={p.openDetail}
          handleOpenEdit={openEditor}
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
        handleOpenEdit={openEditor}
        history={p.history}
        historyError={p.historyError}
        historyLoading={p.historyLoading}
        historyLoaded={p.historyLoaded}
        onLoadHistory={p.loadMembershipHistory}
      />

      <EditUserModal
        userToEdit={inEditor ? p.userToEdit : null}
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
