import { mapConcurrent } from '../../utils/mapConcurrent'
import { verifiedVersionEtag } from '../versionEtag'
import { confirmedGeometryDisplay } from '../../pages/(pm)/alignment/confirmedGeometryDisplay'
import { apiClient } from '../client'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { alignmentService } from './alignmentService'
import { publishedSetForRoute, segmentSetService } from './segmentSetService'
import type { ProjectRouteConfig, AvailablePilot } from '../../pages/(pm)/create-survey/types'
import type { SurveyMissionItem } from './surveyService'
import { readProjectCatalog } from './projectCatalog'
import { projectWarrantyWindow } from './projectServerFacts'
import { webQueryClient } from '../queryClient'
import { fetchForegroundOfficeQuery, isOfficeRead, warmOfficeQuery } from '../officeWarmup'

// Web mutations use the shared cookie/CSRF client, per BE b89a52f handoff.
export interface SurveyScope { routeVersionId: string; segmentSetId: string; segmentIds: string[]; targetBand: 'SURFACE' | 'LEFT_EDGE' | 'RIGHT_EDGE' }
export interface SurveyProject { projectId: string; projectCode: string; name: string; status: string }
export interface SurveyOccurrence { id: string; plannedStartAt: string; plannedEndAt: string; status: string; surveyPlanId: string | null; version?: string | null }
export interface SurveyRecord {
  id: string; projectId: string; status: string; version: string; scope?: SurveyScope[]
  plannedAt?: string; operatorId?: string; supplementTaskId?: string | null
  dueAt?: string | null; parentTaskId?: string | null; plannedEndAt?: string | null; planId?: string | null
  warrantyId?: string | null; occurrenceCount?: number | null; firstPlannedAt?: string | null; lastPlannedAt?: string | null
  occurrences?: SurveyOccurrence[] | null; occurrenceId?: string | null
  surveyType?: string; completion?: PlanCompletion | null
  recordKind: 'PLAN' | 'TASK'
}
export interface PlanCompletion { id: string; at: string; actorId: string; reason: string; sources: { taskId: string; datasetId: string; assessmentId: string }[] }
export const surveyTypeOf = (raw?: string | null): 'BASELINE' | 'PERIODIC' | 'AD_HOC' | null => { const t = String(raw ?? '').toUpperCase(); return t === 'BASELINE' || t === 'PERIODIC' || t === 'AD_HOC' ? t : null }
export const surveyTypeLabel = (raw?: string | null) => { const t = surveyTypeOf(raw); return t ? {BASELINE:'Khảo sát cơ sở (Baseline)',PERIODIC:'Khảo sát định kỳ',AD_HOC:'Khảo sát đột xuất'}[t] : 'Chưa xác định loại khảo sát' }
export interface SurveyPresentation {
  operatorName?: string
  scopes: {
    routeVersionId: string; segmentSetId: string; routeName: string; routeDisplayName?: string
    band: string; ranges: string; historical: boolean
    segments: { id: string; sequence: number; startStationMeters: number; endStationMeters: number }[]
  }[]
}
export const surveyStatusLabel = (status: string) => ({PLANNED:'Đã lập kế hoạch',IN_PROGRESS:'Đang thực hiện',NEW_ASSIGNED:'Đã giao nhiệm vụ',REASSIGNED:'Đã giao lại',ACCEPTED:'Đã tiếp nhận',SUBMITTED:'Đã nộp kết quả',SUPPLEMENT_REQUIRED:'Chờ bổ sung',COMPLETED:'Hoàn thành',REJECTED:'Đã từ chối',CANCELLED:'Đã hủy',POSTPONED:'Đã hoãn'}[status] || 'Trạng thái chưa được hỗ trợ')
const vietnamDateTime = new Intl.DateTimeFormat('en-GB', {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  hourCycle: 'h23', timeZone: 'Asia/Ho_Chi_Minh',
})
export const surveyPlannedAtLabel = (value: string) => vietnamDateTime.format(new Date(value))
export function surveyFlightScheduleLabel(start?: string | null, end?: string | null) {
  const startTime = Date.parse(start ?? ''), endTime = Date.parse(end ?? '')
  if (start && Number.isFinite(startTime)) {
    const startLabel = surveyPlannedAtLabel(start)
    return end && endTime > startTime ? `${startLabel} – ${surveyPlannedAtLabel(end)}` : startLabel
  }
  return end && Number.isFinite(endTime) ? `Kết thúc dự kiến ${surveyPlannedAtLabel(end)}` : ''
}
function session() {
  const state = useAuthStore.getState(), epoch = state.authEpoch, actor = state.user?.id
  if (!state.isAuthenticated || !actor || ![RoleCode.PROJECT_MANAGER, RoleCode.SUPERVISOR].includes(state.user!.role)) throw new Error('Cần phiên PM/Giám sát hợp lệ để đọc khảo sát.')
  return () => {
    const now = useAuthStore.getState()
    if (!now.isAuthenticated || now.authEpoch !== epoch || now.user?.id !== actor) throw new Error('Phiên khảo sát đã thay đổi; bỏ kết quả cũ.')
  }
}

export function invalidateSurveyLists(projectId: string) {
  const { authEpoch, user } = useAuthStore.getState()
  const scope = [authEpoch, user?.id, user?.role] as const
  const records = { queryKey: ['survey-records', ...scope, projectId] }
  void webQueryClient.cancelQueries(records)
  void webQueryClient.invalidateQueries({ ...records, refetchType: 'none' })
  void webQueryClient.invalidateQueries({ queryKey: ['survey-missions', ...scope], refetchType: 'none' })
  void webQueryClient.invalidateQueries({ queryKey: ['pm-dashboard', ...scope, 'surveys'], exact: true, refetchType: 'none' })
}

export function scopeForStations(route: ProjectRouteConfig, startKm: string, endKm: string, targetBand: string): SurveyScope {
  if (!route.serverSet || route.serverSet.status !== 'PUBLISHED' || route.serverSet.routeVersionId !== route.routeVersionId || !route.routeVersionId || !['SURFACE','LEFT_EDGE','RIGHT_EDGE'].includes(targetBand)) throw new Error('Chọn route, segment set PUBLISHED và dải khảo sát từ máy chủ.')
  if (!startKm.trim() || !endKm.trim()) throw new Error('Chọn lý trình đầu/cuối đúng ranh giới segment server.')
  const start = Number(startKm), end = Number(endKm), segments = route.serverSet.segments
  if (![start,end].every(Number.isFinite) || !(end > start)) throw new Error('Lý trình phải hữu hạn, kết thúc lớn hơn bắt đầu.')
  // Compare the exact km values displayed from server stations. Never snap/expand/slice a segment.
  const first = segments.findIndex(s => s.startStationMeters / 1000 === start)
  const last = segments.findIndex(s => s.endStationMeters / 1000 === end)
  if (first < 0 || last < first) throw new Error('Khoảng Km không khớp ranh giới segment. Contract chỉ nhận nguyên segment; chọn lại mốc đầu/cuối từ các segment đã công bố, không tự mở rộng hoặc cắt phạm vi.')
  const chosen = segments.slice(first, last + 1)
  if (chosen.some((s,i) => !s.id || i > 0 && s.startStationMeters !== chosen[i-1].endStationMeters)) throw new Error('Phạm vi segment server thiếu ID hoặc không liên tục.')
  return { routeVersionId: route.routeVersionId, segmentSetId: route.serverSet.id, segmentIds: chosen.map(s => s.id!), targetBand: targetBand as SurveyScope['targetBand'] }
}
function validateScope(scope: SurveyScope[]) {
  if (!Array.isArray(scope) || !scope.length || scope.some(s => !s.routeVersionId || !s.segmentSetId || !Array.isArray(s.segmentIds) || !s.segmentIds.length || new Set(s.segmentIds).size !== s.segmentIds.length || s.segmentIds.some(id => !id) || !['SURFACE','LEFT_EDGE','RIGHT_EDGE'].includes(s.targetBand))) throw new Error('Scope khảo sát trả sai contract.')
}
export const surveyPlanningService = {
  async page<T>(path: string, signal?: AbortSignal, onPage?: (asOf: unknown) => void): Promise<T[]> {
    const current = session(), all: T[] = [], seen = new Set<string>()
    let cursor: string | undefined
    do {
      const {data} = await apiClient.get(path, {params: {limit: 100, cursor}, signal})
      current()
      if (signal?.aborted) throw new Error('Đã hủy đọc khảo sát.')
      if (!Array.isArray(data?.items) || !(data.nextCursor === null || typeof data.nextCursor === 'string' && !!data.nextCursor)) throw new Error('Collection khảo sát sai contract; không coi là danh sách rỗng.')
      onPage?.(data.asOf)
      all.push(...data.items); cursor = data.nextCursor || undefined
      if (cursor && seen.has(cursor)) throw new Error('Cursor khảo sát bị lặp; chưa đọc đủ danh sách.')
      if (cursor) seen.add(cursor)
    } while (cursor)
    return all
  },
  async projects(signal?: AbortSignal) {
    const current = session()
    const { items } = await readProjectCatalog(signal)
    current()
    if (items.some(p => !p.projectCode || !p.name)) throw new Error('Danh sách dự án sai ID/contract.')
    return items
  },
  /** onSkip: tuyến có hình học chưa COMPLETE (vd LEGACY_INCOMPLETE) không dùng được để lập khảo sát; bỏ qua và báo, không làm hỏng cả danh sách. */
  async routes(project: SurveyProject, onSkip?: (message: string) => void, signal?: AbortSignal): Promise<ProjectRouteConfig[]> {
    signal?.throwIfAborted()
    const current = session(), context = await alignmentService.readProjectContext(project.projectId, signal)
    signal?.throwIfAborted()
    current()
    if (context.projectId !== project.projectId) throw new Error('Context trả sai dự án.')
    const warrantyWindow = projectWarrantyWindow(context.warranties)
    const routes: ProjectRouteConfig[] = []
    for (const road of context.roadSections) {
      if (!road.currentVersionId) continue
      const geometry = await alignmentService.readConfirmedGeometry(project.projectId, road.roadSectionId, road.currentVersionId, signal)
      signal?.throwIfAborted()
      current()
      if (geometry.projectId !== project.projectId || geometry.roadSectionId !== road.roadSectionId || geometry.routeVersionId !== road.currentVersionId) throw new Error('Geometry sai project/section/version.')
      if (geometry.metadataStatus !== 'COMPLETE') { onSkip?.(`${road.code}: hình học ở trạng thái ${geometry.metadataStatus}, chưa đủ để lập khảo sát nên không được đưa vào danh sách tuyến.`); continue }
      const pins = {projectId: project.projectId, roadSectionId: road.roadSectionId, routeVersionId: road.currentVersionId}
      const published = publishedSetForRoute(await segmentSetService.list(pins, signal), road.currentVersionId)
      signal?.throwIfAborted()
      current()
      const set = published ? (await segmentSetService.read(pins, published.id, signal)).data : undefined
      signal?.throwIfAborted()
      current()
      if (set && (set.status !== 'PUBLISHED' || set.segments.at(-1)?.toOffsetMeters !== geometry.lengthMeters)) throw new Error('Publication thay đổi hoặc không phủ đúng route server.')
      const coords = confirmedGeometryDisplay(geometry).coordinates
      routes.push({id: road.currentVersionId, code: road.code, name: road.name || road.code, type: 'MAINLINE', parentProjectId: project.projectId, parentProjectCode: project.projectCode, parentProjectName: project.name, roadSectionId: road.roadSectionId, routeVersionId: road.currentVersionId, warrantyWindow,
        serverGeometry: geometry, engineeringSrid: geometry.engineeringSrid, serverSet: set, startKm: set ? set.segments[0].startStationMeters / 1000 : Number.NaN, endKm: set ? set.segments.at(-1)!.endStationMeters / 1000 : Number.NaN,
        lengthKm: geometry.lengthMeters / 1000, defaultCoords: coords, defaultKmPoints: [], hasAlignment: !!set, alignmentStatusText: set ? `PUBLISHED ${set.id}` : 'PM chưa công bố phân đoạn' })
    }
    return routes
  },
  async operators(projectId: string, signal?: AbortSignal): Promise<AvailablePilot[]> {
    let asOf = ''
    const members = await this.page<{membershipId:string;userId:string;displayName?:string;role:string;status:string;validFrom:string;validTo:string|null}>(`/projects/${projectId}/members`, signal, value => {
      if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) throw new Error('Membership thiếu asOf server để kiểm hiệu lực.')
      const day = new Date(value).toISOString().slice(0,10)
      if (asOf && asOf !== day) throw new Error('Ngày hiệu lực thay đổi giữa các trang; hãy đọc lại membership.')
      asOf = day
    })
    const today = asOf // ProjectScopeGuard uses the server's UTC date and inclusive ValidTo.
    const active = members.filter(m => {
      if (!m.membershipId || !m.userId || !m.role || !m.status || !/^\d{4}-\d{2}-\d{2}$/.test(m.validFrom) || !(m.validTo === null || /^\d{4}-\d{2}-\d{2}$/.test(m.validTo))) throw new Error('Membership thiếu ID/role/status/ngày hiệu lực; chưa chọn Operator.')
      return m.role === 'OPERATOR' && m.status === 'ACTIVE' && m.validFrom <= today && (m.validTo === null || today <= m.validTo)
    })
    if (new Set(active.map(m => m.userId)).size !== active.length) throw new Error('Membership Operator hiệu lực bị trùng; cần đối chiếu server.')
    return active.map(m => ({id:m.userId,name:m.displayName || m.userId,roleLabel:'Operator được phân công dự án',phone:'',license:'',device:''}))
  },
  async records(projectId: string, kind: SurveyRecord['recordKind'], signal?: AbortSignal): Promise<SurveyRecord[]> {
    const rows = await this.page<SurveyRecord>(`/projects/${projectId}/${kind === 'PLAN' ? 'survey-plans' : 'survey-tasks'}`, signal)
    if (rows.some(r => !r.id || r.projectId !== projectId || !r.status || !r.version || kind === 'TASK' && !r.operatorId) || new Set(rows.map(r => r.id)).size !== rows.length) throw new Error('Danh sách khảo sát sai ID/project/status/version.')
    return rows.map(r => ({...r,recordKind:kind}))
  },
  async readRecords(projectId: string, kind: SurveyRecord['recordKind'], signal?: AbortSignal) {
    signal?.throwIfAborted()
    const current = session()
    const { authEpoch, user } = useAuthStore.getState()
    const options = {
      queryKey: ['survey-records', authEpoch, user?.id, user?.role, projectId, kind] as const,
      queryFn: ({ signal: resourceSignal }: { signal: AbortSignal }) => this.records(projectId, kind, resourceSignal),
    }
    const rows = await (signal && isOfficeRead(signal)
      ? warmOfficeQuery(options, signal)
      : fetchForegroundOfficeQuery(options))
    signal?.throwIfAborted()
    current()
    return rows
  },
  async detail(projectId: string, id: string, kind: SurveyRecord['recordKind'], signal?: AbortSignal): Promise<SurveyRecord> {
    const current = session(), {data,headers} = await apiClient.get(`/survey-${kind === 'PLAN' ? 'plans' : 'tasks'}/${id}`, {signal})
    current()
    if (data?.id !== id || data.projectId !== projectId || !data.status || !/^[A-Za-z0-9+/]+={0,2}$/.test(data.version) ||
        !verifiedVersionEtag(headers.etag, data.version)) throw new Error('Chi tiết khảo sát sai reference/version/ETag.')
    validateScope(data.scope)
    if (kind === 'PLAN' && !Number.isFinite(Date.parse(data.plannedAt || ''))) throw new Error('Plan thiếu plannedAt server.')
    if (kind === 'TASK' && !data.operatorId) throw new Error('Task thiếu Operator ID server.')
    return {...data,recordKind:kind}
  },
  async describe(record: SurveyRecord, signal?: AbortSignal): Promise<SurveyPresentation> {
    const current = session()
    validateScope(record.scope!)
    signal?.throwIfAborted()
    const readOperator = async () => {
      if (record.recordKind !== 'TASK') return undefined
      const members = await this.page<{userId:string;role:string;displayName?:string}>(`/projects/${record.projectId}/members`, signal)
      current()
      const names = [...new Set(members.filter(m => m.userId === record.operatorId && m.role === 'OPERATOR' && m.displayName?.trim()).map(m => m.displayName!.trim()))]
      if (names.length > 1) throw new Error('Tên Operator không nhất quán trong membership dự án.')
      return names[0] || 'Chưa tải được thông tin người được giao'
    }
    const [scopes, operatorName] = await Promise.all([
      this.describeScopes(record, current, signal),
      readOperator(),
    ])
    current()
    signal?.throwIfAborted()
    return { scopes, operatorName }
  },
  async describeScopes(record: SurveyRecord, current: () => void, signal?: AbortSignal): Promise<SurveyPresentation['scopes']> {
    const scopes: SurveyPresentation['scopes'] = []
    const pinKey = (scope: SurveyScope) => JSON.stringify([scope.routeVersionId, scope.segmentSetId])
    const pins = [...new Map(record.scope!.map(scope => [pinKey(scope), scope])).values()]
    const readPackages = async () => {
      const packages = new Map<string, any>()
      for (const scope of pins) {
        signal?.throwIfAborted()
        current()
        const {data} = await apiClient.get(`/projects/${record.projectId}/geometry-package`, {params: {routeVersionId: scope.routeVersionId, segmentSetId: scope.segmentSetId}, signal})
        current()
        packages.set(pinKey(scope), data)
      }
      return packages
    }
    const [context, packages] = await Promise.all([alignmentService.readProjectContext(record.projectId, signal), readPackages()]);current()
    if(context.projectId!==record.projectId)throw new Error('Không đọc được tên tuyến đúng dự án.')
    for(const scope of record.scope!){
      // Explicit historical pins are read as saved, never replaced by today's publication.
      signal?.throwIfAborted()
      const p = packages.get(pinKey(scope))
      if(p?.projectId!==record.projectId||p.route?.projectId!==record.projectId||p.route.routeVersionId!==scope.routeVersionId||p.segmentSet?.id!==scope.segmentSetId||p.segmentSet.routeVersionId!==scope.routeVersionId||!['PUBLISHED','SUPERSEDED'].includes(p.segmentSet.status)||p.route.metadataStatus!=='COMPLETE'||p.segmentSet.metadataStatus!=='COMPLETE'||!Array.isArray(p.segmentSet.segments))throw new Error('Không đọc được phạm vi tuyến/phân đoạn đúng bản ghi khảo sát.')
      const road=context.roadSections.find(r=>r.roadSectionId===p.route.roadSectionId)
      if(!road)throw new Error('Tuyến tham chiếu không thuộc dự án đang đọc.')
      const selected = scope.segmentIds.map(id => {
        const matches = p.segmentSet.segments.filter((s: { id: string }) => s.id === id)
        if (matches.length !== 1) throw new Error('Phân đoạn tham chiếu bị thiếu hoặc trùng trong bộ đã lưu.')
        const { sequence, startStationMeters, endStationMeters } = matches[0]
        return { id, sequence, startStationMeters, endStationMeters }
      }).sort((a, b) => a.sequence - b.sequence)
      if(selected.some(s=>!Number.isFinite(s.startStationMeters)||!Number.isFinite(s.endStationMeters)||s.endStationMeters<=s.startStationMeters))throw new Error('Phân đoạn chưa có lý trình hợp lệ từ máy chủ.')
      const ranges:{start:number;end:number}[]=[]
      for(const s of selected){const last=ranges.at(-1);if(last&&last.end===s.startStationMeters)last.end=s.endStationMeters;else ranges.push({start:s.startStationMeters,end:s.endStationMeters})}
      const km=(meters:number)=>(meters/1000).toLocaleString('vi-VN',{minimumFractionDigits:5,maximumFractionDigits:5})
      scopes.push({routeVersionId:scope.routeVersionId,segmentSetId:scope.segmentSetId,segments:selected,routeDisplayName:road.name,routeName:road.name?`${road.code} — ${road.name}`:road.code,band:{SURFACE:'Mặt đường',LEFT_EDGE:'Mép trái',RIGHT_EDGE:'Mép phải'}[scope.targetBand],ranges:ranges.map(r=>`Km ${km(r.start)} → Km ${km(r.end)}`).join('; '),historical:p.segmentSet.status==='SUPERSEDED'||p.route.isCurrent===false})
    }
    return scopes
  },
  async missions(projects: SurveyProject[], signal?: AbortSignal): Promise<SurveyMissionItem[]> {
    const current = session()
    const projectRows = await mapConcurrent(projects, 3, async project => {
      const [plans,tasks] = await Promise.all([this.readRecords(project.projectId,'PLAN',signal),this.readRecords(project.projectId,'TASK',signal)])
      const built: SurveyMissionItem[] = []
      // BE bản mới: list đã có summary (operatorDisplayName, scopeSummary[], datasetCount, plannedEndAt) → KHÔNG gọi detail từng bản ghi (hết N+1).
      // Phạm vi chi tiết (tên tuyến, lý trình) chỉ đọc khi mở chi tiết (describe trong SurveyRecordDetailModal).
      const BAND: Record<string, string> = { SURFACE: 'Mặt đường', LEFT_EDGE: 'Mép trái', RIGHT_EDGE: 'Mép phải' }
      // Quan hệ gốc–con của nhiệm vụ bổ sung: BE chỉ trả supplementTaskId (con) trên nhiệm vụ gốc; nhiệm vụ gốc của một nhiệm vụ con suy ra từ chính danh sách này.
      const parentOf = new Map<string, string | null>()
      for (const task of tasks) {
        const childId = task.supplementTaskId
        if (childId) parentOf.set(childId, parentOf.has(childId) && parentOf.get(childId) !== task.id ? null : task.id)
      }
      for (const task of tasks) if (task.parentTaskId) parentOf.set(task.id, task.parentTaskId)
      const operatorsOfPlan = new Map<string, Set<string>>()
      for (const t of tasks as any[]) if (t.planId && t.operatorDisplayName) { const set = operatorsOfPlan.get(t.planId) || new Set<string>(); set.add(t.operatorDisplayName); operatorsOfPlan.set(t.planId, set) }
      const shortCode = (kind: 'PLAN' | 'TASK', id: string) => `${kind === 'PLAN' ? 'KH' : 'NV'}-${String(id).replace(/-/g, '').slice(0, 8).toUpperCase()}`
      for (const record of [...plans, ...tasks] as any[]) {
        current(); if (signal?.aborted) throw new Error('Đã hủy đọc khảo sát.')
        const summary: Array<{ targetBand: string; segmentCount: number }> = Array.isArray(record.scopeSummary) ? record.scopeSummary : []
        const scopeText = record.scopeAvailability === 'MISSING' || !summary.length ? 'Chưa lưu phạm vi trong bản ghi' : summary.map(x => `${BAND[x.targetBand] || x.targetBand} · ${x.segmentCount} phân đoạn`).join(' / ')
        built.push({ id: record.id, code: record.id, short_code: shortCode(record.recordKind, record.id), title: record.recordKind === 'PLAN' ? 'Kế hoạch khảo sát' : parentOf.get(record.id) ? 'Nhiệm vụ khảo sát bổ sung' : 'Nhiệm vụ khảo sát', serverRecordKind: record.recordKind,
          plan_id: record.recordKind === 'TASK' ? record.planId ?? null : null, supplement_task_id: record.supplementTaskId ?? null, parent_task_id: parentOf.get(record.id) ?? null,
          due_label: record.recordKind === 'TASK' && Number.isFinite(Date.parse(record.dueAt ?? '')) ? surveyPlannedAtLabel(record.dueAt) : '',
          survey_type: surveyTypeOf(record.surveyType), survey_type_label: surveyTypeLabel(record.surveyType), project_id: project.projectId, projectDisplayName: project.name, project_name: `${project.projectCode} · ${project.name}`,
          plannedStartAt: record.plannedAt, plannedEndAt: record.plannedEndAt,
          start_km: '', end_km: '', flight_date: surveyFlightScheduleLabel(record.plannedAt, record.plannedEndAt), pilot_name: record.recordKind === 'TASK' ? (record.operatorDisplayName || 'Chưa có tên người được giao') : [...(operatorsOfPlan.get(record.id) || [])].join(', '), drone_model: '', scope_summary: scopeText, read_error: '',
          total_photos: Number.NaN, gsd_resolution: '', ai_defects_count: Number.NaN, ai_pending_count: Number.NaN, coverage_percent: Number.NaN, serverStatus: record.status, status_label: surveyStatusLabel(record.status) } as SurveyMissionItem)
      }
      return built
    }, signal)
    return projectRows.flat()
  },

}
