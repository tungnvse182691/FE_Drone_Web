import { apiClient } from '../client'
import { isAxiosError } from 'axios'
import { useAuthStore } from '../../store/authStore'
import { personnelService } from './personnelService'

// PM/Supervisor: yêu cầu tiếp nhận nghiệp vụ (BusinessDuty), chỉ định người phụ trách đồng hồ (ClockDuty), bản tóm tắt tuần (H6).
export interface DutyAppointment { [key: string]: unknown }
export interface DutyRequest {
  id: string; projectId: string; kind: string; sourceKind: string; sourceId: string; scopeId: string
  responsibleActorId?: string | null; responsibleRole?: string | null; requestedAt: string
  receivingState: string; waitingSeconds?: number; acknowledgmentId?: string | null; acknowledgedBy?: string | null; acknowledgedAt?: string | null
  clockId?: string | null; originalDueAt?: string | null; currentDueAt?: string | null; completedAt?: string | null
  version: string; appointments?: DutyAppointment[]
}
export interface DutyClock { id: string; projectId: string; kind: string; targetId: string; currentDueAt: string; overdue: boolean; completedAt?: string | null; appointedActorId?: string | null; appointedRole?: string | null; version: string; appointments?: DutyAppointment[] }
export interface WeeklyDigest { id: string; projectId: string; recipientId?: string; scheduledAtUtc?: string; recoveredAtUtc?: string; pendingAtRecovery?: { clockId: string; targetId: string; kind: string; originEventId?: string; originAtUtc?: string; dueAtRecoveryUtc?: string }[]; recoveryPeriods?: string[] }
export interface DutyProject { projectId: string; projectCode?: string; name?: string }
interface DutyClockCursor { actorId: string; projectId: string; role: string | number; afterDueAtUtc: string; afterClockId: string }

const quote = (v: string) => (v.startsWith('"') ? v : `"${v}"`)
const GUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/

type DutyAction = 'ack' | 'appointment' | 'clock'
type DutyBody = { claimedDeviceAt?: null; assigneeId?: string; reason?: string }
type DutyReceipt = DutyRequest & Partial<DutyClock>
interface DutyCommand { key:string; version:string; body:DutyBody; receipt?:DutyReceipt; rejected?:true }
const commands=new Set<string>()
function dutyScope() {
  const {user,authEpoch}=useAuthStore.getState()
  if (!user || !['PROJECT_MANAGER','SUPERVISOR'].includes(user.role)) throw new Error('Chưa có quyền cập nhật phân công.')
  return {user,authEpoch}
}
function dutyKey(action:DutyAction, projectId:string, id:string) {
  return ['rg_duty',useAuthStore.getState().user?.id,projectId,action,id].join(':')
}

async function applyDuty(action:DutyAction,projectId:string,id:string,prepare:()=>Promise<{version:string;body:DutyBody}>) {
  const scope=dutyScope(), storage=dutyKey(action, projectId, id)
  const active=()=>{const next=dutyScope();if(next.authEpoch!==scope.authEpoch||next.user.id!==scope.user.id||next.user.role!==scope.user.role)throw new Error('Phiên phân công đã thay đổi.')}
  if(action!=='ack'&&scope.user.role!=='SUPERVISOR')throw new Error('Chỉ Giám sát được chỉ định.')
  if(commands.has(storage))throw new Error('Đang đối chiếu yêu cầu.')
  commands.add(storage)
  try {
    const endpoint='/projects/'+projectId+(action==='clock'?'/clocks/'+id+'/appointments':'/receiving-requests/'+id+'/'+action)
    const read=async()=> {
      const current=action==='clock'?(await dutyService.clocks(projectId)).find(row=>row.id===id):await dutyService.request(projectId,id)
      active()
      if(!current)throw new Error('Không đọc lại được phạm vi yêu cầu.')
      return current
    }
    const saved=sessionStorage.getItem(storage)
    const command:DutyCommand=saved?JSON.parse(saved):{...(await prepare()),key:crypto.randomUUID()}
    active()
    if(command.rejected){await read();sessionStorage.removeItem(storage);throw new Error('Yêu cầu đã thay đổi. Đọc lại trước khi gửi yêu cầu mới.')}
    sessionStorage.setItem(storage,JSON.stringify(command))
    if(!command.receipt){
      try {
        const {data}=await apiClient.post<DutyReceipt>(endpoint,command.body,{
          headers:{'Idempotency-Key':command.key,'If-Match':quote(command.version)},
          transformRequest:[(body:unknown)=>{active();return JSON.stringify(body)}],
        })
        command.receipt=data??{} as DutyReceipt;sessionStorage.setItem(storage,JSON.stringify(command))
      } catch(error) {
        if(isAxiosError(error)&&error.response?.status===409&&error.response.data?.code==='concurrency_conflict'){
          active();command.rejected=true;sessionStorage.setItem(storage,JSON.stringify(command))
          await read();sessionStorage.removeItem(storage)
        }
        throw error
      }
    }
    active()
    const receipt=command.receipt
    if(receipt.id!==id||!receipt.version)throw new Error('Chưa xác minh được biên nhận phân công.')
    const readback=await read()
    if(action==='ack'){
      const current=readback as DutyRequest
      if(!receipt.acknowledgmentId||receipt.acknowledgedBy!==scope.user.id||
        current.acknowledgmentId!==receipt.acknowledgmentId||current.acknowledgedBy!==receipt.acknowledgedBy)throw new Error('Chưa đọc lại được xác nhận tiếp nhận.')
    }else{
      const appointment=receipt.appointments?.at(-1)
      const who=action==='clock'?receipt.appointedActorId:receipt.responsibleActorId
      if(who!==command.body.assigneeId||!appointment?.id||!readback.appointments?.some(row=>row.id===appointment.id))throw new Error('Chưa đọc lại được biên nhận chỉ định.')
    }
    sessionStorage.removeItem(storage)
  }finally{commands.delete(storage)}
}

export const dutyService = {
  pending(action:DutyAction, projectId:string, id:string) { return !!sessionStorage.getItem(dutyKey(action, projectId, id)) },
  async projects(): Promise<DutyProject[]> {
    const rows: DutyProject[] = []
    let cursor: string | null | undefined
    for (let i = 0; i < 20; i++) {
      const { data } = await apiClient.get<{ items?: DutyProject[]; nextCursor?: string | null }>('/projects', { params: cursor ? { cursor } : undefined })
      if (!Array.isArray(data?.items)) throw new Error('Danh sách dự án sai contract.')
      rows.push(...data.items)
      cursor = data.nextCursor
      if (!cursor) break
    }
    return rows
  },
  /** GET /projects/{p}/receiving-requests (phân trang bằng `continuation`/`after`). */
  async requests(projectId: string): Promise<DutyRequest[]> {
    const rows: DutyRequest[] = []
    const cursors = new Set<string>()
    let after: string | undefined
    for (let i = 0; i < 20; i++) {
      const { data } = await apiClient.get<{ items?: DutyRequest[]; continuation?: string | null }>(`/projects/${projectId}/receiving-requests`, { params: { limit: 50, after } })
      if (!Array.isArray(data?.items)) throw new Error('Danh sách yêu cầu tiếp nhận sai contract.')
      rows.push(...data.items)
      after = data.continuation || undefined
      if (!after) return rows
      if (cursors.has(after)) throw new Error('Trang yêu cầu tiếp nhận bị lặp.')
      cursors.add(after)
    }
    throw new Error('Chưa tải hết yêu cầu tiếp nhận.')
  },
  /** GET /projects/{p}/receiving-requests/{id} — dùng version mới nhất cho If-Match. */
  async request(projectId: string, requestId: string): Promise<DutyRequest> {
    const { data } = await apiClient.get<DutyRequest>(`/projects/${projectId}/receiving-requests/${requestId}`)
    if (data?.id !== requestId || !data.version) throw new Error('BE trả yêu cầu tiếp nhận sai ID/version.')
    return data
  },
  /** POST …/receiving-requests/{id}/ack — người chịu trách nhiệm hiện tại xác nhận đã nhận. */
  async ack(projectId: string, requestId: string) {
    return applyDuty('ack',projectId,requestId,async()=>{
      const scope=dutyScope(), current=await this.request(projectId,requestId)
      const role=scope.user.role==='SUPERVISOR'?'Supervisor':'ProjectManager'
      if(current.responsibleActorId!==scope.user.id||current.responsibleRole!==role||current.completedAt||current.acknowledgedAt)throw new Error('Yêu cầu không còn chờ bạn tiếp nhận.')
      return {version:current.version,body:{claimedDeviceAt:null}}
    })
  },
  async appointRequest(projectId: string, requestId: string, assigneeId: string, reason: string) {
    return applyDuty('appointment',projectId,requestId,async()=>{
      const current=await this.request(projectId,requestId)
      if(current.kind!=='SupervisorEscalation'||current.completedAt||!assigneeId||!reason.trim())throw new Error('Kiểm tra lại yêu cầu và người được chỉ định.')
      return {version:current.version,body:{assigneeId,reason:reason.trim()}}
    })
  },
  /** GET /projects/{p}/clocks. */
  async clocks(projectId: string): Promise<DutyClock[]> {
    const rows: DutyClock[] = []
    const cursors = new Set<string>()
    let cursor: string | undefined
    for (let i = 0; i < 20; i++) {
      const { data } = await apiClient.get<{ items?: DutyClock[]; continuation?: DutyClockCursor | null }>(`/projects/${projectId}/clocks`, { params: { limit: 100, cursor } })
      if (!Array.isArray(data?.items)) throw new Error('Danh sách đồng hồ sai contract.')
      rows.push(...data.items)
      cursor = data.continuation ? JSON.stringify(data.continuation) : undefined
      if (!cursor) return rows
      if (cursors.has(cursor)) throw new Error('Trang thời hạn xử lý bị lặp.')
      cursors.add(cursor)
    }
    throw new Error('Chưa tải hết thời hạn xử lý.')
  },
  /** POST /projects/{p}/clocks/{id}/appointments — Giám sát chỉ định người phụ trách (BE kiểm kind + vai trò người được chỉ định). */
  async appointClock(clock: DutyClock, assigneeId: string, reason: string) {
    return applyDuty('clock',clock.projectId,clock.id,async()=>{
      if(!assigneeId||!reason.trim()||clock.completedAt||!['ProjectManagerReview','SupervisorInitialApproval','SupervisorFinalConfirmation'].includes(clock.kind))throw new Error('Kiểm tra lại thời hạn và người được chỉ định.')
      return {version:clock.version,body:{assigneeId,reason:reason.trim()}}
    })
  },
  /** Danh sách người có thể được chỉ định: GET /users?role= (chỉ Giám sát đọc được). */
  async assignees(role: 'SUPERVISOR' | 'PM') {
    const rows = await personnelService.fetchStaffDirectory({ role, status: 'ACTIVE' })
    return rows.map((u) => ({ id: u.userId, name: u.displayName || 'Chưa có tên tài khoản' }))
  },
  /** GET /projects/{p}/weekly-digests/{digestId}. */
  async digest(projectId: string, digestId: string): Promise<WeeklyDigest> {
    if (!GUID.test(digestId.trim())) throw new Error('Mã bản tóm tắt phải là GUID.')
    const { data } = await apiClient.get<WeeklyDigest>(`/projects/${projectId}/weekly-digests/${digestId.trim()}`)
    if (data?.id !== digestId.trim().toLowerCase() || data.projectId !== projectId) throw new Error('BE trả bản tóm tắt sai ID/dự án.')
    return data
  },
}
