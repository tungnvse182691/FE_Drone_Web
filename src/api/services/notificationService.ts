import { apiClient } from '../client'
import { verifiedVersionEtag } from '../versionEtag'
import { isAxiosError } from 'axios'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
export interface NotificationMetadataDto {
  eventCode: string | null
  senderKind: string | null
  projectId: string | null
  taskId: string | null
  taskProjectId: string | null
  taskCode: string | null
  datasetId: string | null
  assessmentId: string | null
}
export interface NotificationDto {id:string;message?:string|null;resourceId?:string|null;read:boolean;occurredAt:string;version?:string|null;priority?:string|null;priorityPolicy?:string|null;priorityReasonCode?:string|null;priorityEvaluatedAt?:string|null;metadata?:NotificationMetadataDto|null}
export interface NotificationScopeDto {title?:string|null;senderKind?:string|null;deadlines?:Array<{clockId?:string|null;dueAt?:string|null;completedAt?:string|null}>|null;notificationId:string;projectId?:string|null;occurrenceId?:string|null;classification?:string|null;sourceKind?:string|null;sourceId:string;eventType?:string|null;resolverVersion?:string|null}
export interface NotificationScopeDto {eventCode?: string | null; taskId?: string | null; taskProjectId?: string | null; datasetId?: string | null; assessmentId?: string | null}
const busy=new Set<string>()
function actorScope(){const s=useAuthStore.getState();if(!s.isAuthenticated||s.status==='logging-out'||s.mustChangePassword||!s.user||![RoleCode.PROJECT_MANAGER,RoleCode.SUPERVISOR].includes(s.user.role))throw new Error('Chưa có phiên PM/Giám sát để đọc thông báo.');return `${s.authEpoch}:${s.user.id}:${s.user.role}`}
function active(scope:string,signal?:AbortSignal){if(signal?.aborted||scope!==actorScope())throw new Error('Phiên đọc thông báo đã thay đổi.')}
function validate(n:NotificationDto){if(!n?.id||typeof n.read!=='boolean'||!n.occurredAt||!n.version)throw new Error('Thông báo thiếu ID/trạng thái/phiên bản từ máy chủ.');return n}
function etag(v:string){const t=v.startsWith('"')?v:`"${v}"`;if(!/^"[A-Za-z0-9+/]{11}="$/.test(t))throw new Error('ETag thông báo không hợp lệ.');return t}
type BatchReceipt = { updated: number; hasMore: boolean; through: string; snapshotVersion: string }
type BatchCommand = {
  key: string
  body: { projectId?: string; through: string; limit: number; snapshotVersion: string | null }
  total: number
  receipt?: BatchReceipt
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const batchLock = (actorId?: string) => 'rg_notification_batch_' + actorId
const batchJournal = (actorId?: string, projectId?: string) =>
  batchLock(actorId) + (projectId ? '_' + projectId.toLowerCase() : '')

class NotificationBatchError extends Error {}

function validateBatchReceipt(receipt: BatchReceipt, body: BatchCommand['body']) {
  if (!Number.isInteger(receipt?.updated) || receipt.updated < 0 || receipt.updated > body.limit ||
      typeof receipt.hasMore !== 'boolean' || Date.parse(receipt.through) !== Date.parse(body.through) ||
      typeof receipt.snapshotVersion !== 'string' || !receipt.snapshotVersion ||
      (body.snapshotVersion != null && receipt.snapshotVersion !== body.snapshotVersion)) {
    throw new NotificationBatchError('Chưa đối chiếu được biên nhận đọc theo lô.')
  }
  if (receipt.hasMore && receipt.updated === 0) {
    throw new NotificationBatchError('Máy chủ báo còn thông báo nhưng lô hiện tại không cập nhật mục nào.')
  }
}

export const notificationService={
 async page(cursor?: string, signal?: AbortSignal, projectId?: string) {
  const scope = actorScope()
  const { data } = await apiClient.get('/notifications/operations', {
    params: { limit: 30, cursor, projectId, sort: 'newest' }, signal,
  })
  active(scope, signal)
  if (!Array.isArray(data?.items) || (data.nextCursor != null && (typeof data.nextCursor !== 'string' || !data.nextCursor))) {
    throw new Error('Danh sách thông báo sai cấu trúc.')
  }
  const items = (data.items as NotificationDto[]).map(validate)
  if (new Set(items.map(item => item.id)).size !== items.length) throw new Error('Thông báo bị trùng trong trang.')
  return {
    items,
    nextCursor: data.nextCursor as string | null | undefined,
    serverTime: typeof data.asOf === 'string' && Number.isFinite(Date.parse(data.asOf)) ? data.asOf : undefined,
    unreadCount: Number.isSafeInteger(data.unreadCount) && data.unreadCount >= 0 ? data.unreadCount as number : undefined,
  }
 },
 async markAllRead(through?: string, projectId?: string): Promise<number> {
  const scope = actorScope()
  if (projectId !== undefined && !uuid.test(projectId)) throw new NotificationBatchError('Mã dự án không hợp lệ.')
  const actorId = useAuthStore.getState().user!.id
  const lock = batchLock(actorId)
  const journal = batchJournal(actorId, projectId)
  if (busy.has(lock)) throw new NotificationBatchError('Đang cập nhật thông báo.')
  busy.add(lock)
  try {
   const saved = sessionStorage.getItem(journal)
   if (!saved && (!through || !Number.isFinite(Date.parse(through)))) {
     throw new NotificationBatchError('Hãy tải lại hộp thư để lấy mốc thời gian từ máy chủ.')
   }
   let command: BatchCommand = saved ? JSON.parse(saved) : {
     key: crypto.randomUUID(),
     body: { projectId, through: through!, limit: 100, snapshotVersion: null },
     total: 0,
   }
   if (!command?.key || command.body?.projectId?.toLowerCase() !== projectId?.toLowerCase() ||
       !Number.isFinite(Date.parse(command.body?.through)) ||
       !Number.isInteger(command.body.limit) || command.body.limit < 1 || command.body.limit > 100 ||
       !Number.isSafeInteger(command.total) || command.total < 0) {
     throw new NotificationBatchError('Không xác minh được phạm vi hoặc mốc thời gian của lô đang chờ.')
   }
   for (let batch = 0; batch < 200; batch++) {
     active(scope)
     sessionStorage.setItem(journal, JSON.stringify(command))
     if (!command.receipt) {
       try {
         const { data } = await apiClient.post<BatchReceipt>('/notifications/read-batch', command.body, {
           headers: { 'Idempotency-Key': command.key },
           transformRequest: [(body: unknown) => { active(scope); return JSON.stringify(body) }],
         })
         validateBatchReceipt(data, command.body)
         command.receipt = data
         sessionStorage.setItem(journal, JSON.stringify(command))
       } catch (error) {
         if (isAxiosError(error) && error.response?.status === 400 && error.response.data?.code === 'validation_error') {
           await this.page(undefined, undefined, projectId)
           active(scope)
           sessionStorage.removeItem(journal)
         }
         throw error
       }
     }
     active(scope)
     const receipt = command.receipt
     validateBatchReceipt(receipt, command.body)
     const total = command.total + receipt.updated
     if (!receipt.hasMore) {
       await this.page(undefined, undefined, projectId)
       active(scope)
       sessionStorage.removeItem(journal)
       return total
     }
     command = {
       key: crypto.randomUUID(),
       body: { ...command.body, snapshotVersion: receipt.snapshotVersion },
       total,
     }
     sessionStorage.setItem(journal, JSON.stringify(command))
   }
   throw new NotificationBatchError('Còn thông báo đang chờ cập nhật. Hãy đối soát tiếp.')
  } finally {
   busy.delete(lock)
  }
 },
 hasPendingBatch(projectId?: string) {
  return !!sessionStorage.getItem(batchJournal(useAuthStore.getState().user?.id, projectId))
 },
 async detail(id:string,signal?:AbortSignal){const scope=actorScope(),r=await apiClient.get<NotificationDto>(`/notifications/${id}`,{signal});active(scope,signal);validate(r.data);if(r.data.id!==id||!verifiedVersionEtag(r.headers?.etag,etag(r.data.version!).slice(1,-1)))throw new Error('Chi tiết thông báo sai ID/ETag.');return r.data},
 async scope(id:string,signal?:AbortSignal):Promise<NotificationScopeDto>{const scope=actorScope(),{data}=await apiClient.get<NotificationScopeDto>(`/notifications/${id}/scope`,{signal});active(scope,signal);if(data?.notificationId!==id||!data.sourceId)throw new Error('Phạm vi thông báo sai reference.');return data},
 hasPendingRead(id:string){return !!sessionStorage.getItem('rg_notification_read_'+useAuthStore.getState().user?.id+'_'+id)},
 async markRead(id:string,version:string){
  const scope=actorScope(),actor=useAuthStore.getState().user!,journal=`rg_notification_read_${actor.id}_${id}`
  if(busy.has(journal))throw new Error('Đang cập nhật thông báo.');busy.add(journal)
  try{const raw=sessionStorage.getItem(journal),held=raw?JSON.parse(raw):null
   if(held?.rejected){await this.detail(id);active(scope);sessionStorage.removeItem(journal);throw new Error('Thông báo đã thay đổi. Kiểm tra lại rồi xác nhận yêu cầu mới.')}
   let c=held
   if(!c){const current=await this.detail(id);active(scope);if(current.read)return current;if(etag(current.version!)!==etag(version))throw new Error('Thông báo đã đổi phiên bản; tải lại trước khi đánh dấu đọc.');c={key:crypto.randomUUID(),version:etag(version)};sessionStorage.setItem(journal,JSON.stringify(c))}
   if (!c.received) {
    try {
     const response = await apiClient.post<NotificationDto>(`/notifications/${id}/read`, undefined, {
      headers: { 'Idempotency-Key': c.key, 'If-Match': c.version },
      transformRequest: [() => { active(scope); return undefined }],
     })
     // The journal belongs to the original account even if its session changed while awaiting the receipt.
     c.received = true
     c.receipt = response.data
     sessionStorage.setItem(journal, JSON.stringify(c))
    } catch (error) {
     active(scope)
     if (isAxiosError(error) && error.response?.status === 412 && error.response.data?.code === 'notification_concurrency_conflict') {
      c.rejected = true
      sessionStorage.setItem(journal, JSON.stringify(c))
      await this.detail(id)
      active(scope)
      sessionStorage.removeItem(journal)
     }
     throw error
    }
   }
   active(scope)
   const current=await this.detail(id);active(scope);if(!c.receipt||c.receipt.id!==id||c.receipt.read!==true||!current.read)throw new Error('Chưa GET xác nhận thông báo đã đọc; giữ yêu cầu để đối chiếu.');sessionStorage.removeItem(journal);return current
  }finally{busy.delete(journal)}
 }
}

export function notificationError(error: unknown) {
  if (error instanceof NotificationBatchError) return error.message
  const status = isAxiosError(error) ? error.response?.status : undefined
  if (status === 401) return 'Phiên đăng nhập đã hết hạn.'
  if (status === 403) return 'Bạn không có quyền thực hiện yêu cầu này.'
  if (status === 404) return 'Không tìm thấy hồ sơ trong phạm vi được phép xem.'
  if (status === 409 || status === 412) return 'Hồ sơ đã thay đổi. Tải lại để đối chiếu.'
  return 'Chưa xác nhận được kết quả. Vui lòng tải lại.'
}
