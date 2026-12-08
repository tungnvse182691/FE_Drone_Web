import { apiClient } from '../client'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { surveyPlanningService, type SurveyScope } from './surveyPlanningService'
import { readAssignedSurveyPlanId } from './surveyActions'
import type { SurveyAccessPoint } from '../../utils/accessPoint'
export interface SurveyCreateInput {scope: SurveyScope[]; plannedAt: string; surveyType: 'BASELINE'|'PERIODIC'|'AD_HOC'; operatorId: string; dueAt?: string; warrantyId?: string; recurrence?: {frequency: 'WEEKLY'|'MONTHLY'; untilWarrantyEnd: true}; accessPoint?: SurveyAccessPoint}
function validateAccessPointInput(ap: SurveyCreateInput['accessPoint']): string | null {
  if (ap === undefined) return null
  if (!ap || typeof ap !== 'object' || !ap.point || typeof ap.point !== 'object') return 'Điểm tiếp cận không hợp lệ.'
  const { longitude, latitude } = ap.point
  if (typeof longitude !== 'number' || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return 'Kinh độ điểm tiếp cận phải nằm trong khoảng -180 đến 180.'
  if (typeof latitude !== 'number' || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) return 'Vĩ độ điểm tiếp cận phải nằm trong khoảng -90 đến 90.'
  if (!['MANUAL', 'EXIF', 'SURVEY', 'DERIVED'].includes(ap.source)) return 'Nguồn tọa độ điểm tiếp cận không hợp lệ.'
  if (ap.accuracyMeters !== undefined && ap.accuracyMeters !== null && (typeof ap.accuracyMeters !== 'number' || !Number.isFinite(ap.accuracyMeters) || ap.accuracyMeters < 0)) return 'Độ chính xác điểm tiếp cận phải là số không âm.'
  if (ap.capturedAt !== undefined && ap.capturedAt !== null && (typeof ap.capturedAt !== 'string' || !Number.isFinite(Date.parse(ap.capturedAt)))) return 'Thời điểm ghi nhận điểm tiếp cận không hợp lệ.'
  return null
}
interface Command {actor: string; projectId: string; input: SurveyCreateInput; planKey: string; taskKey: string; planId?: string; taskId?: string; occurrenceId?: string; planAttempted?:boolean; taskAttempted?:boolean; taskRejected?:boolean; planReceived?:boolean; taskReceived?:boolean; phase:'PLAN'|'TASK'|'READBACK'|'DONE'; lastError?: {status?: number; code?: string; correlationId?: string}}
// A fresh POST can be released only for a documented domain rejection of that step.
const planRejections = new Set(['survey_time_range_invalid','survey_warranty_required','survey_warranty_selection_required','survey_outside_warranty','survey_recurrence_invalid','survey_recurrence_empty','survey_schedule_conflict','survey_active_plan_conflict'])
const taskRejections = new Set(['survey_time_range_invalid','survey_outside_warranty','survey_schedule_conflict'])
const ACTIVE_PLAN = ['PLANNED', 'IN_PROGRESS']
const running = new Set<string>()
const key = (project: string) => `rg_web_survey_create_${useAuthStore.getState().user?.id}_${project}`
const same = (a: unknown,b: unknown) => JSON.stringify(a) === JSON.stringify(b)
export const surveyCreateCommands = {
  pending(projectId: string): Command | null {const raw=sessionStorage.getItem(key(projectId));if(!raw)return null;const c=JSON.parse(raw) as Command;if(c.actor!==useAuthStore.getState().user?.id||c.projectId!==projectId||!c.planKey||!c.taskKey||!c.input?.scope?.length||!['PLAN','TASK','READBACK','DONE'].includes(c.phase))throw new Error('Journal khảo sát sai phạm vi; không gửi lệnh mới.');return c},
  newRequest(projectId: string) {const c=this.pending(projectId);if(c?.phase!=='DONE'||running.has(key(projectId)))throw new Error('Chưa hoàn tất yêu cầu cũ.');sessionStorage.removeItem(key(projectId))},
  reviseRejectedAssignment(projectId: string, operatorId: string, dueAt?: string) {
    const command = this.pending(projectId)
    if (running.has(key(projectId)) || !command?.taskRejected || !command.planId || command.taskReceived) {
      throw new Error('Chưa thể sửa yêu cầu giao nhiệm vụ.')
    }
    if (!operatorId || (dueAt && !Number.isFinite(Date.parse(dueAt)))) throw new Error('Kiểm tra người điều khiển và hạn hoàn thành.')
    if (command.input.operatorId === operatorId && Date.parse(command.input.dueAt ?? '') === Date.parse(dueAt ?? '') ||
      command.input.operatorId === operatorId && !command.input.dueAt && !dueAt) {
      throw new Error('Cập nhật người điều khiển hoặc hạn hoàn thành trước khi gửi lại.')
    }
    command.input = { ...command.input, operatorId, dueAt }
    command.taskKey = crypto.randomUUID()
    command.taskRejected = false
    command.taskAttempted = false
    sessionStorage.setItem(key(projectId), JSON.stringify(command))
  },
  /** Kế hoạch đang hoạt động (PLANNED/IN_PROGRESS) cùng route, segment set và dải với phạm vi đã chọn — chỉ từ GET survey-plans của BE. */
  async activePlansForScope(projectId: string, scope: SurveyScope[]) {
    const plans = await surveyPlanningService.records(projectId, 'PLAN') as Array<{id: string; status: string; plannedAt?: string; scopeSummary?: Array<{routeVersionId: string; segmentSetId: string; targetBand: string}>}>
    return plans.filter(p => ACTIVE_PLAN.includes(p.status) && Array.isArray(p.scopeSummary) && scope.every(s => p.scopeSummary!.some(x => x.routeVersionId === s.routeVersionId && x.segmentSetId === s.segmentSetId && x.targetBand === s.targetBand)))
      .map(p => ({id: p.id, status: p.status, plannedAt: p.plannedAt}))
  },
  async discard(projectId: string): Promise<{released: boolean; reason?: 'running' | 'plan-exists' | 'partial' | 'unknown'; planId?: string; plan?: {id: string; status: string; plannedAt?: string}}> {
    const k = key(projectId)
    if (running.has(k)) return {released: false, reason: 'running'}
    const c = this.pending(projectId)
    if (!c) return {released: true}
    if (c.phase === 'DONE') { sessionStorage.removeItem(k); return {released: true} }
    return {released: false, reason: c.planId ? 'partial' : 'unknown', planId: c.planId}
  },
  async run(projectId: string, input?: SurveyCreateInput) {
    const auth=useAuthStore.getState(), journal=key(projectId),epoch=auth.authEpoch,actor=auth.user?.id
    if(auth.user?.role!==RoleCode.PROJECT_MANAGER||!actor)throw new Error('Chỉ PM được tạo kế hoạch và giao nhiệm vụ.')
    const active=()=>{if(useAuthStore.getState().authEpoch!==epoch||useAuthStore.getState().user?.id!==actor)throw new Error('Phiên khảo sát thay đổi; giữ journal cũ.')}
    let c=this.pending(projectId)
    if(c&&input&&!same(c.input,input))throw new Error('Giữ nguyên yêu cầu đang chờ; không tạo lại kế hoạch.')
    if(!c){
      if(!input||!input.scope.length||!['BASELINE','PERIODIC','AD_HOC'].includes(input.surveyType)||!Number.isFinite(Date.parse(input.plannedAt))||input.dueAt&&!Number.isFinite(Date.parse(input.dueAt)))throw new Error('Thiếu phạm vi, loại khảo sát hoặc lịch hợp lệ.')
      const nowMs = Date.now()
      const plannedMs = Date.parse(input.plannedAt)
      if (plannedMs <= nowMs) throw new Error('Lịch bay dự kiến phải lớn hơn thời điểm hiện tại (UTC+07:00).')
      if (input.dueAt) {
        const dueMs = Date.parse(input.dueAt)
        if (dueMs <= nowMs) throw new Error('Hạn hoàn thành nhiệm vụ phải lớn hơn thời điểm hiện tại (UTC+07:00).')
        if (dueMs <= plannedMs) throw new Error('Hạn hoàn thành nhiệm vụ phải lớn hơn thời gian dự kiến bay (UTC+07:00).')
      }
      const accessPointError = validateAccessPointInput(input.accessPoint)
      if (accessPointError) throw new Error(accessPointError)
      c={actor,projectId,input:JSON.parse(JSON.stringify(input)),planKey:crypto.randomUUID(),taskKey:crypto.randomUUID(),phase:'PLAN'}
    } else if (c.input.accessPoint !== undefined) {
      const accessPointError = validateAccessPointInput(c.input.accessPoint)
      if (accessPointError) throw new Error(accessPointError)
    }
    if(running.has(journal))throw new Error('Đang xử lý kế hoạch/nhiệm vụ.')
    // persisted: chỉ ghi journal khi đã qua bước kiểm tra trước khi gửi (hoặc journal đã tồn tại); lỗi kiểm tra không được khóa form.
    let persisted=!!this.pending(projectId)
    const persistedBeforeRun = persisted
    const startedWithPlan = !!c.planId
    let firstPost: Command['phase'] | undefined
    running.add(journal);const save=()=>sessionStorage.setItem(journal,JSON.stringify(c))
    const detail=async(id:string,kind:'PLAN'|'TASK')=>{const d=await surveyPlanningService.detail(projectId,id,kind);active();if(!same(d.scope,c!.input.scope))throw new Error('GET scope không khớp yêu cầu đã lưu.');if(kind==='TASK'&&d.operatorId!==c!.input.operatorId)throw new Error('GET Operator không khớp lệnh giao việc.');return d}
    try{
      if(!this.pending(projectId)){
        if(!(await surveyPlanningService.operators(projectId)).some(o=>o.id===c!.input.operatorId))throw new Error('Operator không còn hiệu lực trong dự án.')
        const projects=await surveyPlanningService.projects(),project=projects.find(p=>p.projectId===projectId);if(!project)throw new Error('Dự án không thuộc phiên PM.');
        const routes=await surveyPlanningService.routes(project);
        for(const s of c.input.scope){const r=routes.find(r=>r.routeVersionId===s.routeVersionId&&r.serverSet?.id===s.segmentSetId);if(!r||!s.segmentIds.length||s.segmentIds.some(id=>!r.serverSet!.segments.some(seg=>seg.id===id))||!['SURFACE','LEFT_EDGE','RIGHT_EDGE'].includes(s.targetBand))throw new Error('Scope không còn thuộc bộ PUBLISHED vừa đọc.')}
      }
      active();save();persisted=true
      if(c.planReceived&&!c.planId||c.taskReceived&&!c.taskId)throw new Error('Receipt thiếu ID; chưa thể đọc lại, không POST lại để đoán kết quả.')
      if(!c.planId){if(!c.planAttempted && !persistedBeforeRun) firstPost='PLAN';c.planAttempted=true;save();const r=await apiClient.post(`/projects/${projectId}/survey-plans`,{scope:c.input.scope,plannedAt:c.input.plannedAt,surveyType:c.input.surveyType,...(c.input.warrantyId?{warrantyId:c.input.warrantyId}:{}),...(c.input.recurrence?{recurrence:c.input.recurrence}:{})},{headers:{'Idempotency-Key':c.planKey}});c.planReceived=true;c.planId=r.data?.projectId===projectId?r.data.id:undefined;save();if(!c.planId)throw new Error('Receipt kế hoạch sai ID/phạm vi.');c.phase='TASK';save();firstPost=undefined;active()}
      const plan=await detail(c.planId!,'PLAN')
      if(Date.parse(plan.plannedAt!)!==Date.parse(c.input.plannedAt))throw new Error('GET lịch kế hoạch không khớp.')
      if(c.input.warrantyId && plan.warrantyId!==c.input.warrantyId)throw new Error('GET chưa xác nhận đúng hồ sơ bảo hành. Giữ kế hoạch để đối chiếu.')
      if(c.input.recurrence && !c.occurrenceId) {
        const first=plan.occurrences?.[0]
        if(!first?.id||!plan.occurrenceCount||Date.parse(first.plannedStartAt)!==Date.parse(c.input.plannedAt))throw new Error('GET chưa xác nhận lượt đầu của lịch định kỳ. Chưa giao việc.')
        c.occurrenceId=first.id;save()
      }
      if (!c.taskId) {
        if (!c.taskAttempted && (!persistedBeforeRun || !startedWithPlan || c.taskAttempted === false)) {
          const operators = await surveyPlanningService.operators(projectId)
          active()
          if (!operators.some(row => row.id === c!.input.operatorId)) throw new Error('Chọn người điều khiển còn hiệu lực trong dự án.')
          firstPost = 'TASK'
        }
        c.taskRejected = false
        c.taskAttempted = true
        save()
        const r = await apiClient.post(`/projects/${projectId}/survey-tasks`, {
          planId:c.planId, ...(c.occurrenceId ? {occurrenceId:c.occurrenceId} : {}),
          scope:c.input.scope, surveyType:c.input.surveyType, operatorId:c.input.operatorId,
          ...(c.input.dueAt ? {dueAt:c.input.dueAt} : {}),
          ...(c.input.accessPoint ? {accessPoint:c.input.accessPoint} : {}),
        }, {headers:{'Idempotency-Key':c.taskKey}})
        c.taskReceived = true
        c.taskId = r.data?.projectId === projectId ? r.data.id : undefined
        save()
        if (!c.taskId) throw new Error('Chưa xác minh được biên nhận nhiệm vụ.')
        c.phase = 'READBACK'
        save()
        firstPost = undefined
        active()
      }
      const task=await detail(c.taskId!,'TASK'),freshPlan=await detail(c.planId!,'PLAN')
      if(c.occurrenceId) {
        const actual=freshPlan.occurrences?.find(row=>row.id===c!.occurrenceId)
        if (!actual?.surveyPlanId || actual.status.replace(/_/g, '').toUpperCase() !== 'INPROGRESS' ||
          await readAssignedSurveyPlanId(projectId, task) !== actual.surveyPlanId) {
          throw new Error('GET chưa xác nhận lượt khảo sát đã kích hoạt với đúng nhiệm vụ.')
        }
        active()
      }else if(freshPlan.status!=='IN_PROGRESS')throw new Error('GET kế hoạch chưa IN_PROGRESS sau giao nhiệm vụ.')
      c.phase='DONE';save();return {plan:freshPlan,task}
    }catch(e:any){
      active()
      const status=e?.response?.status as number|undefined
      const code=e?.response?.data?.code
      const reject=(status===409||status===422) && (firstPost==='PLAN' ? planRejections.has(code) : firstPost==='TASK' && taskRejections.has(code))
      if(persisted)c.lastError={status,code:e?.response?.data?.code,correlationId:e?.response?.data?.correlationId}
      // POST kế hoạch bị BE từ chối dứt khoát (vd 409): chưa tạo gì → giải phóng journal để nhập lại.
      if(reject&&firstPost==='PLAN'&&!c.planReceived&&!c.planId){sessionStorage.removeItem(journal);throw Object.assign(e,{surveyPhase:c.phase,journalReleased:true,definiteReject:true})}
      if (reject && firstPost === 'TASK' && !c.taskReceived) c.taskRejected = true
      if(persisted)save()
      throw Object.assign(e,{surveyPhase:c.phase,planId:c.planId,taskId:c.taskId,definiteReject:reject})
    }finally{running.delete(journal)}
  }
}
