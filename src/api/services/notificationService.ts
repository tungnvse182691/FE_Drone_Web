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
function actorScope(){const s=useAuthStore.getState();if(!s.user||![RoleCode.PROJECT_MANAGER,RoleCode.SUPERVISOR].includes(s.user.role))throw new Error('Chưa có phiên PM/Giám sát để đọc thông báo.');return `${s.authEpoch}:${s.user.id}:${s.user.role}`}
function active(scope:string,signal?:AbortSignal){if(signal?.aborted||scope!==actorScope())throw new Error('Phiên đọc thông báo đã thay đổi.')}
function validate(n:NotificationDto){if(!n?.id||typeof n.read!=='boolean'||!n.occurredAt||!n.version)throw new Error('Thông báo thiếu ID/trạng thái/phiên bản từ máy chủ.');return n}
function etag(v:string){const t=v.startsWith('"')?v:`"${v}"`;if(!/^"[A-Za-z0-9+/]{11}="$/.test(t))throw new Error('ETag thông báo không hợp lệ.');return t}
export const notificationService={
 async page(cursor?:string,signal?:AbortSignal) {
  const scope=actorScope()
  const {data,headers}=await apiClient.get('/notifications',{params:{limit:30,cursor},signal})
  active(scope,signal)
  if(!Array.isArray(data?.items)||data.nextCursor!=null&&(typeof data.nextCursor!=='string'||!data.nextCursor))throw new Error('Danh sách thông báo sai contract.')
  const items=(data.items as NotificationDto[]).map(validate)
  if(new Set(items.map(item=>item.id)).size!==items.length)throw new Error('Thông báo bị trùng trong trang.')
  const serverTime=Number.isFinite(Date.parse(data.asOf))?data.asOf:
   typeof headers.date==='string'&&Number.isFinite(Date.parse(headers.date))?new Date(headers.date).toISOString():undefined
  return {items,nextCursor:data.nextCursor as string|null|undefined,serverTime}
 },
 async markAllRead(through?:string):Promise<number>{
  const scope=actorScope(),key='rg_notification_batch_'+useAuthStore.getState().user!.id
  if(busy.has(key))throw new Error('Đang cập nhật thông báo.')
  busy.add(key)
  try {
   type BatchReceipt={updated:number;hasMore:boolean;through:string;snapshotVersion:string}
   type Batch={key:string;body:{through:string;limit:number;snapshotVersion:string|null};total:number;receipt?:BatchReceipt}
   const saved=sessionStorage.getItem(key)
   let command:Batch=saved?JSON.parse(saved):{key:crypto.randomUUID(),body:{through:through??new Date().toISOString(),limit:100,snapshotVersion:null},total:0}
   for(let i=0;i<200;i++){
    sessionStorage.setItem(key,JSON.stringify(command))
    if(!command.receipt){
     try {
      const {data}=await apiClient.post<BatchReceipt>('/notifications/read-batch',command.body,{
       headers:{'Idempotency-Key':command.key},transformRequest:[(body:unknown)=>{active(scope);return JSON.stringify(body)}],
      })
      command.receipt=data ?? {} as BatchReceipt;sessionStorage.setItem(key,JSON.stringify(command))
     } catch(error) {
      if(isAxiosError(error)&&error.response?.status===400&&error.response.data?.code==='validation_error') {
       await this.page();active(scope);sessionStorage.removeItem(key)
      }
      throw error
     }
    }
    active(scope)
    const receipt=command.receipt
    if(!Number.isInteger(receipt?.updated)||receipt.updated<0||receipt.updated>100||typeof receipt.hasMore!=='boolean'||
      Date.parse(receipt.through)!==Date.parse(command.body.through)||!receipt.snapshotVersion||
      command.body.snapshotVersion&&receipt.snapshotVersion!==command.body.snapshotVersion)throw new Error('Chưa đối chiếu được biên nhận đọc theo lô.')
    const total=command.total+receipt.updated
    if(!receipt.hasMore){
     await this.page(undefined);active(scope)
     sessionStorage.removeItem(key);return total
    }
    command={key:crypto.randomUUID(),body:{...command.body,snapshotVersion:receipt.snapshotVersion},total}
    sessionStorage.setItem(key,JSON.stringify(command))
   }
   throw new Error('Còn thông báo đang chờ cập nhật. Hãy đối soát tiếp.')
  }finally{busy.delete(key)}
 },
 hasPendingBatch(){return !!sessionStorage.getItem('rg_notification_batch_'+useAuthStore.getState().user?.id)},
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
  const status = isAxiosError(error) ? error.response?.status : undefined
  if (status === 401) return 'Phiên đăng nhập đã hết hạn.'
  if (status === 403) return 'Bạn không có quyền thực hiện yêu cầu này.'
  if (status === 404) return 'Không tìm thấy hồ sơ trong phạm vi được phép xem.'
  if (status === 409 || status === 412) return 'Hồ sơ đã thay đổi. Tải lại để đối chiếu.'
  return 'Chưa xác nhận được kết quả. Vui lòng tải lại.'
}
