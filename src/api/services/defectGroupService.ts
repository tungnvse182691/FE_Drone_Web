
import { apiClient } from '../client'
import { parseProblemDetails } from '../problemDetails'
import { useAuthStore } from '@/store/authStore'
import { RoleCode } from '@/types/enums'
import { formatFieldDueAt, parseFieldDueAt } from '@/utils/fieldDueAt'
import { mapConcurrent } from '@/utils/mapConcurrent'
import { serializeTaskLocation, type ProposedLocation } from '@/utils/taskLocationInstructions'
import { chainageAtStation, chainageReference } from '@/utils/proposalMapChainage'
import type { RoadGeometryVersionView } from './alignmentService'
import { fieldCreateCommands } from './fieldCreateCommands'
import { fieldTaskReadService } from './fieldTaskReadService'
import { triageGeometryService, type TriageGeometryPins } from './triageGeometryService'
import { isFieldMeasurementCode } from './fieldMeasurementTypes'
import { surveyService } from './surveyService'

export interface DefectRef { defectId: string; defectVersion: string }
interface Member {
  id: string
  defectId: string
  currentDefectVersion: string
  removedAt?: string | null
  removalReason?: string | null
}
interface GroupSummary {
  id: string
  projectId: string
  displayName: string
  status: 'ACTIVE' | 'CLOSED'
  createdAt: string
  closedAt?: string | null
}
export interface DefectGroup extends GroupSummary {
  version: string
  members: Member[]
  batchIds: string[]
  workflowLinks?: {
    repairLinks?: { packageId: string; itemId: string; defectId: string }[]
    dispatchLinks?: { groupId: string; packageId: string; itemId: string; defectId: string; activeReservation: boolean }[]
    caseLinks?: { caseId: string; reportId: string; defectId: string }[]
    publicationLinks?: { publicationId: string; caseId: string; defectId: string }[]
  }
}
interface Page<T> { items: T[]; nextCursor?: string | null }
export interface PointChoice extends DefectRef {
  pins?: TriageGeometryPins
  requiredMeasurementType: number
  purpose: 'PRE_MEASUREMENT' | 'POST_REPAIR' | 'VERIFICATION'
  instructions: string
  proposedLocation?: ProposedLocation | null
  proposedLocationPinKey?: string
}
interface BatchPoint extends DefectRef {
  routeVersionId: string
  segmentSetId: string
  crsProfileRevisionId: string | null
  purpose: PointChoice['purpose']
  requiredMeasurementType: number
  measurementScope: string
  instructions: string | null
  sourceKind: 'REPORTER' | 'SURVEY' | 'FIELD_OBSERVATION'
  surveyId?: string
  fieldDiscoveryId?: string
}
import type { Mode } from './fieldPolicyR2'
import type { TriageSegment } from './triageGeometryService'
export interface BatchInput extends Mode {
  assignedToUserId: string
  dueAt: string
  instructions: string | null
  parentBatchId: string | null
  items: BatchPoint[]
}
export interface BatchPreview {
  groupId: string
  groupVersion: string
  items: { defectId: string; eligible: boolean; status: number; reasonCode?: string | null }[]
}
export interface MeasurementBatch {
  id: string
  projectId: string
  groupId: string
  parentBatchId?: string | null
  assignedCrewId: string
  dueAt: string
  createdAt: string
  instructions?: string | null
  progress: {
    assignedCount: number
    submittedCount: number
    pmReviewedCount: number
    pmConfirmedCount: number
    reworkCount: number
    cancelledCount: number
  }
  items: { id: string; defectId: string; fieldTaskId: string; measurementExecutionMode?: string; policySetRevisionId?: string; status: string; assignedToUserId?: string | null }[]
}
export interface GroupHistoryEvent {
  id: string
  actorId: string
  action: string
  occurredAt: string
  batchId?: string | null
  facts: unknown
}
export type GroupCommand = { action: 'create'; body: { displayName: string; defects: DefectRef[] } } |
  { action: 'add'; groupId: string; ifMatch: string; body: { defects: DefectRef[] } } |
  { action: 'remove'; groupId: string; ifMatch: string; defectId: string; body: { reason: string } } |
  { action: 'close'; groupId: string; ifMatch: string; body: { reason: string } } |
  { action: 'dispatch'; groupId: string; ifMatch: string; body: BatchInput }

const path = (project: string) => '/projects/' + encodeURIComponent(project)
const groups = (project: string) => path(project) + '/defect-groups'
const batches = (project: string) => path(project) + '/measurement-batches'
const group = (project: string, id: string) => groups(project) + '/' + encodeURIComponent(id)
const batch = (project: string, id: string) => batches(project) + '/' + encodeURIComponent(id)
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const strongTag = /^"[\x21\x23-\x7e\x80-\xff]+"$/
const busy = new Set<string>()

function actor() {
  const state = useAuthStore.getState()
  if (state.user?.role !== RoleCode.PROJECT_MANAGER) throw new Error('Chỉ PM của dự án được thực hiện thao tác này.')
  return { id: state.user.id, epoch: state.authEpoch }
}
const journalKey = (project: string, actorId: string) => 'rg_defect_group_' + actorId + '_' + project

function commandPath(project: string, command: GroupCommand) {
  if (command.action === 'create') return groups(project)
  const target = group(project, command.groupId)
  switch (command.action) {
    case 'add': return target + '/members'
    case 'remove': return target + '/members/' + encodeURIComponent(command.defectId) + '/remove'
    case 'close': return target + '/close'
    case 'dispatch': return target + '/measurement-batches'
  }
}
interface Pending { actorId: string; project: string; key: string; route: string; command: GroupCommand; receipt?: MeasurementBatch }

function pending(project: string): Pending | null {
  const { id } = actor()
  const raw = sessionStorage.getItem(journalKey(project, id))
  if (!raw) return null
  const saved = JSON.parse(raw) as Pending
  if (saved.actorId !== id || saved.project !== project || !uuid.test(saved.key) ||
    !saved.command?.body || !saved.route || saved.route !== commandPath(project, saved.command) ||
    ('ifMatch' in saved.command && !strongTag.test(saved.command.ifMatch))) {
    throw new Error('Không đọc được yêu cầu đang chờ để đối soát.')
  }
  return saved
}

async function readPage<T>(route: string, afterId?: string, signal?: AbortSignal, groupId?: string) {
  const { data } = await apiClient.get<Page<T>>(route, { params: { afterId, groupId }, signal })
  if (!Array.isArray(data?.items) || (data.nextCursor != null && !uuid.test(data.nextCursor))) {
    throw new Error('Danh sách trả về không đúng định dạng.')
  }
  return data
}
function validGroup(data: DefectGroup, project: string, id?: string) {
  return data?.projectId === project && uuid.test(data.id) && (!id || data.id === id) &&
    typeof data.version === 'string' && !!data.version && ['ACTIVE', 'CLOSED'].includes(data.status) && Array.isArray(data.members) && Array.isArray(data.batchIds)
}
function validBatch(data: MeasurementBatch, project: string, id?: string) {
  return data?.projectId === project && uuid.test(data.id) && (!id || data.id === id) &&
    Array.isArray(data.items) && !!data.progress
}

const reasons: Record<string, string> = {
  feature_disabled: 'Chức năng nhóm lỗi và lô đo chưa được bật trên môi trường này.',
  field_task_already_open: 'Điểm này đang có nhiệm vụ đo chưa kết thúc.',
  source_not_ready: 'Nguồn hoặc phạm vi của điểm đo chưa sẵn sàng.',
  defect_not_group_member: 'Điểm đo không còn trong nhóm.',
  parent_batch_mismatch: 'Lô gốc không thuộc nhóm đang mở.',
  member_already_present: 'Lỗi đã có trong nhóm. Hãy tải lại danh sách thành viên.',
  group_closed: 'Nhóm đã đóng.',
  group_has_open_tasks: 'Nhóm còn nhiệm vụ chưa hoàn thành hoặc chưa hủy.',
  concurrency_conflict: 'Hồ sơ đã thay đổi. Hãy tải lại dữ liệu và kiểm tra trước khi gửi lại.',
  defect_version_conflict: 'Dữ liệu lỗi đã thay đổi. Hãy tải lại và chọn lại lỗi.',
  due_at_must_be_future: 'Hạn đo phải ở tương lai.',
  idempotency_key_reused: 'Yêu cầu đang chờ cần được đối soát trước khi thực hiện thao tác khác.',
}
export function batchReason(code?: string | null) {
  return (code && reasons[code]) || 'Điểm đo chưa đủ điều kiện. Hãy kiểm tra hồ sơ lỗi.'
}
export function groupError(error: unknown) {
  const p = parseProblemDetails(error)
  if (p.status === 0 && error instanceof Error && !('isAxiosError' in error)) return error.message
  const detail = p.details as { defectId?: string } | undefined
  const base = (p.code && reasons[p.code]) || (p.status === 403 ? 'Bạn không có quyền thực hiện thao tác này.' :
    p.status === 404 ? 'Không tìm thấy hồ sơ trên môi trường đang kết nối.' :
    p.status === 412 ? reasons.concurrency_conflict : p.status === 0 || (p.status ?? 0) >= 500 ?
      'Kết nối máy chủ chưa thành công. Vui lòng thử lại.' : p.title || 'Không thực hiện được yêu cầu.')
  return base + (detail?.defectId && uuid.test(detail.defectId) ? ' Điểm ' + detail.defectId.slice(0, 8) + '.' : '') +
    (typeof p.correlationId === 'string' ? ' Mã đối chiếu ' + p.correlationId + '.' : '')
}
function refsValid(refs: DefectRef[]) {
  return refs.length > 0 && refs.length <= 100 && refs.every(ref => typeof ref.defectId === 'string' && uuid.test(ref.defectId) &&
      typeof ref.defectVersion === 'string' && /^[\x21\x23-\x7e\x80-\xff]+$/.test(ref.defectVersion)) &&
    new Set(refs.map(ref => ref.defectId.toLowerCase())).size === refs.length
}

export const defectGroupService = {
  pending,
  groups: (project: string, afterId?: string, signal?: AbortSignal) => readPage<GroupSummary>(groups(project), afterId, signal),
  batches: (project: string, groupId: string, afterId?: string, signal?: AbortSignal) =>
    readPage<MeasurementBatch>(batches(project), afterId, signal, groupId),
  history: (project: string, id: string, kind: 'group' | 'batch', afterId?: string, signal?: AbortSignal) =>
    readPage<GroupHistoryEvent>((kind === 'group' ? group : batch)(project, id) + '/history', afterId, signal),
  async group(project: string, id: string, signal?: AbortSignal) {
    const response = await apiClient.get<DefectGroup>(group(project, id), { signal })
    if (!validGroup(response.data, project, id)) throw new Error('Thông tin nhóm trả về không khớp hồ sơ.')
    const tag = '"' + response.data.version + '"'
    const ifMatch = strongTag.test(tag) && (response.headers.etag == null || response.headers.etag === tag) ? tag : null
    return { data: response.data, ifMatch }
  },
  async activeMemberships(project: string, signal?: AbortSignal) {
    const activeIds = new Set<string>()
    const cursors = new Set<string>()
    let cursor: string | undefined
    do {
      const page = await defectGroupService.groups(project, cursor, signal)
      for (const summary of page.items) {
        if (summary.projectId !== project || !uuid.test(summary.id) ||
            (summary.status !== 'ACTIVE' && summary.status !== 'CLOSED')) {
          throw new Error('Không xác nhận được danh sách nhóm của dự án.')
        }
        if (summary.status === 'ACTIVE') activeIds.add(summary.id)
      }
      cursor = page.nextCursor ?? undefined
      if (cursor && cursors.has(cursor)) throw new Error('Không tải được đầy đủ danh sách nhóm.')
      if (cursor) cursors.add(cursor)
    } while (cursor)

    const details = await mapConcurrent([...activeIds], 4,
      id => defectGroupService.group(project, id, signal), signal)
    const memberships = new Map<string, Pick<DefectGroup, 'id' | 'displayName'>[]>()
    for (const { data } of details) {
      if (data.status !== 'ACTIVE') continue
      const activeDefects = new Set(data.members.filter(member => member.removedAt == null)
        .map(member => member.defectId.toLowerCase()))
      for (const defectId of activeDefects) {
        const groups = memberships.get(defectId) ?? []
        groups.push({ id: data.id, displayName: data.displayName })
        memberships.set(defectId, groups)
      }
    }
    return memberships
  },
  async batch(project: string, id: string, signal?: AbortSignal) {
    const { data } = await apiClient.get<MeasurementBatch>(batch(project, id), { signal })
    if (!validBatch(data, project, id)) throw new Error('Thông tin lô đo trả về không khớp hồ sơ.')
    return data
  },
  async preview(project: string, groupId: string, ifMatch: string, body: BatchInput, signal?: AbortSignal) {
    actor()
    if (!strongTag.test(ifMatch) || !refsValid(body.items)) throw new Error('Phiên bản nhóm hoặc danh sách điểm đo chưa hợp lệ.')
    const { data } = await apiClient.post<BatchPreview>(group(project, groupId) + '/measurement-batches/preview',
      body, { headers: { 'If-Match': ifMatch }, signal })
    const expected = new Set(body.items.map(item => item.defectId))
    if (data?.groupId !== groupId || '"' + data.groupVersion + '"' !== ifMatch ||
      !Array.isArray(data.items) || data.items.length !== expected.size ||
      data.items.some(item => typeof item.eligible !== 'boolean' || !expected.delete(item.defectId))) {
      throw new Error('Kết quả xem trước không khớp danh sách điểm đo. Hãy tải lại nhóm.')
    }
    return data
  },
  async prepareBatch(project: string, input: Omit<BatchInput, 'items'>, choices: PointChoice[], signal?: AbortSignal): Promise<BatchInput> {
    const scope = actor()
    if (!refsValid(choices)) throw new Error('Chọn từ 1 đến 100 điểm đo khác nhau.')
    if (!uuid.test(input.assignedToUserId) || (input.parentBatchId && !uuid.test(input.parentBatchId))) throw new Error('Chọn tổ đo đạc và lô gốc hợp lệ.')
    if (!(parseFieldDueAt(input.dueAt) > Date.now())) throw new Error('Chọn hạn đo hợp lệ và ở tương lai.')
    if ((input.instructions?.trim().length ?? 0) > 2000) throw new Error('Hướng dẫn chung tối đa 2000 ký tự.')
    const [crews, roads] = await Promise.all([fieldCreateCommands.crews(project, signal), triageGeometryService.routes(project, signal)])
    if (!crews.some(crew => crew.id === input.assignedToUserId)) throw new Error('Tổ đo đạc không còn thuộc dự án.')
    const resolveScope = input.measurementExecutionMode ? await (await import('./fieldPolicyR2')).assignmentScope(project, input, signal) : undefined
    const geometryBySet = new Map<string, Promise<{ segments?: TriageSegment[]; crs: string | null; hash: string; routeGeometry: RoadGeometryVersionView }>>()
    const items = await mapConcurrent(choices, 3, async (choice): Promise<BatchPoint> => {
      try {
        const { pins, defectId, defectVersion, purpose, requiredMeasurementType } = choice
        const humanInstructions = choice.instructions.trim()
        if (!pins || !isFieldMeasurementCode(requiredMeasurementType) || humanInstructions.length > 1000)
          throw new Error('Chọn chỉ số đo, bộ phân đoạn đã công bố và ghi chú tối đa 1000 ký tự.')
        const road = roads.find(r => r.currentVersionId === pins.routeVersionId)
        if (!road) throw new Error('Tuyến đã thay đổi. Hãy chọn lại phạm vi đo.')
        const geometryKey = pins.routeVersionId + ':' + pins.segmentSetId
        if (!geometryBySet.has(geometryKey)) {
          geometryBySet.set(geometryKey, Promise.all([
            apiClient.get<RoadGeometryVersionView & { projectId: string; routeVersionId: string; crsProfileRevisionId?: string | null }>(
              path(project) + '/road-sections/' + road.roadSectionId + '/versions/' + pins.routeVersionId + '/geometry', { signal }),
            triageGeometryService.package(project, road, pins.segmentSetId, signal),
          ]).then(([route, pkg]) => {
            const crs = route.data.crsProfileRevisionId
            if (route.data.projectId !== project || route.data.routeVersionId !== pins.routeVersionId ||
              (crs !== null && (typeof crs !== 'string' || !uuid.test(crs)))) throw new Error('Không xác minh được hệ tọa độ của tuyến.')
            return { crs, segments: pkg.segments, hash: pkg.geometryVersion, routeGeometry: route.data }
          }))
        }
        const [{ defect }, geometry] = await Promise.all([
          surveyService.getDefectById(project, defectId, signal), geometryBySet.get(geometryKey)!,
        ])
        if (defect.projectId !== project || defect.id !== defectId || defect.version !== defectVersion ||
          defect.roadSectionVersionId !== pins.routeVersionId || geometry.hash !== pins.geometryVersion)
          throw new Error('Lỗi hoặc phạm vi đo đã thay đổi. Hãy tải lại nhóm và chọn lại phạm vi.')
        const proposed = choice.proposedLocation ?? null
        if (proposed) {
          const expectedPinKey = `${pins.routeVersionId}:${pins.segmentSetId}:${pins.geometryVersion}`
          if (choice.proposedLocationPinKey && choice.proposedLocationPinKey !== expectedPinKey) {
            throw new Error('Vị trí đề xuất không khớp phạm vi tuyến/phân đoạn hiện tại. Hãy chọn lại vị trí.')
          }
          if (geometry.routeGeometry?.metricCenterline) {
            const ref = chainageReference(geometry.routeGeometry)
            const verified = chainageAtStation(ref, proposed.stationMeters)
            if (Math.abs(verified.geometricOffsetMeters - proposed.geometricOffsetMeters) > 1e-3) {
              throw new Error('Vị trí đề xuất không khớp tham chiếu lý trình hiện hành của tuyến. Hãy chọn lại.')
            }
          }
        }
        const serializedInstructions = serializeTaskLocation(proposed, humanInstructions)
        if (signal?.aborted || actor().epoch !== scope.epoch) throw new Error('Phiên đo đạc đã thay đổi.')
        const source = await fieldCreateCommands.source(project, defectId, signal)
        return { defectId, defectVersion, purpose, requiredMeasurementType, routeVersionId: pins.routeVersionId,
          segmentSetId: pins.segmentSetId, crsProfileRevisionId: geometry.crs, measurementScope: resolveScope?.(road.roadSectionId, pins, geometry.segments, proposed?.stationMeters, defect.defectTypeCode) ?? '{}',
          instructions: serializedInstructions || null, ...source }
      } catch (error) {
        throw new Error('Điểm ' + choice.defectId.slice(0, 8) + '. ' + groupError(error))
      }
    }, signal)
    if (actor().epoch !== scope.epoch || signal?.aborted) throw new Error('Phiên đo đạc đã thay đổi.')
    return { ...input, dueAt: formatFieldDueAt(input.dueAt), instructions: input.instructions?.trim() || null, items }
  },
  async send(project: string, command?: GroupCommand): Promise<{ action: GroupCommand['action']; groupId: string; batchId?: string }> {
    const scope = actor()
    const key = journalKey(project, scope.id)
    if (busy.has(key)) throw new Error('Yêu cầu đang được xử lý.')
    const saved = pending(project)
    if (saved && command) throw new Error('Hãy đối soát yêu cầu đang chờ trước.')
    if (!saved && !command) throw new Error('Không có yêu cầu đang chờ.')
    if (command && 'ifMatch' in command && !strongTag.test(command.ifMatch)) throw new Error('Nhóm thiếu phiên bản hợp lệ để ghi.')
    if (command && 'defects' in command.body && !refsValid(command.body.defects)) throw new Error('Chọn từ 1 đến 100 lỗi có phiên bản hợp lệ.')
    if (command?.action === 'create' && (!command.body.displayName.trim() || command.body.displayName.length > 200)) throw new Error('Nhập tên nhóm từ 1 đến 200 ký tự.')
    if (command && 'reason' in command.body && !command.body.reason.trim()) throw new Error('Nhập lý do.')
    if (command?.action === 'dispatch' && !(parseFieldDueAt(command.body.dueAt) > Date.now())) throw new Error('Hạn đo đã qua. Hãy đặt hạn mới và xem trước lại.')
    const intent: Pending = saved ?? { actorId: scope.id, project, key: crypto.randomUUID(), route: commandPath(project, command!), command: command! }
    busy.add(key)
    try {
      if (!saved) sessionStorage.setItem(key, JSON.stringify(intent))
      const request = intent.command
      const headers = { 'Idempotency-Key': intent.key, ...('ifMatch' in request && { 'If-Match': request.ifMatch }) }
      const data = intent.receipt ?? (await apiClient.post(intent.route, request.body, { headers })).data
      if (request.action === 'dispatch') {
        if (!validBatch(data, project) || data.groupId !== request.groupId) throw new Error('Chưa đối chiếu được lô đã giao.')
        if (request.body.measurementExecutionMode) {
          const batch: MeasurementBatch = data
          const ids = new Set(request.body.items.map(item => item.defectId))
          if (batch.items.length !== ids.size || batch.items.some(item => !ids.delete(item.defectId) || !uuid.test(item.fieldTaskId) ||
            item.measurementExecutionMode !== request.body.measurementExecutionMode ||
            (item.policySetRevisionId ?? null) !== (request.body.policySetRevisionId ?? null)))
            throw new Error('Biên nhận lô không khớp điểm đo hoặc bộ chính sách. Giữ yêu cầu để đối soát.')
          if (actor().epoch !== scope.epoch) throw new Error('Phiên đo đạc đã thay đổi.')
          intent.receipt = batch
          sessionStorage.setItem(key, JSON.stringify(intent))
          await mapConcurrent(batch.items, 4, async item => {
            if (actor().epoch !== scope.epoch) throw new Error('Phiên đo đạc đã thay đổi.')
            const task = await fieldTaskReadService.detail(project, item.fieldTaskId)
            if (task.defectId !== item.defectId || task.measurementExecutionMode !== item.measurementExecutionMode ||
              (task.policySetRevisionId ?? null) !== (item.policySetRevisionId ?? null))
              throw new Error('Nhiệm vụ đọc lại không khớp lỗi, chế độ đo hoặc bộ chính sách. Giữ biên nhận để đối soát.')
          })
        }
        sessionStorage.removeItem(key)
        return { action: request.action, groupId: request.groupId, batchId: data.id }
      }
      if (!validGroup(data, project, 'groupId' in request ? request.groupId : undefined)) throw new Error('Chưa đối chiếu được nhóm đã cập nhật.')
      sessionStorage.removeItem(key)
      return { action: request.action, groupId: data.id }
    } catch (error) {
      const { code, status } = parseProblemDetails(error)
      if (!intent.receipt && status && status >= 400 && status < 500 && ![401, 408, 425, 429].includes(status) &&
        !(saved && status === 403) && code !== 'idempotency_key_reused') sessionStorage.removeItem(key)
      throw error
    } finally {
      busy.delete(key)
    }
  },
}
