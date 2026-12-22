import { repairWorkflowService } from './repairWorkflowService'
import { serializeTaskLocation, type AssignedLocation } from '../../utils/taskLocationInstructions'

export interface RepairLocationPins { routeVersionId: string; segmentSetId?: string | null; layoutRevisionId?: string | null; slabId?: string | null; crsProfileRevisionId?: string | null }
export async function readRepairLocation(projectId: string, itemId: string, obligationId: string, pins: RepairLocationPins): Promise<{location: AssignedLocation | null; issue: string}> {
  let coverage
  try { coverage = await repairWorkflowService.coverage(projectId) }
  catch { return {location:null,issue:'Không đọc được phạm vi chính thức. Chỉ dẫn không kèm bản sao vị trí; cần đọc lại hồ sơ.'} }
  const scopes = coverage.scopes.filter(s => s.obligationId === obligationId)
  if (scopes.length !== 1) return {location:null,issue:'Chưa có phạm vi chính thức duy nhất của hạng mục; chỉ gửi chỉ dẫn thực địa.'}
  const scope = scopes[0]
  const frame = JSON.stringify({routeVersionId:pins.routeVersionId,segmentSetId:pins.segmentSetId ?? null,layoutRevisionId:pins.layoutRevisionId ?? null,slabId:pins.slabId ?? null,crsProfileRevisionId:pins.crsProfileRevisionId ?? null})
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(frame))
  const hash = 'h4-frame-v1:' + [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('')
  if (!scope.locationVersion) return {location:null,issue:'Phạm vi thiếu căn cứ phiên bản tuyến; chỉ gửi chỉ dẫn thực địa.'}
  if (scope.locationVersion !== hash) throw new Error('Phạm vi chính thức không khớp bộ pin nhiệm vụ. Hãy đọc lại nguồn giao việc.')
  // Coverage exposes physical scope and frame hash, but no longitudinal frame discriminator.
  // Never guess STATION from an old repairPlan or infer OFFSET from the field name.
  const location: AssignedLocation = {kind:'repair',itemId,routeVersionId:pins.routeVersionId,segmentSetId:pins.segmentSetId ?? null,frame:'UNKNOWN',fromMeters:scope.from,toMeters:scope.to,fromOffset:null,toOffset:null,offsetFromMeters:scope.offsetFrom,offsetToMeters:scope.offsetTo}
  try { serializeTaskLocation(location,'') }
  catch { return {location:null,issue:'Phạm vi chính thức chưa hợp lệ; chỉ gửi chỉ dẫn thực địa và cần đọc lại hồ sơ.'} }
  return {location,issue:'Chưa xác định hệ lý trình từ API; giữ phạm vi gốc, chưa đối chiếu khoảng dọc tuyến.'}
}

/** Only the exact current binding/attempt may use today's official obligation scope. */
export function repairSubmissionLocationMatches(source: {
  projectId: string
  item: {id:string;projectId:string;defectId:string}
  task: {id:string;projectId:string;defectId:string}
  version: {submissionId:string;taskId:string|null;attemptId:string|null}
  submission: {id:string;taskId:string;currentRepair?:{itemId:string;attemptId:string|null;bindingId:string|null}|null}
  attempt: {id:string;itemId:string;taskId:string;assignmentId?:string|null}
  binding: {id?:string;taskId:string;assignmentId:string}|null
}): boolean {
  const {projectId,item,task,version,submission,attempt,binding}=source
  return item.projectId===projectId && task.projectId===projectId && task.defectId===item.defectId &&
    task.id===version.taskId && task.id===submission.taskId && task.id===attempt.taskId && task.id===binding?.taskId &&
    submission.id===version.submissionId && attempt.id===version.attemptId && attempt.id===submission.currentRepair?.attemptId &&
    attempt.itemId===item.id && submission.currentRepair?.itemId===item.id && !!binding?.id &&
    binding.id===submission.currentRepair?.bindingId && !!attempt.assignmentId && binding.assignmentId===attempt.assignmentId
}
