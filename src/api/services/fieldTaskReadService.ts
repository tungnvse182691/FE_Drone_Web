import { apiClient } from '../client'
import { verifiedVersionEtag } from '../versionEtag'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
export type RepairEvidenceScope = { packageId: string; itemId: string }
export interface FieldTaskDetail {measurementExecutionMode?:string|null;policySetRevisionId?:string|null;id:string;taskCode?:string|null;projectId:string;defectId:string;routeVersionId:string;sourceKind?:string;surveyId?:string|null;fieldDiscoveryId?:string|null;layoutRevisionId?:string|null;slabId?:string|null;mapPublicationId?:string|null;segmentSetId?:string|null;crsProfileRevisionId?:string|null;status?:string|null;version?:string|null;assignedToUserId?:string|null;latestSubmissionId?:string|null;instructions?:string|null;measurementScope?:string|null;requiredMeasurementType:number;dueAt?:string|null;firstStartOriginId?:string|null;mode?:string|null;purpose?:string|null;defectTarget?:{longitude:number;latitude:number}|null}
export interface FieldMeasurement {sampleId?:string|null;type?:string|null;value?:number|null;state?:string|null;unknownReason?:string|null;dimension?:string|null;unit?:string|null;instrument?:string|null;method?:string|null;notes?:string|null;locationReason?:string|null;longitude?:number|null;latitude?:number|null}
export interface FieldPhotoCoordinates { longitude:number; latitude:number; accuracyMeters?:number|null }
export interface FieldEvidenceReference {
 evidenceLinkId:string; captureOriginId:string; fileId?:string|null; fileVersion?:string|null; checksumSha256:string
}
export interface FieldCurrentRepair {
 itemId:string; itemVersion:string; itemStatus:string
 bindingId:string|null; attemptId:string|null; effectiveSubmissionId:string|null; isEffectiveSubmission:boolean
 reviewId:string|null; reviewDecision:string|null; reviewReason:string|null
 finalDecisionId:string|null; finalDecisionResult:string|null; missingReasons:string[]
}
export interface FieldSubmission {currentRepair?:FieldCurrentRepair|null;evidenceReferences?:FieldEvidenceReference[]|null;id:string;taskId:string;revision:number;parentId?:string|null;serverReceivedAt:string;readiness?:string|null;missingReasons?:string[]|null;contentHash?:string|null;unrepairedReason?:string|null;captureType?:string|null;repaired?:boolean|null;locationProof?:{observedChainageMeters?:number|null}|null;measurements?:FieldMeasurement[]|null;evidence?:Array<{fileId?:string|null;captureOriginId:string;purpose?:string|null;checksumSha256?:string|null;capturedAt?:string|null;coordinates?:FieldPhotoCoordinates|null}>|null}
export function fieldEvidenceReference(submission: FieldSubmission | null | undefined, evidence: {fileId?:string|null;captureOriginId:string}) {
 const ref = submission?.evidenceReferences?.find(r => r.captureOriginId === evidence.captureOriginId)
 if (!ref) return undefined
 if (evidence.fileId && ref.fileId && ref.fileId !== evidence.fileId) return undefined
 return ref
}
export function fieldEvidenceFileId(submission: FieldSubmission | null | undefined, evidence: {fileId?:string|null;captureOriginId:string}): string | null {
 const ref = fieldEvidenceReference(submission, evidence)
 return evidence.fileId || ref?.fileId || null
}
export interface FieldHistory {assignments:Array<{id:string;assignedToUserId:string;assignedAt:string;endedAt:string|null;status:number;reason:string|null}>;events:Array<{id:string;assignmentId?:string|null;kind:string;actorId:string;reason:string;occurredAt:string;factsJson:string}>;details?:{submissions:Array<{id:string;rootId:string;parentSubmissionId?:string|null;revision:number;contentHash:string;readiness:string;serverReceivedAt:string}>;reviews:Array<{id:string;submissionId:string;actorId:string;decision:string;reason:string;occurredAt:string}>;evidenceReuse:Array<{id:string;fileId:string;sourceEvidenceId:string;actorId:string;sourceKind:string;fileChecksum:string;reason:string;occurredAt:string}>}|null}
function scope(){const s=useAuthStore.getState();if(!s.user||![RoleCode.PROJECT_MANAGER,RoleCode.SUPERVISOR].includes(s.user.role))throw new Error('Chưa có quyền PM/Giám sát đọc FIELD.');return `${s.authEpoch}:${s.user.id}:${s.user.role}`}
function active(s:string,signal?:AbortSignal){if(signal?.aborted||s!==scope())throw new Error('Phiên đọc nhiệm vụ đã thay đổi.')}
function sourceTaskPath(projectId: string, taskId: string, repair?: RepairEvidenceScope) {
 return repair
  ? `/projects/${projectId}/repair-packages/${repair.packageId}/items/${repair.itemId}/source-tasks/${taskId}`
  : `/projects/${projectId}/field-inspection-tasks/${taskId}`
}
export const fieldTaskReadService={
 async evidenceImage(projectId:string,taskId:string,fileId:string,checksum?:string|null,signal?:AbortSignal,repair?:RepairEvidenceScope){
  const taskPath = sourceTaskPath(projectId, taskId, repair)
  const s=scope(),root=`${taskPath}/evidence/${fileId}`
  const {data:file}=await apiClient.get(root,{signal});active(s,signal)
  if(file?.fileId!==fileId||file.state!=='VERIFIED'||!file.checksum||checksum&&file.checksum.toLowerCase()!==checksum.toLowerCase())throw new Error('Ảnh FIELD chưa VERIFIED hoặc checksum/reference đã thay đổi.')
  let r
  try{r=await apiClient.get<Blob>(`${root}/content`,{signal,responseType:'blob',timeout:30_000})}catch(e:any){if(e.response?.data?.type?.includes('json')){try{e.response.data=JSON.parse(await e.response.data.text())}catch{/* Preserve original binary ProblemDetails on decode failure. */}}throw e}
  active(s,signal)
  const type=r.data.type.split(';')[0],expected=String(file.mediaType||'').split(';')[0]
  if(!['image/jpeg','image/png','image/webp'].includes(type)||type!==expected||r.data.size!==file.sizeBytes)throw new Error('Nội dung FIELD không phải ảnh hợp lệ hoặc sai kích thước/mediaType.')
  return{blob:r.data,checksum:file.checksum as string}
 },
 async detail(projectId:string,taskId:string,signal?:AbortSignal):Promise<FieldTaskDetail>{const s=scope(),r=await apiClient.get<FieldTaskDetail>(`/projects/${projectId}/field-inspection-tasks/${taskId}`,{signal});active(s,signal);const version=r.data?.version;const rowVersion=version?.startsWith('"')?version.slice(1,-1):version;if(r.data?.id!==taskId||r.data.projectId!==projectId||!verifiedVersionEtag(r.headers?.etag,rowVersion))throw new Error('GET nhiệm vụ sai task/project/version/ETag.');return r.data},
 async history(projectId: string, taskId: string, signal?: AbortSignal, repair?: RepairEvidenceScope): Promise<FieldHistory> {
  const session = scope()
  const { data } = await apiClient.get<FieldHistory>(sourceTaskPath(projectId, taskId, repair) + '/history', { signal })
  active(session, signal)
  if (repair && data?.details) return { ...data, assignments: data.assignments ?? [], events: data.events ?? [] }
  if (!Array.isArray(data?.assignments) || !Array.isArray(data?.events)) throw new Error('Lịch sử nhiệm vụ thiếu thông tin phân công hoặc sự kiện.')
  return data
 },
 async submission(projectId:string,taskId:string,submissionId:string,signal?:AbortSignal,repair?:RepairEvidenceScope):Promise<FieldSubmission>{
  const session=scope()
  const path=sourceTaskPath(projectId,taskId,repair)
  const {data}=await apiClient.get<FieldSubmission>(path+'/submissions/'+submissionId,{signal})
  active(session,signal)
  if(data?.id!==submissionId||data.taskId!==taskId||data.measurements!=null&&!Array.isArray(data.measurements)||data.evidence!=null&&!Array.isArray(data.evidence)||data.evidenceReferences!=null&&!Array.isArray(data.evidenceReferences)||repair&&data.currentRepair&&data.currentRepair.itemId!==repair.itemId)throw new Error('Submission sai nhiệm vụ, hạng mục hoặc tham chiếu.')
  for(const reference of data.evidenceReferences??[]){
   const capture=data.evidence?.find(e=>e.captureOriginId===reference.captureOriginId)
   const checksumMismatch=Boolean(capture?.checksumSha256&&reference.checksumSha256&&capture.checksumSha256.toLowerCase()!==reference.checksumSha256.toLowerCase())
   const fileIdMismatch=Boolean(capture?.fileId&&reference.fileId&&capture.fileId!==reference.fileId)
   if(!capture||!reference.evidenceLinkId||!reference.checksumSha256||checksumMismatch||fileIdMismatch)throw new Error('Tham chiếu tệp và phiên bản ảnh không khớp bản nộp.')
  }
  return {...data,measurements:data.measurements||[],evidence:data.evidence||[]}
 },
 async read(projectId: string, taskId: string, signal?: AbortSignal) {
  const task = await this.detail(projectId, taskId, signal)
  const [history, submission] = await Promise.all([
   this.history(projectId, taskId, signal),
   task.latestSubmissionId ? this.submission(projectId, taskId, task.latestSubmissionId, signal) : null,
  ])
  return { task, history, submission }
 }
}
export function fieldReadError(e:any){return e?.response?`HTTP ${e.response.status} · ${e.response.data?.code||e.response.data?.title||'Lỗi FIELD'}${e.response.data?.correlationId?` · Mã đối chiếu ${e.response.data.correlationId}`:''}`:e?.message||'Không tải được hồ sơ FIELD.'}

/** Cùng query cho danh sách/modal. Projection hiện hành có thể đổi dù submissionId giữ nguyên. */
export function fieldSubmissionQuery(epoch: number, projectId: string, taskId: string, submissionId: string) {
  return {
    queryKey: ['field-current-submission', epoch, projectId, taskId, submissionId] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) => fieldTaskReadService.submission(projectId, taskId, submissionId, signal),
    staleTime: 0,
    refetchOnMount: 'always' as const,
    retry: false,
  }
}
