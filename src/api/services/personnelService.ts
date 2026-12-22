/**
 * Service Quản Trị Nhân Sự & Phân Quyền (Staff Directory, Users, Invitations)
 * Tuân thủ 100% Spec 17_10 và OpenAPI Candidate3:
 * - API-237: GET /api/v1/users - Danh sách nhân sự
 * - API-238: GET /api/v1/users/{userId} - Chi tiết tài khoản & ETag
 * - API-239: PATCH /api/v1/users/{userId} - Cập nhật trạng thái / vai trò
 * - API-240: POST /api/v1/users/{userId}/password-reset - Đặt lại mật khẩu tạm
 * - API-032: POST /api/v1/invitations - Gửi lời mời nhân sự và gán dự án
 * - API-112: GET /api/v1/projects/{projectId}/members - Thành viên dự án
 */

import { apiClient } from '../client'
import { verifiedVersionEtag } from '../versionEtag'
import { mapConcurrent } from '../../utils/mapConcurrent'
import { RoleCode } from '../../types/enums'
import { SystemUserAccount } from '../../types/domain'
import { projectService } from './projectService'
import { userDirectory } from './userDirectory'
import { useAuthStore } from '../../store/authStore'

const memberWrites = new Set<string>()
const supervisorSyncs = new Map<string, Promise<boolean>>()
type ProjectMemberRole = 'OPERATOR' | 'CREW'
type ProjectMemberSelection = { userId: string; role: ProjectMemberRole }

export function projectMemberErrorMessage(error: any): string {
  console.warn('[Project members]', { status: error?.response?.status, code: error?.response?.data?.code,
    correlationId: error?.response?.data?.correlationId || error?.response?.headers?.['x-correlation-id'] })
  switch (error?.response?.status) {
    case 400: return 'Thông tin nhân sự chưa hợp lệ.'
    case 401: return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    case 403: return 'Bạn không có quyền quản lý thành viên của dự án này.'
    case 404: return 'Không tìm thấy dự án hoặc nhân sự.'
    case 409: return 'Nhân sự đã được thêm vào dự án hoặc membership đã thay đổi.'
    case 412: return 'Dữ liệu đã thay đổi. Vui lòng tải lại rồi thử lại.'
    case 428: return 'Thiếu thông tin phiên bản để thực hiện thao tác.'
    case 500: return 'Hệ thống đang gặp lỗi. Vui lòng thử lại sau.'
    default: return !error?.response && (error?.request || /network|timeout/i.test(error?.message || ''))
      ? 'Không thể kết nối đến hệ thống.' : 'Không thể hoàn tất yêu cầu.'
  }
}

export interface StaffUserDto {
  userId: string
  displayName?: string | null
  email?: string | null
  phoneNumber?: string | null
  role?: string | null
  status?: string | null
}

export interface StaffPageResponseDto {
  items: StaffUserDto[] | null
  nextCursor?: string | null
  asOf: string
}

export interface PrimaryProjectManagerReadDto {
  membershipId: string
  userId: string
  displayName?: string | null
  validFrom: string
  validTo?: string | null
  membershipVersion?: string | null
}

export interface ProjectMemberDto {
  membershipId: string
  userId: string
  displayName?: string | null
  role?: string | null
  isPrimary?: boolean
  status?: string | null
  validFrom?: string | null
  validTo?: string | null
  membershipVersion?: string | null
}

export interface ProjectMembersPageDto {
  items: ProjectMemberDto[] | null
  nextCursor?: string | null
  asOf: string
}

export interface UserDetailDto {
  id: string
  displayName?: string | null
  role?: string | null
  version?: string | null
}

export interface CreateInvitationPayload {
  email: string
  role: 'SUPERVISOR' | 'PM' | 'OPERATOR' | 'CREW'
  projectIds: string[]
}

export interface InvitationResponseDto {
  id: string
  status: string
  expiresAt: string
  version: string
}

export function invitationInput(payload: { email: string; role: RoleCode; projectIds: string[] }): CreateInvitationPayload {
  const email = payload.email.trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Email nhận lời mời chưa hợp lệ.')
  if (![RoleCode.PROJECT_MANAGER, RoleCode.DRONE_OPERATOR, RoleCode.REPAIR_CREW].includes(payload.role)) throw new Error('Vai trò lời mời chưa hợp lệ.')
  const projectIds = [...new Set(payload.projectIds)].sort()
  if (projectIds.some(id => !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))) throw new Error('Cần định danh dự án thật từ máy chủ.')
  return { email, role: mapRoleCodeToBackendRole(payload.role) as 'PM' | 'OPERATOR' | 'CREW', projectIds }
}

export interface UpdateUserPayload {
  status: 'ACTIVE' | 'SUSPENDED'
  role: 'SUPERVISOR' | 'PM' | 'OPERATOR' | 'CREW' | 'REPORTER'
  reason: string
}

const invitationWrites = new Set<string>()
const invitationCommands = new Map<string, { fingerprint: string; key: string }>()
if (typeof (useAuthStore as { subscribe?: unknown } | undefined)?.subscribe === 'function') {
  useAuthStore.subscribe((state, previous) => {
    if (state.authEpoch !== previous.authEpoch || state.user?.id !== previous.user?.id || !state.isAuthenticated) {
      invitationCommands.clear()
    }
  })
}

// Chuyển role từ wire format (Candidate3) sang RoleCode FE
export function mapBackendRoleToRoleCode(rawRole?: string | null): RoleCode {
  const normalized = (rawRole || '').toUpperCase().trim()
  if (normalized === 'SUPERVISOR') return RoleCode.SUPERVISOR
  if (normalized === 'PM' || normalized === 'PROJECT_MANAGER') return RoleCode.PROJECT_MANAGER
  if (normalized === 'OPERATOR' || normalized === 'DRONE_OPERATOR') return RoleCode.DRONE_OPERATOR
  if (normalized === 'CREW' || normalized === 'REPAIR_CREW') return RoleCode.REPAIR_CREW
  if (normalized === 'REPORTER') return RoleCode.REPORTER
  return RoleCode.PROJECT_MANAGER
}

// Chuyển RoleCode FE sang wire format backend
export function mapRoleCodeToBackendRole(role: RoleCode): 'SUPERVISOR' | 'PM' | 'OPERATOR' | 'CREW' | 'REPORTER' {
  switch (role) {
    case RoleCode.SUPERVISOR:
      return 'SUPERVISOR'
    case RoleCode.PROJECT_MANAGER:
      return 'PM'
    case RoleCode.DRONE_OPERATOR:
      return 'OPERATOR'
    case RoleCode.REPAIR_CREW:
      return 'CREW'
    case RoleCode.REPORTER:
      return 'REPORTER' as any
    default:
      return 'PM'
  }
}

// Lấy nhãn tiếng Việt chuẩn cho từng vai trò
export function getRoleLabel(role: RoleCode): string {
  switch (role) {
    case RoleCode.SUPERVISOR:
      return 'Giám sát (CĐT)'
    case RoleCode.PROJECT_MANAGER:
      return 'Chỉ huy trưởng (PM)'
    case RoleCode.DRONE_OPERATOR:
      return 'Kỹ sư Drone'
    case RoleCode.REPAIR_CREW:
      return 'Đội trưởng thi công'
    case RoleCode.REPORTER:
      return 'Người phản ánh (Reporter)'
    default:
      return 'Nhân sự kỹ thuật'
  }
}

export const personnelService = {
  syncProjectSupervisors(projectId: string): Promise<boolean> {
    const { user, authEpoch } = useAuthStore.getState()
    if (!user || user.role !== RoleCode.SUPERVISOR || user.must_change_password) return Promise.resolve(false)
    const scope = `${authEpoch}:${user.id}:${projectId}`
    const pending = supervisorSyncs.get(scope)
    if (pending) return pending
    const sync = async () => {
      const [directory, history] = await Promise.all([
        this.fetchStaffDirectory({ role: 'SUPERVISOR', status: 'ACTIVE' }),
        projectService.fetchProjectMembers(projectId, true),
      ])
      // Never restore a revoked, expired or otherwise historical membership automatically.
      const known = new Set(history.map(m => m.userId))
      const missing = new Set(directory.filter(u => u.role === 'SUPERVISOR' && u.status === 'ACTIVE' &&
        u.userId && !known.has(u.userId)).map(u => u.userId))
      if (!missing.size) return false
      const current = () => {
        const state = useAuthStore.getState()
        if (state.authEpoch !== authEpoch || state.user?.id !== user.id || state.user.role !== RoleCode.SUPERVISOR)
          throw new Error('Phiên làm việc đã thay đổi.')
      }
      for (const id of missing) {
        current()
        try {
          await this.grantSupervisor(projectId, id)
        } catch (error: any) {
          const status = error.response?.status
          if (status === 401 || status === 403) throw error
          if (status !== 409 && status !== 404) throw error
        }
      }
      current()
      const members = await projectService.fetchProjectMembers(projectId, true)
      const today = new Date().toISOString().slice(0, 10)
      for (const m of members) {
        if (m.role === 'SUPERVISOR' && m.status === 'ACTIVE' && m.validFrom && m.validFrom <= today &&
          (!m.validTo || m.validTo >= today)) missing.delete(m.userId)
      }
      if (missing.size) throw new Error(`Chưa xác nhận được quyền của ${missing.size} giám sát. Kiểm tra trạng thái tài khoản và danh sách thành viên.`)
      return true
    }
    const work = sync().finally(() => supervisorSyncs.delete(scope))
    supervisorSyncs.set(scope, work)
    return work
  },

  async grantSupervisor(projectId: string, userId: string): Promise<ProjectMemberDto> {
    const { user, authEpoch } = useAuthStore.getState()
    if (!user || user.role !== RoleCode.SUPERVISOR || user.must_change_password) {
      throw new Error('Tài khoản không có quyền cấp quyền giám sát.')
    }
    const slot = `rg_sup_member_${user.id}_${projectId}_${userId}`
    if (memberWrites.has(slot)) throw new Error('Đang cấp quyền giám sát.')
    const key = sessionStorage.getItem(slot) || crypto.randomUUID()
    sessionStorage.setItem(slot, key)
    memberWrites.add(slot)
    try {
      const { data, status } = await apiClient.post<ProjectMemberDto>(`/projects/${projectId}/supervisor-members`,
        { userId }, { headers: { 'Idempotency-Key': key } })
      if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên làm việc đã thay đổi.')
      if (status !== 201 || data?.userId !== userId || data.role !== 'SUPERVISOR' || data.status !== 'ACTIVE' || !data.membershipId) {
        throw new Error('Chưa xác minh được kết quả cấp quyền. Hãy tải lại danh sách.')
      }
      sessionStorage.removeItem(slot)
      return data
    } catch (error: any) {
      if ([400, 403, 404, 409, 422].includes(error.response?.status)) sessionStorage.removeItem(slot)
      throw error
    } finally {
      memberWrites.delete(slot)
    }
  },

  // Directory only: choosing a PM must not depend on project/member/statistic reads.
  async fetchStaffDirectory(filters: { role?: string; status?: string; search?: string } = {}, signal?: AbortSignal): Promise<StaffUserDto[]> {
    const epoch = useAuthStore.getState().authEpoch
    const items: StaffUserDto[] = []
    const seen = new Set<string>()
    let cursor: string | undefined
    do {
      const res = await apiClient.get<StaffPageResponseDto>('/users', { params: { ...filters, limit: 100, cursor }, signal })
      signal?.throwIfAborted()
      if (useAuthStore.getState().authEpoch !== epoch) throw new Error('Phiên đã thay đổi; bỏ danh bạ cũ.')
      if (!Array.isArray(res.data?.items)) throw new Error('Danh bạ trả sai contract.')
      items.push(...res.data.items)
      cursor = res.data.nextCursor || undefined
      if (cursor && seen.has(cursor)) throw new Error('Cursor danh bạ bị lặp.')
      if (cursor) seen.add(cursor)
    } while (cursor)
    return items
  },

  /**
   * Lấy danh sách toàn bộ nhân sự từ CSDL Backend (API-237: GET /api/v1/users)
   * Kèm thông tin phân công dự án thực tế từ bảng ProjectMembers (API-112)
   */
  async fetchUsers(filters?: { role?: string; status?: string; search?: string }): Promise<SystemUserAccount[]> {
    const params: Record<string, any> = { limit: 100 }
    if (filters?.role && filters.role !== 'all') {
      params.role = mapRoleCodeToBackendRole(filters.role as RoleCode)
    }
    if (filters?.status && filters.status !== 'all') {
      params.status = filters.status
    }
    if (filters?.search && filters.search.trim()) {
      params.search = filters.search.trim()
    }

    // 1. Gọi API users
    const epoch = useAuthStore.getState().authEpoch
    const userItems: StaffUserDto[] = []
    const seen = new Set<string>()
    let cursor: string | undefined
    do {
      const usersRes = await apiClient.get<StaffPageResponseDto>('/users', { params: { ...params, cursor } })
      if (useAuthStore.getState().authEpoch !== epoch) throw new Error('Phiên đã thay đổi; bỏ danh bạ cũ.')
      if (!Array.isArray(usersRes.data?.items)) throw new Error('Danh bạ trả sai contract.')
      userItems.push(...usersRes.data.items)
      cursor = usersRes.data.nextCursor || undefined
      if (cursor && seen.has(cursor)) throw new Error('Cursor danh bạ bị lặp.')
      if (cursor) seen.add(cursor)
    } while (cursor)

    if (userItems.length > 0) {
      userDirectory.registerUsers(
        userItems.map((u) => ({
          id: u.userId,
          displayName: u.displayName || '',
          email: u.email || '',
          role: u.role || '',
          phone: u.phoneNumber || ''
        }))
      )
    }

    // 2. Tải danh sách dự án và thành viên để ghép đúng tên dự án đang phụ trách
    let projectMap: Record<string, string> = {}
    let userProjectMap: Record<string, string[]> = {}
    let userProjectIdsMap: Record<string, string[]> = {}

    const projects = await projectService.fetchProjectCatalog()
    projects.forEach((prj) => {
      projectMap[prj.id] = prj.name
    })

    // Nạp members cho các dự án với bounded concurrency để tránh storm khi có nhiều dự án
    await mapConcurrent(projects, 4, async (prj) => {
      const members = await projectService.fetchProjectMembers(prj.id)
      members.forEach((m) => {
        if (!userProjectMap[m.userId]) {
          userProjectMap[m.userId] = []
          userProjectIdsMap[m.userId] = []
        }
        if (!userProjectMap[m.userId].includes(prj.name)) {
          userProjectMap[m.userId].push(prj.name)
        }
        if (!userProjectIdsMap[m.userId].includes(prj.id)) {
          userProjectIdsMap[m.userId].push(prj.id)
        }
      })
    })

    // 3. Mapping sang SystemUserAccount cho UI
    return userItems.map((u) => {
      const roleCode = mapBackendRoleToRoleCode(u.role)
      const roleLabel = getRoleLabel(roleCode)
      const assignedProjects = Array.from(new Set(userProjectMap[u.userId] || []))
      const assignedProjectIds = Array.from(new Set(userProjectIdsMap[u.userId] || []))
      let projectScope = 'Chưa phân công dự án'
      if (roleCode === RoleCode.SUPERVISOR) {
        projectScope = 'Toàn bộ gói thầu Hoàng Hải'
      } else if (assignedProjects.length > 0) {
        projectScope = assignedProjects.join(', ')
      }

      const isSuspended = (u.status || '').toUpperCase() === 'SUSPENDED'
      const email = u.email || '—'
      const rawPhone = u.phoneNumber || (u as any).PhoneNumber || (u as any).phone
      const phone = (rawPhone && String(rawPhone).trim() && String(rawPhone).trim() !== '-')
        ? String(rawPhone).trim()
        : '—'

      return {
        id: u.userId,
        full_name: u.displayName || 'Chưa có tên trong API',
        email,
        phone,
        role: roleCode,
        role_label: roleLabel,
        project_scope: projectScope,
        assigned_project_ids: assignedProjectIds,
        device_info: '—',
        ip_address: '—',
        status: isSuspended ? 'SUSPENDED' : 'ACTIVE',
        last_active: '—',
        certificate: '—',
        joined_date: '—'
      }
    })
  },

  /**
   * Lấy chi tiết thông tin nhân sự và ETag (API-238: GET /api/v1/users/{userId})
   */
  async fetchUserDetail(userId: string): Promise<{ data: UserDetailDto; etag: string }> {
    const res = await apiClient.get<UserDetailDto>(`/users/${userId}`)
    const etag = verifiedVersionEtag(res.headers.etag, res.data?.version)
    if (!etag || !/^"[A-Za-z0-9+/]+={0,2}"$/.test(etag)) throw new Error('BE trả hồ sơ nhân sự sai ETag phiên bản.')
    return {
      data: res.data,
      etag
    }
  },

  /**
   * Cập nhật trạng thái (Đình chỉ / Khôi phục) hoặc vai trò của nhân sự (API-239: PATCH /api/v1/users/{userId})
   * Yêu cầu Header If-Match (ETag) và Idempotency-Key
   */
  async updateUser(
    userId: string,
    payload: UpdateUserPayload,
    etag?: string,
    idempotencyKey?: string
  ): Promise<{ data: UserDetailDto; etag: string }> {
    if (!etag || !idempotencyKey || !payload.reason.trim() || !['ACTIVE', 'SUSPENDED'].includes(payload.status) || !['SUPERVISOR', 'PM', 'OPERATOR', 'CREW', 'REPORTER'].includes(payload.role)) throw new Error('Thiếu snapshot/phiên bản hoặc payload trạng thái hợp lệ.')
    const response = await apiClient.patch<UserDetailDto>(`/users/${userId}`, payload, { headers: { 'If-Match': etag, 'Idempotency-Key': idempotencyKey } })
    return { data: response.data, etag: verifiedVersionEtag(response.headers.etag, response.data?.version) ?? '' }
  },

  /**
   * Đặt lại mật khẩu tạm thời cho nhân sự (API-240: POST /api/v1/users/{userId}/password-reset)
   */
  async adminResetPassword(userId: string, temporaryPassword: string, reason?: string): Promise<void> {
    const state = useAuthStore.getState()
    if (state.user?.role !== RoleCode.SUPERVISOR) throw new Error('Chỉ Giám sát được đặt lại mật khẩu nhân sự.')
    // BE: POST /users/{userId}/password-reset { temporaryPassword, reason } + Idempotency-Key → 204. Giao diện chưa có ô lý do.
    await apiClient.post(
      `/users/${userId}/password-reset`,
      { temporaryPassword, reason: reason?.trim() || 'Giám sát cấp mật khẩu tạm cho nhân sự' },
      { headers: { 'Idempotency-Key': crypto.randomUUID() } }
    )
  },

  /**
   * Phát hành thư mời kích hoạt tài khoản và gán dự án (API-032: POST /api/v1/invitations)
   */
  async createInvitation(payload: {
    email: string
    role: RoleCode
    projectIds: string[]
  }): Promise<InvitationResponseDto> {
    const state = useAuthStore.getState(), actor = state.user, epoch = state.authEpoch
    if (actor?.role !== RoleCode.SUPERVISOR) throw new Error('Chỉ Giám sát được gửi lời mời.')
    const body = invitationInput(payload), fingerprint = JSON.stringify(body), journal = `rg_invitation_${actor.id}`
    if (invitationWrites.has(journal)) throw new Error('Đang gửi lời mời. Vui lòng chờ.')
    const saved = sessionStorage.getItem(journal)
    const retrying = invitationCommands.has(journal) || !!saved
    const held: { fingerprint: string; key: string } = invitationCommands.get(journal) || (saved ? JSON.parse(saved) : { fingerprint, key: crypto.randomUUID() })
    if (held.fingerprint !== fingerprint || !held.key) throw new Error('Yêu cầu trước chưa rõ kết quả. Hãy giữ đúng nội dung để thử lại.')
    sessionStorage.setItem(journal, JSON.stringify(held))
    invitationCommands.set(journal, held); invitationWrites.add(journal)
    const current = () => useAuthStore.getState().authEpoch === epoch && useAuthStore.getState().user?.id === actor.id
    try {
      const response = await apiClient.post<InvitationResponseDto>('/invitations', body, { headers: { 'Idempotency-Key': held.key } })
      if (!current()) throw new Error('Phiên đã thay đổi; bỏ kết quả lời mời cũ.')
      const receipt = response.data
      if (response.status !== 201 || !receipt?.id || !receipt.version || !receipt.status || !Number.isFinite(Date.parse(receipt.expiresAt))) throw new Error('Chưa xác minh được kết quả lời mời. Hãy thử lại đúng nội dung.')
      sessionStorage.removeItem(journal); invitationCommands.delete(journal)
      return receipt
    } catch (error: any) {
      const status = error?.response?.status, code = error?.response?.data?.code
      if (current() && !retrying && status >= 400 && status < 500 && code !== 'duplicate_request') {
        sessionStorage.removeItem(journal); invitationCommands.delete(journal)
      }
      throw error
    } finally { invitationWrites.delete(journal) }
  },

  /**
   * Lấy danh sách thành viên trực thuộc một dự án (API-112: GET /api/v1/projects/{projectId}/members)
   */
  async fetchProjectMembers(projectId: string): Promise<ProjectMemberDto[]> {
    return projectService.fetchProjectMembers(projectId)
  },

  /**
   * Lấy thông tin Chỉ huy trưởng chính hiện tại của dự án (GET /api/v1/projects/{projectId}/primary-project-manager)
   */
  async getPrimaryProjectManager(projectId: string, signal?: AbortSignal): Promise<PrimaryProjectManagerReadDto | null> {
    const res = await apiClient.get<{ primaryProjectManager?: PrimaryProjectManagerReadDto | null }>(`/projects/${projectId}/primary-project-manager`, { signal })
    if (!res.data || !Object.prototype.hasOwnProperty.call(res.data, 'primaryProjectManager')) {
      throw new Error('Phân công PM chính trả sai contract.')
    }
    return res.data.primaryProjectManager ?? null
  },

  /**
   * Điều chuyển / Bàn giao Chỉ huy trưởng chính cho dự án (API-113: PUT /api/v1/projects/{projectId}/primary-project-manager)
   */
  async reassignPrimaryProjectManager(
    projectId: string,
    payload: {
      primaryProjectManagerUserId: string
      effectiveFrom: string
      reason: string
      expectedCurrentMembershipRowVersion: string
      operationId: string
    }
  ): Promise<{ previousMembershipId: string; currentMembershipId: string; currentMembershipRowVersion: string }> {
    if(useAuthStore.getState().user?.role!==RoleCode.SUPERVISOR)throw new Error('Chỉ Giám sát được chuyển PM chính.')
    return (await apiClient.put(`/projects/${projectId}/primary-project-manager`, payload)).data
  },

  /**
   * Lấy danh sách nhân sự đủ điều kiện thêm vào dự án (API: GET /api/v1/projects/{projectId}/members/eligible?role=OPERATOR|CREW)
   * Trả về danh sách user có sẵn trong hệ thống chưa gia nhập dự án
   */
  async fetchEligibleProjectMembers(
    projectId: string,
    params: {
      role: 'OPERATOR' | 'CREW'
      search?: string
      limit?: number
      cursor?: string
    }, signal?: AbortSignal
  ): Promise<{ items: (ProjectMemberSelection & { displayName: string })[]; nextCursor?: string }> {
    const epoch = useAuthStore.getState().authEpoch
    const items: (ProjectMemberSelection & { displayName: string })[] = []
    const seen = new Set<string>()
    let cursor = params.cursor
    do {
      const res = await apiClient.get(`/projects/${projectId}/members/eligible`, { params: { ...params, limit: 100, cursor }, signal })
      if (signal?.aborted || epoch !== useAuthStore.getState().authEpoch) throw new Error('Phiên đã thay đổi; bỏ danh sách eligible cũ.')
      if (!Array.isArray(res.data?.items)) throw new Error('Danh sách eligible trả sai contract.')
      if(res.data.items.some((r:any)=>!r.userId || r.displayName!=null&&typeof r.displayName!=='string' || r.role!==params.role || items.some(v=>v.userId===r.userId)) || new Set(res.data.items.map((r:any)=>r.userId)).size!==res.data.items.length)throw new Error('Danh sách nhân sự sai vai trò hoặc bị trùng; chưa chọn thành viên.')
      items.push(...res.data.items.map((r:any)=>({...r,displayName:r.displayName || 'Nhân sự chưa có tên'})))
      cursor = res.data.nextCursor || undefined
      if (cursor && seen.has(cursor)) throw new Error('Cursor eligible bị lặp.')
      if (cursor) seen.add(cursor)
    } while (cursor)
    return { items }

  },

  /**
   * PM Thêm nhân sự vào dự án (API: POST /api/v1/projects/{projectId}/members)
   * Header bắt buộc: Idempotency-Key
   * Lỗi 409 Conflict: thành viên đã active
   */
  pendingProjectMember(projectId:string):{userId:string;key:string;role?:ProjectMemberRole;receipt?:any;uncertain?:boolean}|null {
    const actor=useAuthStore.getState().user
    if(actor?.role!==RoleCode.PROJECT_MANAGER)return null
    const raw=sessionStorage.getItem(`rg_member_add_${actor.id}_${projectId}`)
    if(!raw)return null
    const held=JSON.parse(raw);if(!held.userId || !held.key)throw new Error('Journal phân công nhân sự thiếu tham chiếu; giữ nguyên để đối chiếu.')
    return held
  },
  async addProjectMember(
    projectId: string,
    userId: string,
    idempotencyKey?: string,
    role?: ProjectMemberRole
  ): Promise<any> {
    const state = useAuthStore.getState(), epoch = state.authEpoch, actor = state.user
    if (!actor || actor.role !== RoleCode.PROJECT_MANAGER) throw new Error('Chỉ PM được thêm Operator/Crew vào dự án.')
    const journalKey = `rg_member_add_${actor.id}_${projectId}`
    const saved = sessionStorage.getItem(journalKey)
    const command = saved ? JSON.parse(saved) : { userId, role, key: idempotencyKey || crypto.randomUUID() }
    if (command.userId !== userId) throw new Error('Lệnh thêm thành viên trước chưa đối chiếu xong; không tạo ý định mới.')
    command.role ??= role
    if (memberWrites.has(journalKey)) throw new Error('Đang gửi lệnh thêm thành viên.')
    const current = () => { if (useAuthStore.getState().authEpoch !== epoch || useAuthStore.getState().user?.id !== actor.id) throw new Error('Phiên thành viên đã thay đổi.') }
    const matches = (item: Awaited<ReturnType<typeof projectService.fetchProjectMembers>>[number]) =>
      item.userId === userId && item.status === 'ACTIVE' &&
      (command.role ? item.role === command.role : item.role === 'CREW' || item.role === 'OPERATOR')
    memberWrites.add(journalKey)
    try {
      current(); sessionStorage.setItem(journalKey, JSON.stringify(command))
      if (!command.receipt) {
        const res = await apiClient.post(`/projects/${projectId}/members`, { userId: command.userId }, {
          headers: { 'Idempotency-Key': command.key }, transformRequest: [(body: unknown) => { current(); return JSON.stringify(body) }]
        })
        current(); command.receipt = res.data; sessionStorage.setItem(journalKey, JSON.stringify(command))
      }
      const members = await projectService.fetchProjectMembers(projectId)
      current()
      const member = members.find(matches)
      if (!member) throw new Error('Đã nhận biên nhận nhưng chưa đọc lại được membership ACTIVE; không POST thêm.')
      if(command.receipt?.userId && command.receipt.userId!==member.userId || command.receipt?.membershipId && command.receipt.membershipId!==member.membershipId || command.receipt?.role && command.receipt.role!==member.role)throw new Error('GET thành viên không khớp biên nhận; giữ journal và chỉ đọc lại.')
      sessionStorage.removeItem(journalKey)
      return member
    } catch (error: any) {
      const status = error.response?.status, code = error.response?.data?.code
      const knownRejection = (status === 400 && code === 'validation_error') ||
        (status === 403 && code === 'access_forbidden') ||
        (status === 404 && ['project_not_found', 'identity_user_not_found'].includes(code)) ||
        (status === 409 && ['duplicate_request', 'idempotency_key_reused'].includes(code))
      if (!command.receipt && command.uncertain && status === 409 && code === 'duplicate_request') {
        // The API also uses this code when the project closes. Confirm the current membership before releasing the journal.
        const members = await projectService.fetchProjectMembers(projectId)
        current()
        const member = command.role && members.find(matches)
        if (member) {
          sessionStorage.removeItem(journalKey)
          return member
        }
      }
      if(!status || status>=500 || status===408){command.uncertain=true;sessionStorage.setItem(journalKey,JSON.stringify(command))}
      if (!command.receipt && !command.uncertain && knownRejection) sessionStorage.removeItem(journalKey)
      throw error
    } finally { memberWrites.delete(journalKey) }

  },

  async addProjectMembers(projectId: string, selection: ProjectMemberSelection[], signal?: AbortSignal) {
    const epoch = useAuthStore.getState().authEpoch
    const held = this.pendingProjectMember(projectId)
    const roles = new Map(selection.map(({ userId, role }) => [userId, role]))
    const ids = [...new Set(held ? [held.userId, ...roles.keys()] : roles.keys())]
    const added: string[] = []
    const failed: { userId: string; message: string }[] = []
    let pending: { userId: string; message: string } | null = null
    let attempted = 0

    for (const userId of ids) {
      if (signal?.aborted || useAuthStore.getState().authEpoch !== epoch) break
      attempted++
      try {
        await this.addProjectMember(projectId, userId, undefined, roles.get(userId))
        added.push(userId)
      } catch (error) {
        const failure = { userId, message: projectMemberErrorMessage(error) }
        if (this.pendingProjectMember(projectId)) {
          pending = failure
          break
        }
        failed.push(failure)
      }
    }

    return { added, failed, pending, unsent: ids.length - attempted }
  },

  /**
   * Supervisor đặt/sửa số điện thoại nhân sự (API: PATCH /api/v1/users/{userId}/phone-number)
   * Áp dụng cho tài khoản active có role PM, OPERATOR, CREW.
   * Headers: If-Match: "<ETag>" và Idempotency-Key
   * Khi đổi số, backend đặt PhoneNumberConfirmed = false.
   */
  async updateUserPhoneNumber(
    userId: string,
    phoneNumber: string,
    options?: { etag?: string; idempotencyKey?: string }
  ): Promise<void> {
    if (useAuthStore.getState().user?.role !== RoleCode.SUPERVISOR) throw new Error('Chỉ Giám sát được cập nhật số điện thoại.')
    const etag = options?.etag
    if (!etag || !/^"[A-Za-z0-9+/]+={0,2}"$/.test(etag)) throw new Error('Cần phiên bản người dùng đã xem trước khi cập nhật.')
    const phone = phoneNumber.trim()
    if (!/^\+?[0-9]{7,15}$/.test(phone)) throw new Error('Số điện thoại chưa hợp lệ.')
    const headers: Record<string, string> = {
      'If-Match': etag,
      'Idempotency-Key': options?.idempotencyKey || crypto.randomUUID(),
    }
    if (!useAuthStore.getState().token) {
      headers['X-CSRF-TOKEN'] = await useAuthStore.getState().ensureCsrfToken()
    }
    const response = await apiClient.patch(`/users/${userId}/phone-number`, { phoneNumber: phone }, { headers })
    if (response.status !== 204) {
      throw new Error('Phản hồi cập nhật số điện thoại không đúng contract 204; hãy đọc lại hồ sơ.')
    }
  }
}

