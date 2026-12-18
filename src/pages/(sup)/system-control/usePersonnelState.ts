import { comparePrimaryPm, pendingPrimaryPm, primaryPmInputIssue, readPrimaryPmSnapshot, resolvePrimaryPm, savePrimaryPm } from '../../../api/services/primaryPmCommands'
import { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { staffDirectoryQuery } from '../../../api/services/personnelQueries'
import { projectCatalogQuery, refreshProjectFacts } from '../../../api/services/projectQueries'
import { mapConcurrent } from '../../../utils/mapConcurrent'
import { RoleCode } from '../../../types/enums'
import { SystemUserAccount } from '../../../types/domain'
import { personnelService, getRoleLabel, invitationInput } from '../../../api/services/personnelService'
import { projectService } from '../../../api/services/projectService'
import { accountRow, readPersonnelStatusConflict, resolvePersonnelStatusConflict, PersonnelUiError, reviseRejectedPersonnelStatus, pendingPersonnelStatus, savePersonnelStatus, acceptPhoneVersion, pendingPersonnelPhone, personnelBlocks, personnelMessage, personnelRole, personnelSnapshot, reviseRejectedPhone, savePersonnelPhone, type PersonnelNoticeKind } from '../../../api/services/personnelScreen'
import { useAuthStore } from '../../../store/authStore'

export function usePersonnelState(triggerNotice: (msg: string, kind?: PersonnelNoticeKind) => void, fixedProjectId?: string) {
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const queryClient = useQueryClient()
  const triggerNoticeRef = useRef(triggerNotice)
  useEffect(() => {
    triggerNoticeRef.current = triggerNotice
  }, [triggerNotice])

  const [usersList, setUsersList] = useState<SystemUserAccount[]>([])
  const [projectsList, setProjectsList] = useState<
    Array<{ id: string; name: string; code?: string; pm_user_id?: string; pm_name?: string }>
  >([])
  const [projectsError, setProjectsError] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<Awaited<ReturnType<typeof personnelSnapshot>> | null>(null)
  const [freshSnapshot, setFreshSnapshot] = useState<Awaited<ReturnType<typeof personnelSnapshot>> | null>(null)
  const [detailLoading, setDetailLoading] = useState(false), [detailError, setDetailError] = useState('')
  const [commandBusy, setCommandBusy] = useState(false), [phonePending, setPhonePending] = useState<ReturnType<typeof pendingPersonnelPhone>>(null)
  const [historyLoading, setHistoryLoading] = useState(false), [historyLoaded, setHistoryLoaded] = useState(false)
  const [history, setHistory] = useState<SystemUserAccount['project_memberships']>([]), [historyError, setHistoryError] = useState('')
  const detailAttempt = useRef(0), historyAttempt = useRef(0), commandRunning = useRef(false)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [userRoleFilter, setUserRoleFilter] = useState<string>('all')
  const [userSearchTerm, setUserSearchTerm] = useState<string>('')

  // Modal Đình chỉ
  const [showSuspendModal, setShowSuspendModal] = useState<boolean>(false)
  const [userToSuspend, setUserToSuspend] = useState<SystemUserAccount | null>(null)
  const [suspendReason, setSuspendReason] = useState<string>('')

  const [statusAction, setStatusAction] = useState<'ACTIVE' | 'SUSPENDED'>('SUSPENDED')
  const [statusSnapshot, setStatusSnapshot] = useState<Awaited<ReturnType<typeof personnelSnapshot>> | null>(null)
  const [statusLoading, setStatusLoading] = useState(false), [statusBusy, setStatusBusy] = useState(false), [statusError, setStatusError] = useState('')
  const [statusPending, setStatusPending] = useState<ReturnType<typeof pendingPersonnelStatus>>(null)
  const [statusComparison, setStatusComparison] = useState<Awaited<ReturnType<typeof readPersonnelStatusConflict>> | null>(null)
  const statusAttempt = useRef(0), statusRunning = useRef(false)
  useEffect(() => { setShowSuspendModal(false); setUserToSuspend(null); setStatusSnapshot(null); setStatusPending(null); setStatusComparison(null); setStatusError(''); setStatusBusy(false); setSuspendReason(''); return () => { statusAttempt.current++; statusRunning.current = false } }, [authEpoch, user?.id])

  // Modal Đặt lại mật khẩu (API-240 / CN10)
  const [userToResetPassword, setUserToResetPassword] = useState<SystemUserAccount | null>(null)
  const [showResetPasswordModal, setShowResetPasswordModal] = useState<boolean>(false)

  // Modal Chi tiết
  const [selectedUserDetail, setSelectedUserDetail] = useState<SystemUserAccount | null>(null)

  // Modal Sửa nhân sự
  const [userToEdit, setUserToEdit] = useState<SystemUserAccount | null>(null)
  const [editFullName, setEditFullName] = useState<string>('')
  const [editEmail, setEditEmail] = useState<string>('')
  const [editPhone, setEditPhone] = useState<string>('')
  const [editRole, setEditRole] = useState<RoleCode>(RoleCode.PROJECT_MANAGER)
  const [editProjectScope, setEditProjectScope] = useState<string>('')
  const [editSelectedProjectIds, setEditSelectedProjectIds] = useState<string[]>([])
  const [editStatus, setEditStatus] = useState<'ACTIVE' | 'SUSPENDED'>('ACTIVE')

  // Modal Thêm nhân sự / Gửi thư mời / Điều chuyển
  const [showAddPersonnelModal, setShowAddPersonnelModal] = useState<boolean>(!!fixedProjectId)
  const [addPersonnelTab, setAddPersonnelTab] = useState<'NEW' | 'ASSIGN'>(fixedProjectId ? 'ASSIGN' : 'NEW')
  const [newPersonnelName, setNewPersonnelName] = useState<string>('')
  const [newPersonnelEmail, setNewPersonnelEmail] = useState<string>('')
  const [newPersonnelPhone, setNewPersonnelPhone] = useState<string>('')
  const [newPersonnelRole, setNewPersonnelRole] = useState<RoleCode>(RoleCode.PROJECT_MANAGER)
  const [newPersonnelProjectIds, setNewPersonnelProjectIds] = useState<string[]>([])
  const invitationRunning = useRef(false)
  const [invitationBusy, setInvitationBusy] = useState(false)
  useEffect(() => {
    const allowed = [RoleCode.PROJECT_MANAGER, RoleCode.DRONE_OPERATOR, RoleCode.REPAIR_CREW].includes(newPersonnelRole)
    setNewPersonnelProjectIds(ids => ids.filter(id => allowed && projectsList.some(p => p.id === id) && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)))
  }, [newPersonnelRole, projectsList])
  const [assignExistingUserId, setAssignExistingUserId] = useState<string>('')
  const [assignExistingProjectIds, setAssignExistingProjectIds] = useState<string[]>(fixedProjectId ? [fixedProjectId] : [])
  const [assignEffectiveFrom, setAssignEffectiveFrom] = useState<string>(new Date().toISOString().split('T')[0])
  const [assignReason, setAssignReason] = useState<string>('')

  const [primarySnapshot, setPrimarySnapshot] = useState<Awaited<ReturnType<typeof readPrimaryPmSnapshot>> | null>(null)
  const [primaryPending, setPrimaryPending] = useState<ReturnType<typeof pendingPrimaryPm>>(null)
  const [primaryComparison, setPrimaryComparison] = useState<Awaited<ReturnType<typeof comparePrimaryPm>> | null>(null)
  const [primaryMessage, setPrimaryMessage] = useState(''), [primaryBusy, setPrimaryBusy] = useState(false)
  const primaryAttempt = useRef(0), primaryRunning = useRef(false)
  const primaryScope = `${user?.id}:${authEpoch}:${showAddPersonnelModal}:${addPersonnelTab}:${assignExistingProjectIds.join(',')}:${assignExistingUserId}`
  const selectedPrimaryScope = useRef(primaryScope); selectedPrimaryScope.current = primaryScope
  useEffect(() => {
    let active = true
    const attempt = ++primaryAttempt.current
    setPrimarySnapshot(null); setPrimaryComparison(null); setPrimaryMessage(''); setPrimaryBusy(false); primaryRunning.current = false
    if (!showAddPersonnelModal || addPersonnelTab !== 'ASSIGN' || user?.role !== RoleCode.SUPERVISOR) return
    try {
      const held = pendingPrimaryPm(); setPrimaryPending(held)
      if (held && fixedProjectId && held.projectId !== fixedProjectId) {
        setPrimaryMessage('Còn yêu cầu bàn giao ở dự án khác. Mở đúng dự án đó để đối chiếu.')
        return
      }
      if (held) {
        setAssignEffectiveFrom(held.body.effectiveFrom); setAssignReason(held.body.reason)
        if (assignExistingProjectIds.length !== 1 || assignExistingProjectIds[0] !== held.projectId || assignExistingUserId !== held.body.primaryProjectManagerUserId) {
          setAssignExistingProjectIds([held.projectId]); setAssignExistingUserId(held.body.primaryProjectManagerUserId); return
        }
      }
    } catch (error) { setPrimaryMessage(personnelMessage(error)); return }
    if (assignExistingProjectIds.length !== 1 || !assignExistingUserId) return
    setPrimaryBusy(true)
    readPrimaryPmSnapshot(assignExistingProjectIds[0], assignExistingUserId).then(value => {
      if (!active || attempt !== primaryAttempt.current) return
      setPrimarySnapshot(value); setPrimaryMessage('')
    }).catch(error => { if (active) setPrimaryMessage(personnelMessage(error)) }).finally(() => { if (active) setPrimaryBusy(false) })
    return () => { active = false; primaryAttempt.current++ }
  }, [primaryScope])
  const handlePrimarySubmit = async () => {
    if (primaryRunning.current || user?.role !== RoleCode.SUPERVISOR) return
    const scope = primaryScope, attempt = primaryAttempt.current, epoch = authEpoch, actor = user.id
    const current = () => selectedPrimaryScope.current === scope && primaryAttempt.current === attempt && useAuthStore.getState().authEpoch === epoch && useAuthStore.getState().user?.id === actor
    if (fixedProjectId && fixedProjectId !== assignExistingProjectIds[0]) return blocked('Dự án đã thay đổi.')
    if (assignExistingProjectIds.length !== 1 || !assignExistingUserId) return blocked('Cần chọn đúng một dự án và một PM tiếp quản.')
    primaryRunning.current = true; setPrimaryBusy(true)
    try {
      const held = pendingPrimaryPm()
      if (held && (held.projectId !== assignExistingProjectIds[0] || held.body.primaryProjectManagerUserId !== assignExistingUserId)) throw new PersonnelUiError('Có lệnh dự án/PM khác đang chờ; mở đúng hồ sơ đó để đối chiếu.')
      if (held?.conflict || held?.rejected) {
        if (!primaryComparison) {
          const comparison = await comparePrimaryPm()
          if (!current()) return
          setPrimaryComparison(comparison); setPrimaryMessage(`PM chính hiện tại: ${comparison.snapshot.current.displayName || 'Chưa có tên'}. Chọn dùng dữ liệu mới hoặc bỏ yêu cầu cũ; chưa lưu thay đổi.`)
        } else { resolvePrimaryPm(primaryComparison); setPrimaryPending(null); setPrimarySnapshot(primaryComparison.snapshot); setPrimaryComparison(null); setPrimaryMessage('Đã chọn snapshot mới và giữ lý do. Kiểm lại rồi bấm xác nhận để tạo ý định mới.') }
        return
      }
      if (!held && (!primarySnapshot || primarySnapshot.projectId !== assignExistingProjectIds[0] || primarySnapshot.targetId !== assignExistingUserId)) throw new PersonnelUiError('Chưa đọc snapshot đúng dự án/PM.')
      const result = await savePrimaryPm(held ? undefined : primarySnapshot!, assignEffectiveFrom, assignReason)
      if (!current()) return
      console.info('[Primary PM verified]',{projectId:result.projectId,membershipId:result.assignment.membershipId,version:result.assignment.membershipVersion})
      setPrimaryPending(null); setPrimaryMessage(''); setShowAddPersonnelModal(false)
      triggerNoticeRef.current('Đã chuyển PM chính thành công', 'success')
      if (fixedProjectId) {
        refreshProjectFacts(queryClient, authEpoch, user.id, user.role, fixedProjectId)
        void queryClient.invalidateQueries({ queryKey: ['project-primary-pm', authEpoch, user.id, user.role, fixedProjectId] })
      } else await loadUsers()
    } catch (error: any) {
      if (!current()) return
      try { setPrimaryPending(pendingPrimaryPm()) } catch { /* Keep the original error visible. */ }
      const code = error?.response?.data?.code
      const message = !error?.response && !(error instanceof PersonnelUiError) ? 'Chưa rõ kết quả chuyển PM trên máy chủ; giữ nguyên operationId/body/ngày để replay đúng yêu cầu.' : code === 'project_concurrency_conflict' ? 'Membership PM chính đã đổi; giữ bản nhập, cần chủ động đối chiếu.' : code === 'duplicate_request' ? 'operationId đã có nội dung khác; cần đối chiếu ý định gốc.' : code === 'project_closed' ? 'Dự án đã đóng; chưa thể chuyển PM chính.' : personnelMessage(error)
      setPrimaryMessage(message); triggerNoticeRef.current(message, 'error')
    } finally { if (current()) { primaryRunning.current = false; setPrimaryBusy(false) } }
  }
  const closeAdd = (open: boolean) => { if (!open) { primaryAttempt.current++; primaryRunning.current = false; setPrimaryBusy(false); setPrimaryComparison(null) }; setShowAddPersonnelModal(open) }
  const cancelAdd = () => { if (primaryRunning.current) return; if (primaryComparison) { try { resolvePrimaryPm(primaryComparison); setPrimaryPending(null) } catch (error) { setPrimaryMessage(personnelMessage(error)); return } }; closeAdd(false) }

  // Directory accounts and effective project memberships are independent read models.
  const loadSequence = useRef(0), projectSequence = useRef(0)
  const groups = useRef<{ staff: SystemUserAccount[]; reporter: SystemUserAccount[] }>({ staff: [], reporter: [] })
  const loadProjects = useCallback(async () => {
    const attempt = ++projectSequence.current, epoch = authEpoch
    try {
      const catalog = await queryClient.fetchQuery(projectCatalogQuery(epoch, user?.id, user?.role))
      if (attempt !== projectSequence.current || useAuthStore.getState().authEpoch !== epoch) return null
      const projects = catalog.map((p) => ({
        id: p.id,
        name: p.name,
        code: p.code,
        pm_user_id: p.pm_user_id,
        pm_name: p.pm_name,
      }))
      setProjectsList(projects); setProjectsError(null); return projects
    } catch (error) {
      if (attempt === projectSequence.current && useAuthStore.getState().authEpoch === epoch) setProjectsError(`Chưa tải đầy đủ danh sách dự án. ${personnelMessage(error)}`)
      return null
    }
  }, [authEpoch, queryClient, user?.id, user?.role])
  const loadUsers = useCallback(async (refresh = true) => {
    const request = ++loadSequence.current, epoch = authEpoch
    const current = () => request === loadSequence.current && useAuthStore.getState().authEpoch === epoch
    // StrictMode cleans up the first effect before the active load starts.
    await Promise.resolve()
    if (!current()) return false
    setIsLoading(true); setError(null)
    const errors: string[] = []
    try {
      const projectsRequest = loadProjects()
      if (fixedProjectId) {
        // The handover dialog only needs active PM candidates, never every project's members.
        const projects = await projectsRequest
        if (!current() || !projects?.some(project => project.id === fixedProjectId) || user?.role !== RoleCode.SUPERVISOR) return false
        const options = staffDirectoryQuery(epoch, user.id, user.role, { role: 'PM', status: 'ACTIVE' })
        const rows = await queryClient.fetchQuery({ ...options, ...(refresh ? { staleTime: 0 } : {}) })
        if (!current()) return false
        setUsersList(rows.map(accountRow))
        return true
      }
      const loadGroup = async (group: 'staff' | 'reporter') => {
        const options = staffDirectoryQuery(epoch, user?.id, user?.role, group === 'reporter' ? { role: 'REPORTER' } : {})
        const publish = () => setUsersList([...new Map([...groups.current.staff, ...groups.current.reporter].map(row => [row.id, row])).values()])
        const cached = queryClient.getQueryData(options.queryKey)
        if (cached) { groups.current[group] = cached.map(accountRow); publish() }
        try {
          const rows = await queryClient.fetchQuery({ ...options, ...(refresh ? { staleTime: 0 } : {}) })
          if (!current()) return
          groups.current[group] = rows.map(accountRow)
        } catch (error) {
          if (!current()) return
          if (!queryClient.getQueryData(options.queryKey)) groups.current[group] = []
          errors.push(`${group === 'staff' ? 'Nhân sự' : 'Người phản ánh'}: ${personnelMessage(error)}`)
        }
        if (current()) {
          publish()
          setError(errors.length ? errors.join(' ') : null)
        }
      }
      const directoryRequest = user?.role === RoleCode.SUPERVISOR
        ? Promise.all([loadGroup('staff'), loadGroup('reporter')])
        : null
      const projects = await projectsRequest
      if (!current()) return false
      const contactsRequest = projects && user?.role !== RoleCode.SUPERVISOR
        ? mapConcurrent(projects, 4, async (project) => {
            try {
              const value = await projectService.fetchMemberContacts(project.id)
              return { status: 'fulfilled' as const, value }
            } catch (reason) {
              return { status: 'rejected' as const, reason }
            }
          })
        : null
      const memberships: NonNullable<SystemUserAccount['project_memberships']> = []
      if (projects) {
        const results = await mapConcurrent(projects, 4, async (project) => {
          try {
            const result = await projectService.fetchProjectMembers(project.id)
            const value = result.map((member: any) => { if (!member.userId || !member.membershipId) throw Error(); return { userId: member.userId, displayName: member.displayName, projectId: project.id, projectName: project.name, membershipId: member.membershipId, role: member.role, status: member.status, isPrimary: member.isPrimary, validFrom: member.validFrom, validTo: member.validTo } })
            return { status: 'fulfilled' as const, value }
          } catch (reason) {
            return { status: 'rejected' as const, reason }
          }
        })
        if (!current()) return false
        results.forEach((result, index) => { if (result.status === 'fulfilled') memberships.push(...result.value); else errors.push(`Chưa tải thành viên dự án ${projects[index].name}.`) })
      } else errors.push('Phạm vi dự án chưa tải đầy đủ; chưa kết luận phân công.')
      // PM không đọc được /users: lấy email/SĐT hiện hành từ member-contacts của từng dự án (BE bản mới).
      const contactByUser = new Map<string, { email: string; phone: string }>()
      if (projects && contactsRequest) {
        const cs = await contactsRequest
        if (!current()) return false
        cs.forEach((r, i) => { if (r.status === 'fulfilled') r.value.forEach(c => { if (c.userId) contactByUser.set(c.userId, { email: c.email || '', phone: c.phoneNumber || '' }) }); else errors.push(`Chưa tải liên hệ thành viên dự án ${projects[i].name}.`) })
      }
      await directoryRequest
      if (!current()) return false
      let accounts: SystemUserAccount[]
      if (user?.role === RoleCode.SUPERVISOR) accounts = [...new Map([...groups.current.staff, ...groups.current.reporter].map(account => [account.id, account])).values()]
      else {
        const byUser = new Map<string, SystemUserAccount>()
        for (const member of memberships as Array<(typeof memberships)[number] & { userId: string }>) {
          if (!byUser.has(member.userId)) {
            const role = personnelRole(member.role)
            byUser.set(member.userId, { id: member.userId, full_name: (member as any).displayName || 'Chưa có thông tin', email: contactByUser.get(member.userId)?.email || '', phone: contactByUser.get(member.userId)?.phone || '', role, role_label: getRoleLabel(role), status: 'UNKNOWN', project_scope: '', assigned_project_ids: [], device_info: '', ip_address: '', last_active: '' })
          }
        }
        // The member read includes displayName; it never supplies account status/contact.
        accounts = [...byUser.values()]
      }
      const mapped = accounts.map(account => {
        const memberRows = memberships.filter((m: any) => m.userId === account.id)
        return { ...account, project_memberships: memberRows, assigned_project_ids: [...new Set(memberRows.map(m => m.projectId))], project_scope: memberRows.length ? [...new Set(memberRows.map(m => m.projectName))].join(', ') : errors.length ? 'Chưa tải đầy đủ phân công' : 'Chưa có phân công hiệu lực trong phạm vi đã tải' }
      })
      if (current()) { setUsersList(mapped); setError(errors.length ? errors.join(' ') : null) }
      return errors.length === 0
    } catch (error) { if (current()) setError(personnelMessage(error)); return false }
    finally { if (current()) setIsLoading(false) }
  }, [user?.id, user?.role, authEpoch, loadProjects, queryClient, fixedProjectId])
  useEffect(() => {
    groups.current = { staff: [], reporter: [] }; setUserRoleFilter('all'); setUserSearchTerm(''); setUsersList([]); setProjectsList([]); setProjectsError(null)
    setSelectedUserDetail(null); setUserToEdit(null); setShowSuspendModal(false); setShowAddPersonnelModal(!!fixedProjectId); setShowResetPasswordModal(false)
    setSnapshot(null); setFreshSnapshot(null); setPhonePending(null); setDetailLoading(false); setDetailError(''); setHistory([]); setHistoryError(''); setHistoryLoading(false); setHistoryLoaded(false); setCommandBusy(false); commandRunning.current = false
    void loadUsers(false)
    return () => { loadSequence.current++; projectSequence.current++; detailAttempt.current++; historyAttempt.current++ }
  }, [loadUsers])

  const filteredUsers = useMemo(() => {
    return usersList.filter((u) => {
      if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false
      if (userSearchTerm.trim() !== '') {
        const q = userSearchTerm.toLowerCase()
        const matchName = u.full_name.toLowerCase().includes(q)
        const matchEmail = u.email.toLowerCase().includes(q)
        const matchScope = u.project_scope.toLowerCase().includes(q)
        if (!matchName && !matchEmail && !matchScope) return false
      }
      return true
    })
  }, [usersList, userRoleFilter, userSearchTerm])

  const blocked = (message: string) => triggerNoticeRef.current(message, 'error')
  const openStatus = async (account: SystemUserAccount | null, action: 'ACTIVE' | 'SUSPENDED') => {
    const attempt = ++statusAttempt.current, epoch = authEpoch
    setUserToSuspend(account); setStatusAction(action); setSuspendReason(''); setStatusSnapshot(null); setStatusError(''); setStatusPending(null); setStatusComparison(null); setStatusBusy(false); statusRunning.current = false
    if (!account || user?.role !== RoleCode.SUPERVISOR) { setShowSuspendModal(false); return }
    setShowSuspendModal(true); setStatusLoading(true)
    const current = () => statusAttempt.current === attempt && useAuthStore.getState().authEpoch === epoch && useAuthStore.getState().user?.id === user?.id
    try {
      const held = pendingPersonnelStatus()
      if (held && (held.userId !== account.id || held.payload.status !== action)) throw new PersonnelUiError('Có yêu cầu trạng thái tài khoản khác đang chờ; cần đối chiếu trước.')
      if (held) { setSuspendReason(held.payload.reason); setStatusPending(held) }
      const value = await personnelSnapshot(account.id)
      if (!current()) return
      setStatusSnapshot(value); setUserToSuspend({ ...account, ...value.account })
    } catch (error) { if (current()) setStatusError(personnelMessage(error)) }
    finally { if (current()) setStatusLoading(false) }
  }
  const closeStatus = (open: boolean) => {
    if (open) return
    statusAttempt.current++; setShowSuspendModal(false); setStatusLoading(false); setStatusBusy(false); statusRunning.current = false; setStatusComparison(null)
  }
  const abandonStatus = () => {
    if (statusRunning.current) return
    if (statusComparison) {
      try { resolvePersonnelStatusConflict(statusComparison); setStatusPending(null) }
      catch (error) { setStatusError(personnelMessage(error)); return }
    }
    closeStatus(false)
  }
  const handleConfirmSuspend = async () => {
    if (statusRunning.current || !userToSuspend || user?.role !== RoleCode.SUPERVISOR) return
    if (statusPending?.conflict) {
      if (statusComparison) {
        try { resolvePersonnelStatusConflict(statusComparison); setStatusSnapshot(statusComparison.snapshot); setStatusPending(null); setStatusComparison(null); setStatusError('Đã chọn snapshot mới, giữ lý do. Bấm xác nhận lần nữa để gửi ý định mới với key mới.') }
        catch (error) { setStatusError(personnelMessage(error)) }
        return
      }
      const attempt = statusAttempt.current, epoch = authEpoch
      statusRunning.current = true; setStatusBusy(true)
      try {
        const comparison = await readPersonnelStatusConflict(userToSuspend.id)
        if (attempt !== statusAttempt.current || useAuthStore.getState().authEpoch !== epoch || useAuthStore.getState().user?.id !== user?.id) return
        setStatusComparison(comparison); setUserToSuspend(old => old ? { ...old, ...comparison.snapshot.account } : old)
        setStatusError(`Đối chiếu mới: ${comparison.snapshot.account.status}, role ${comparison.snapshot.wireRole}, ETag ${comparison.snapshot.etag}. Chọn dùng snapshot này hoặc bỏ ý định cũ; chưa gửi PATCH.`)
      } catch (error) { if (attempt === statusAttempt.current && useAuthStore.getState().authEpoch === epoch) setStatusError(personnelMessage(error)) }
      finally { if (attempt === statusAttempt.current && useAuthStore.getState().authEpoch === epoch) { statusRunning.current = false; setStatusBusy(false) } }
      return
    }
    if (statusPending?.rejected) {
      try { reviseRejectedPersonnelStatus(); setStatusPending(null); setStatusError('Yêu cầu cũ bị từ chối. Giữ lý do để sửa; chưa gửi lệnh mới.') }
      catch (error) { setStatusError(personnelMessage(error)) }
      return
    }
    if (!suspendReason.trim() || !statusSnapshot && !statusPending) { setStatusError('Cần đọc snapshot tài khoản và nhập lý do không để trống.'); return }
    const attempt = statusAttempt.current, epoch = authEpoch, target = userToSuspend.id
    const current = () => attempt === statusAttempt.current && useAuthStore.getState().authEpoch === epoch && useAuthStore.getState().user?.id === user?.id
    statusRunning.current = true; setStatusBusy(true); setStatusError('')
    try {
      const value = await savePersonnelStatus(target, statusAction, suspendReason, statusSnapshot, !!statusPending)
      if (useAuthStore.getState().authEpoch === epoch) {
        void queryClient.invalidateQueries({ queryKey: staffDirectoryQuery(epoch, user?.id, user?.role).queryKey })
      }
      if (!current()) return
      setUsersList(rows => rows.map(row => row.id === target ? { ...row, ...value.account, project_memberships: row.project_memberships, assigned_project_ids: row.assigned_project_ids, project_scope: row.project_scope } : row))
      setStatusPending(null); setShowSuspendModal(false)
      triggerNoticeRef.current(statusAction === 'SUSPENDED' ? 'Đã đình chỉ và đọc lại trạng thái tài khoản.' : 'Đã khôi phục và đọc lại trạng thái tài khoản.', 'success')
    } catch (error) {
      if (!current()) return
      let held: ReturnType<typeof pendingPersonnelStatus> = null
      try { held = pendingPersonnelStatus(); setStatusPending(held) } catch { /* Surface original command error. */ }
      const text = held && !held.receipt && !(error as any)?.response && !(error instanceof PersonnelUiError) ? 'Chưa rõ kết quả trạng thái trên máy chủ. Giữ nguyên yêu cầu; chỉ thử lại đúng key/payload.' : personnelMessage(error)
      setStatusError(text); triggerNoticeRef.current(text, 'error')
    } finally { if (current()) { statusRunning.current = false; setStatusBusy(false) } }
  }
  const handleRestoreUser = async (userId: string) => { const account = usersList.find(row => row.id === userId); if (account) await openStatus(account, 'ACTIVE'); else blocked('Chưa có tài khoản để đọc snapshot khôi phục.') }
  const handleOpenEdit = async (account: SystemUserAccount) => {
    if (commandRunning.current) return
    if (user?.role !== RoleCode.SUPERVISOR) return blocked('Chỉ Giám sát được xem hồ sơ chỉnh sửa tài khoản.')
    const request = ++detailAttempt.current, epoch = authEpoch
    setUserToEdit(account); setSnapshot(null); setPhonePending(null); setFreshSnapshot(null); setDetailError(''); setDetailLoading(true)
    setEditFullName(account.full_name); setEditEmail(account.email); setEditPhone(account.phone || ''); setEditRole(account.role)
    setEditSelectedProjectIds(account.assigned_project_ids || []); setEditProjectScope(account.project_scope)
    setEditStatus(account.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE')
    try {
      const result = await personnelSnapshot(account.id)
      if (request !== detailAttempt.current || useAuthStore.getState().authEpoch !== epoch) return
      setSnapshot(result); setUserToEdit({ ...account, ...result.account, project_memberships: account.project_memberships, assigned_project_ids: account.assigned_project_ids, project_scope: account.project_scope })
      setEditFullName(result.account.full_name); setEditEmail(result.account.email); setEditPhone(result.account.phone || ''); setEditRole(result.account.role); setEditStatus(result.account.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE')
      const held = pendingPersonnelPhone(); setPhonePending(held)
      if (held?.userId === account.id) setEditPhone(held.phone)
    } catch (error) { if (request === detailAttempt.current && useAuthStore.getState().authEpoch === epoch) setDetailError(personnelMessage(error)) }
    finally { if (request === detailAttempt.current && useAuthStore.getState().authEpoch === epoch) setDetailLoading(false) }
  }

  // Toggle dự án trong Edit Modal
  const toggleEditProject = (projectId: string) => {
    setEditSelectedProjectIds((prev) =>
      prev.includes(projectId) ? prev.filter((id) => id !== projectId) : [...prev, projectId]
    )
  }

  const selectAllEditProjects = () => {
    setEditSelectedProjectIds(projectsList.map((p) => p.id))
  }

  const clearAllEditProjects = () => {
    setEditSelectedProjectIds([])
  }

  // Toggle dự án trong Add/Invite Modal
  const toggleNewPersonnelProject = (projectId: string) => {
    if (!projectsList.some(p => p.id === projectId) || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(projectId)) return
    setNewPersonnelProjectIds((prev) =>
      prev.includes(projectId) ? prev.filter((id) => id !== projectId) : [...prev, projectId]
    )
  }

  const selectAllNewPersonnelProjects = () => {
    setNewPersonnelProjectIds(projectsList.filter(p => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(p.id)).map((p) => p.id))
  }

  const clearAllNewPersonnelProjects = () => {
    setNewPersonnelProjectIds([])
  }

  // Toggle dự án trong Assign Modal
  const toggleAssignExistingProject = (projectId: string) => {
    setAssignExistingProjectIds((prev) =>
      prev.includes(projectId) ? [] : [projectId]
    )
  }

  const selectAllAssignExistingProjects = () => {
    setAssignExistingProjectIds(projectsList.map((p) => p.id))
  }

  const clearAllAssignExistingProjects = () => {
    setAssignExistingProjectIds([])
  }

  const handleSaveEdit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!userToEdit || !snapshot || detailLoading || commandRunning.current) return
    const epoch = authEpoch, target = userToEdit.id, request = detailAttempt.current
    const current = () => useAuthStore.getState().authEpoch === epoch && request === detailAttempt.current
    if (user?.role !== RoleCode.SUPERVISOR) return blocked('Chỉ Giám sát được sửa số điện thoại nhân sự.')
    if (snapshot.account.status !== 'ACTIVE' || ![RoleCode.PROJECT_MANAGER, RoleCode.DRONE_OPERATOR, RoleCode.REPAIR_CREW].includes(snapshot.account.role)) return blocked('Chỉ sửa số điện thoại cho PM, Operator hoặc Crew đang hoạt động.')
    if (editRole !== snapshot.account.role || editStatus !== 'ACTIVE') return blocked(personnelBlocks.account)
    const phone = editPhone.trim().replace(/[\s.-]/g, '')
    if (!/^\+?[0-9]{7,15}$/.test(phone)) return blocked('Số điện thoại cần 7–15 chữ số, có thể có dấu + ở đầu.')
    if (!phonePending && phone === snapshot.account.phone) return triggerNoticeRef.current('Chưa có thay đổi số điện thoại để lưu.', 'info')
    commandRunning.current = true; setCommandBusy(true)
    try {
      await savePersonnelPhone(target, phone, phonePending?.etag || snapshot.etag, !!phonePending)
      if (!current()) return
      setPhonePending(null); setUserToEdit(null); commandRunning.current = false; setCommandBusy(false)
      const refreshed = await loadUsers()
      if (current()) triggerNoticeRef.current(refreshed ? 'Đã lưu và đọc lại số điện thoại. Không thay đổi các thông tin tài khoản khác.' : 'Đã lưu số điện thoại; danh sách chưa tải lại đầy đủ. Hãy thử tải lại.', refreshed ? 'success' : 'warning')
    } catch (error: any) {
      if (!current()) return
      const held = pendingPersonnelPhone()
      const message = held && !held.receipt && !held.conflict && !held.keyConflict && !held.rejected && (!error?.response || error.response.status >= 500)
        ? 'Chưa rõ kết quả trên máy chủ. Hãy đối chiếu hoặc gửi lại đúng yêu cầu số điện thoại đã giữ.' : personnelMessage(error)
      setPhonePending(held); setDetailError(message); triggerNoticeRef.current(message, 'error')
    } finally { if (current()) { commandRunning.current = false; setCommandBusy(false) } }
  }
  const readFreshPhone = async () => {
    if (!userToEdit || commandRunning.current) return
    const epoch = authEpoch, request = ++detailAttempt.current
    setFreshSnapshot(null)
    setDetailLoading(true)
    try { const fresh = await personnelSnapshot(userToEdit.id); if (epoch === useAuthStore.getState().authEpoch && request === detailAttempt.current) setFreshSnapshot(fresh) }
    catch (error) { if (epoch === useAuthStore.getState().authEpoch && request === detailAttempt.current) setDetailError(personnelMessage(error)) }
    finally { if (epoch === useAuthStore.getState().authEpoch && request === detailAttempt.current) setDetailLoading(false) }
  }
  const acceptFreshPhone = () => {
    if (!freshSnapshot) return
    acceptPhoneVersion(); setSnapshot(freshSnapshot); setEditRole(freshSnapshot.account.role); setEditStatus(freshSnapshot.account.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE'); setEditFullName(freshSnapshot.account.full_name); setEditEmail(freshSnapshot.account.email); setUserToEdit(old => old ? { ...old, ...freshSnapshot.account, project_memberships: old.project_memberships, assigned_project_ids: old.assigned_project_ids, project_scope: old.project_scope } : null); setPhonePending(null); setFreshSnapshot(null); setDetailError('Đã giữ số mới và chọn phiên bản vừa đọc. Hãy kiểm tra rồi lưu lại.')
  }
  const handleAddPersonnelSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (addPersonnelTab === 'ASSIGN') return handlePrimarySubmit()
    if (invitationRunning.current) return
    if (user?.role !== RoleCode.SUPERVISOR) return blocked('Chỉ Giám sát được gửi lời mời nhân sự.')
    if (projectsError || isLoading) return blocked('Cần tải đầy đủ phạm vi dự án trước khi gửi lời mời.')
    if (newPersonnelProjectIds.some(id => !projectsList.some(p => p.id === id))) return blocked('Dự án đã chọn không còn trong phạm vi máy chủ.')
    let input
    try { input = invitationInput({ email: newPersonnelEmail, role: newPersonnelRole, projectIds: newPersonnelProjectIds }) }
    catch { return blocked('Email, vai trò hoặc dự án nhận lời mời chưa hợp lệ.') }
    const epoch = authEpoch
    invitationRunning.current = true; setInvitationBusy(true)
    try {
      const receipt = await personnelService.createInvitation({ email: input.email, role: newPersonnelRole, projectIds: input.projectIds })
      if (useAuthStore.getState().authEpoch !== epoch) return
      if (!receipt?.id || !receipt.version || !receipt.status || !Number.isFinite(Date.parse(receipt.expiresAt))) throw new Error('invalid_receipt')
      triggerNoticeRef.current('Máy chủ đã tiếp nhận lời mời nhân sự.', 'success')
      setShowAddPersonnelModal(false)
    } catch (error: any) {
      if (useAuthStore.getState().authEpoch === epoch) blocked(error?.response?.status === 401 && useAuthStore.getState().isAuthenticated
        ? 'Chưa gửi được lời mời bằng phiên Web.'
        : !error?.response || error.response.status >= 500
        ? 'Chưa rõ kết quả gửi lời mời. Giữ nguyên nội dung để thử lại.' : personnelMessage(error))
    } finally { invitationRunning.current = false; if (useAuthStore.getState().authEpoch === epoch) setInvitationBusy(false) }
  }
  const handleConfirmResetPassword = async (userId: string, password: string) => {
    try {
      await personnelService.adminResetPassword(userId, password)
      triggerNoticeRef.current('Đã cấp mật khẩu tạm; nhân sự phải đổi mật khẩu ở lần đăng nhập tới.', 'success')
    } catch (error: any) {
      blocked(personnelMessage(error))
      throw error
    }
  }
  const loadMembershipHistory = async (verifiedHistory?: SystemUserAccount['project_memberships']) => {
    if (!selectedUserDetail || user?.role !== RoleCode.SUPERVISOR) return
    if (verifiedHistory) {
      historyAttempt.current++
      setHistory(verifiedHistory)
      setHistoryError('')
      setHistoryLoading(false)
      setHistoryLoaded(true)
      return
    }
    if (isLoading) { setHistoryError('Danh sách dự án chưa tải xong. Hãy thử lại sau.'); return }
    setHistoryLoading(true); setHistoryLoaded(false)
    const request = ++historyAttempt.current, epoch = authEpoch, target = selectedUserDetail.id
    const results = await mapConcurrent(projectsList, 4, async (project) => {
      try {
        const rows = await projectService.fetchProjectMembers(project.id, true)
        return {
          status: 'fulfilled' as const,
          value: rows
            .filter((m) => m.userId === target)
            .map((m) => ({ ...m, projectId: project.id, projectName: project.name })),
        }
      } catch (reason) {
        return { status: 'rejected' as const, reason }
      }
    })
    if (request !== historyAttempt.current || useAuthStore.getState().authEpoch !== epoch) return
    setHistoryLoading(false); setHistoryLoaded(true)
    setHistory(results.flatMap(r => r.status === 'fulfilled' ? r.value : [])); setHistoryError(results.some(r => r.status === 'rejected') || projectsError ? 'Lịch sử chưa tải đầy đủ. Hãy thử lại.' : '')
  }

  return {
    usersList,
    projectsList, projectsError, loadProjects, snapshotReady: !!snapshot, detailLoading, detailError, commandBusy, phonePending, freshSnapshot, readFreshPhone, acceptFreshPhone, history, historyError, historyLoading, historyLoaded, loadMembershipHistory, revisePhone: () => { reviseRejectedPhone(); setPhonePending(null) },
    closeEdit: () => { if (commandRunning.current) return; detailAttempt.current++; setUserToEdit(null) },
    openDetail: (account: SystemUserAccount | null) => { historyAttempt.current++; setHistory([]); setHistoryError(''); setHistoryLoading(false); setHistoryLoaded(false); setSelectedUserDetail(account) },
    isLoading,
    error,
    loadUsers,
    setUsersList,
    userRoleFilter,
    setUserRoleFilter,
    userSearchTerm,
    setUserSearchTerm,
    filteredUsers,
    showSuspendModal,
    setShowSuspendModal: closeStatus,
    statusAction, statusBusy, statusLoading, statusError, statusPending, statusComparison, abandonStatus,
    statusBlockedReason: statusBusy ? 'Đang gửi/đọc lại yêu cầu.' : statusLoading ? 'Đang đọc snapshot tài khoản.' : statusPending?.conflict && statusPending.conflictStatus !== 412 ? 'Xung đột key; cần đối chiếu yêu cầu gốc.' : !statusSnapshot && !statusPending ? 'Chưa đọc được snapshot tài khoản.' : '',
    userToSuspend,
    setUserToSuspend: (account: SystemUserAccount | null) => { void openStatus(account, 'SUSPENDED') },
    suspendReason,
    setSuspendReason,
    userToResetPassword,
    setUserToResetPassword,
    showResetPasswordModal,
    setShowResetPasswordModal,
    handleConfirmResetPassword,
    selectedUserDetail,
    setSelectedUserDetail,
    userToEdit,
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
    showAddPersonnelModal,
    setShowAddPersonnelModal: closeAdd,
    primarySnapshot, primaryPending, primaryBusy, primaryMessage, primaryComparison, cancelAdd,
    primaryBlockedReason:primaryPending?'':primaryPmInputIssue(primarySnapshot,assignEffectiveFrom,assignReason),
    primaryDateError:primaryPending||!primarySnapshot?'':primaryPmInputIssue(primarySnapshot,assignEffectiveFrom,'Kiểm tra ngày'),
    primaryReasonError:primaryPending?'':!assignReason.trim()?'Nhập lý do điều chuyển.':assignReason.trim().length>1000?'Lý do không quá 1000 ký tự.':'',
    addPersonnelTab,
    setAddPersonnelTab,
    newPersonnelName,
    setNewPersonnelName,
    newPersonnelEmail,
    setNewPersonnelEmail,
    newPersonnelPhone,
    setNewPersonnelPhone,
    newPersonnelRole,
    setNewPersonnelRole,
    newPersonnelProjectIds,
    invitationBusy,
    toggleNewPersonnelProject,
    selectAllNewPersonnelProjects,
    clearAllNewPersonnelProjects,
    assignExistingUserId,
    setAssignExistingUserId,
    assignExistingProjectIds,
    setAssignExistingProjectIds,
    assignEffectiveFrom,
    setAssignEffectiveFrom,
    assignReason,
    setAssignReason,
    toggleAssignExistingProject,
    selectAllAssignExistingProjects,
    clearAllAssignExistingProjects,
    handleConfirmSuspend,
    handleRestoreUser,
    handleOpenEdit,
    handleSaveEdit,
    handleAddPersonnelSubmit
  }
}
