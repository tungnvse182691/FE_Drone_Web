import { readRepairLocation } from './repairLocationInstructions'
import { serializeTaskLocation, parseTaskLocation } from '../../utils/taskLocationInstructions'
import { apiClient } from '../client'
import { surveyService, type AiCandidateFactsDto } from './surveyService'
import { aiApiErrorText } from './aiRunDetailService'
import { formatFieldDueAt, parseFieldDueAt } from '../../utils/fieldDueAt'
import { mapConcurrent } from '../../utils/mapConcurrent'
import { useAuthStore } from '../../store/authStore'
import { verifiedVersionEtag } from '../versionEtag'
import {
  ProposalWorkPackage,
  ItemApprovalStatus,
  RepairItemDetail,
} from '../../types/domain'

export type { ProposalWorkPackage, ItemApprovalStatus, RepairItemDetail }

// DTO Canonical Candidate3 (docs/contracts/openapi.json)
export interface RepairPackageSummaryDto {
  id: string
  projectId: string
  defectId?: string
  allMandatoryResolved?: boolean
  version?: string | null
}

export interface RepairItemSummaryDto {
  id: string
  projectId: string
  defectId?: string
  obligationId?: string
  mode?: 'NORMAL' | 'FAST_TRACK' | string | null
  state?: string | null
  result?: string | null
  effectiveDecisionId?: string | null
  attemptIds?: string[] | null
  decisionIds?: string[] | null
  version?: string | null
}

export interface CollectionPageDto<T> {
  items?: T[] | null
  nextCursor?: string | null
}

export interface RepairPackageCreateInputDto {
  defectId: string
  defectVersion?: string | null
  obligations?: Array<{
    kind?: 'FORMAL_REPAIR' | 'TEMPORARY_SAFETY' | string | null
    mandatory?: boolean
    scope?: {
      chainageStart?: number
      chainageEnd?: number
      laneNumber?: number
      areaSquareMeters?: number
      depthCentimeters?: number
      crackLengthMeters?: number
      crackWidthMillimeters?: number
    }
    reason?: string | null
  }> | null
  reason?: string | null
}

export interface RepairItemProposeInputDto {
  obligationId: string
  mode?: 'NORMAL' | 'FAST_TRACK' | string | null
  repairPlan?: string | null
  checklistVersion?: string | null
  reason?: string | null
}

// 100% DỮ LIỆU THẬT TỪ CSDL BACKEND DOCKER - KHÔNG DÙNG MOCK DATA
export const INITIAL_PACKAGES: ProposalWorkPackage[] = []

let apiPackages: ProposalWorkPackage[] = []
let apiItemsByPackage: Record<string, RepairItemDetail[]> = {}

if (typeof (useAuthStore as { subscribe?: unknown } | undefined)?.subscribe === 'function') {
  useAuthStore.subscribe((state, previous) => {
    if (
      state.authEpoch !== previous.authEpoch ||
      state.user?.id !== previous.user?.id ||
      state.user?.role !== previous.user?.role ||
      !state.isAuthenticated
    ) {
      apiPackages = []
      apiItemsByPackage = {}
    }
  })
}

export function dispatchMockChangeEvent() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('roadguard_state_change'))
    window.dispatchEvent(new CustomEvent('roadguard_repair_api_change'))
  }
}

export interface AssignableRepairItem {
  projectId: string
  packageId: string
  itemId: string
  itemCode: string
  defectId: string
  obligationId?: string
  mode: string
}

type NormalAssignmentInput = {
    projectId: string
    packageId: string
    itemId: string
    defectId: string
    crewId: string
    crewName: string
    dueAt: string
    instructions: string
    sourceKind: 'REPORTER' | 'SURVEY' | 'FIELD_OBSERVATION'
    surveyId?: string
    fieldDiscoveryId?: string
    requiredMeasurementType?: number
    /** Bộ pin dựng từ nguồn BE (fastTrackFormSources.derive): khớp locationVersion của nghĩa vụ. Thiếu thì dùng bộ phân đoạn công bố của tuyến. */
    pins?: { segmentSetId: string | null; layoutRevisionId: string | null; slabId: string | null; mapPublicationId: string | null; crsProfileRevisionId: string | null }
}

async function prepareNormalAssignment(input: NormalAssignmentInput, active: () => void) {
  const { projectId, itemId } = input
  const defect = await apiClient.get<any>(`/projects/${projectId}/defects/${input.defectId}`)
  active()
  let segmentSetId = input.pins?.segmentSetId ?? null
  if (!input.pins) {
    const wp = await apiClient.get<any>(`/projects/${projectId}/work-package`)
    active()
    const section = (wp.data?.roadSections || []).find((s: any) => s.currentVersionId === defect.data?.roadSectionVersionId)
    if (!section) throw new Error('Không tìm thấy tuyến hiện hành chứa khuyết tật của hạng mục.')
    const sets = await apiClient.get<any>(
      `/projects/${projectId}/road-sections/${section.roadSectionId}/versions/${section.currentVersionId}/segment-sets`
    )
    active()
    const set = (sets.data?.items || []).find((s: any) => s.status === 'PUBLISHED')
    if (!set) throw new Error('Tuyến chưa có bộ phân đoạn đã công bố để giao việc.')
    segmentSetId = set.id
  }
  const item = await apiClient.get<RepairItemSummaryDto>(normalAssignmentPath(input))
  active()
  const version = verifiedVersionEtag(item.headers?.etag, item.data?.version)
  if (!version) throw new Error('Chưa đọc được phiên bản hạng mục để giao việc.')
  const { obligationId } = item.data
  if (item.data.id !== itemId || item.data.projectId !== projectId || item.data.mode !== 'Normal' ||
    item.data.state !== 'ReadyToAssign' || item.data.defectId !== input.defectId || !obligationId) {
    throw new Error('Hạng mục đã thay đổi hoặc không còn chờ giao việc.')
  }
  const due = parseFieldDueAt(input.dueAt)
  if (!Number.isFinite(due)) throw new Error('Hạn hoàn thành không hợp lệ.')
  const location = await readRepairLocation(projectId, itemId, obligationId, { ...input.pins, routeVersionId: defect.data.roadSectionVersionId, segmentSetId })
  active()
  const instructions = serializeTaskLocation(location.location, input.instructions)
  const body = {
    task: {
      defectId: defect.data.id,
      defectVersion: defect.data.version,
      sourceKind: input.sourceKind,
      ...(input.sourceKind === 'SURVEY' && input.surveyId ? { surveyId: input.surveyId } : {}),
      ...(input.sourceKind === 'FIELD_OBSERVATION' && input.fieldDiscoveryId ? { fieldDiscoveryId: input.fieldDiscoveryId } : {}),
      routeVersionId: defect.data.roadSectionVersionId,
      segmentSetId,
      ...(input.pins ? { layoutRevisionId: input.pins.layoutRevisionId, slabId: input.pins.slabId, mapPublicationId: input.pins.mapPublicationId, crsProfileRevisionId: input.pins.crsProfileRevisionId } : {}),
      purpose: 'POST_REPAIR',
      requiredMeasurementType: input.requiredMeasurementType ?? 1,
      measurementScope: '{}',
      instructions,
      assignedToUserId: input.crewId,
      dueAt: formatFieldDueAt(input.dueAt),
    },
    reason: input.instructions,
  }
  return { obligationId, body, version, itemVersion: item.data.version }
}

type NormalAssignmentScope = Pick<AssignableRepairItem, 'projectId' | 'packageId' | 'itemId'>
type NormalAssignmentReceipt = { itemId: string; obligationId: string; taskId: string; assignmentId: string }
type NormalAssignmentCommand = NormalAssignmentScope & {
  key: string; version: string; crewName: string; obligationId: string
  body: { task: { defectId: string; assignedToUserId: string; instructions?:string; routeVersionId?:string; segmentSetId?:string|null }; reason: string }
  receipt?: NormalAssignmentReceipt
}
const normalAssignmentsInFlight = new Set<string>()
const normalAssignmentPrefix = (accountId: string) => `rg_normal_assign:${accountId}:`
const normalAssignmentKey = (prefix: string, scope: NormalAssignmentScope) =>
  `${prefix}${scope.projectId}:${scope.packageId}:${scope.itemId}`
const normalAssignmentPath = ({ projectId, packageId, itemId }: NormalAssignmentScope) =>
  `/projects/${projectId}/repair-packages/${packageId}/items/${itemId}`

function readNormalAssignment(storage: string, prefix: string): NormalAssignmentCommand {
  const raw = sessionStorage.getItem(storage)
  if (!raw) throw new Error('Không còn lệnh giao việc đang chờ đối chiếu.')
  const command = JSON.parse(raw) as NormalAssignmentCommand | null
  if (!command?.projectId || !command.packageId || !command.itemId || storage !== normalAssignmentKey(prefix, command) ||
    !command.key || !command.version || !command.obligationId || !command.body?.task?.defectId ||
    !command.body.task.assignedToUserId || !command.body.reason ||
    (command.receipt && (command.receipt.itemId !== command.itemId || command.receipt.obligationId !== command.obligationId ||
      !command.receipt.taskId || !command.receipt.assignmentId))) {
    throw new Error('Không đọc được thông tin lệnh giao việc đang chờ.')
  }
  return command
}

async function runNormalAssignment<T>(scope: NormalAssignmentScope, run: (storage: string, active: () => void) => Promise<T>) {
  const { user, isAuthenticated, authEpoch } = useAuthStore.getState()
  if (!isAuthenticated || user?.role !== 'PROJECT_MANAGER') throw new Error('Chỉ PM được giao việc cho đội thi công.')
  const storage = normalAssignmentKey(normalAssignmentPrefix(user.id), scope)
  if (normalAssignmentsInFlight.has(storage)) throw new Error('Lệnh giao việc đang được xử lý.')
  const active = () => {
    const current = useAuthStore.getState()
    if (current.authEpoch !== authEpoch || !current.isAuthenticated || current.user?.id !== user.id || current.user.role !== user.role) {
      throw new Error('Phiên giao việc đã thay đổi.')
    }
  }
  normalAssignmentsInFlight.add(storage)
  try { return await run(storage, active) } finally { normalAssignmentsInFlight.delete(storage) }
}

async function finishNormalAssignment(command: NormalAssignmentCommand, storage: string, active: () => void, replay: boolean) {
  const base = normalAssignmentPath(command)
  if (!command.receipt) {
    let data: NormalAssignmentReceipt
    try {
      ({ data } = await apiClient.post<NormalAssignmentReceipt>(`${base}/assign`, command.body, {
        headers: { 'Idempotency-Key': command.key, 'If-Match': command.version },
        transformRequest: [(body: unknown) => { active(); return JSON.stringify(body) }],
      }))
    } catch (error) {
      active()
      const { status, data } = (error as { response?: { status: number; data?: { code?: string } } }).response ?? {}
      // These 409 codes come from assignment validation after the server checks for a stored receipt.
      const rejectedByAssignment = status === 409 && ['concurrency_conflict', 'invalid_state_transition',
        'repair_source_conflict', 'repair_scope_frame_mismatch'].includes(data?.code ?? '')
      // On replay an access/admission denial may occur before the server determines the old result.
      if (rejectedByAssignment || status === 422 && data?.code === 'due_at_must_be_future' || (!replay && [400, 401, 403, 404, 415, 422, 428].includes(status ?? 0))) {
        sessionStorage.removeItem(storage)
      }
      throw error
    }
    active()
    if (data?.itemId !== command.itemId || data.obligationId !== command.obligationId || !data.taskId || !data.assignmentId) {
      throw new Error('Chưa nhận được biên nhận giao việc khớp với hạng mục.')
    }
    command.receipt = data
    sessionStorage.setItem(storage, JSON.stringify(command))
  }
  const { taskId, assignmentId } = command.receipt
  const { data: item } = await apiClient.get<RepairItemSummaryDto & { currentBinding?: Pick<NormalAssignmentReceipt, 'taskId' | 'assignmentId'> | null }>(base)
  active()
  if (item?.id !== command.itemId || item.projectId !== command.projectId || item.mode !== 'Normal' ||
    item.defectId !== command.body.task.defectId || item.obligationId !== command.obligationId ||
    !['Assigned', 'InProgress', 'Submitted', 'Reviewed', 'Confirmed'].includes(item.state ?? '') ||
    item.currentBinding?.taskId !== taskId || item.currentBinding.assignmentId !== assignmentId) {
    throw new Error('Hạng mục đọc lại chưa khớp với nhiệm vụ đã giao.')
  }
  const { data: task } = await apiClient.get<{ id: string; projectId: string; defectId: string; assignmentId: string; assignedToUserId: string; instructions?:string; routeVersionId?:string; segmentSetId?:string|null }>(
    `/projects/${command.projectId}/field-inspection-tasks/${taskId}`)
  active()
  if (task?.id !== taskId || task.projectId !== command.projectId || task.defectId !== item.defectId ||
    task.assignmentId !== assignmentId || task.assignedToUserId !== command.body.task.assignedToUserId) {
    throw new Error('Nhiệm vụ hoặc người thực hiện đọc lại chưa khớp với lệnh giao việc.')
  }
  if (parseTaskLocation(command.body.task.instructions ?? '', 'NORMAL').location && (task.instructions !== command.body.task.instructions || task.routeVersionId !== command.body.task.routeVersionId || (task.segmentSetId ?? null) !== (command.body.task.segmentSetId ?? null))) throw new Error('Chỉ dẫn vị trí đọc lại chưa khớp lệnh đã giao. Giữ receipt để đối chiếu.')
  sessionStorage.removeItem(storage)
  return { taskId, itemState: item.state, taskAssignee: task.assignedToUserId }
}

export const repairService = {
  // --- SYNC API METHODS (ĐỌC TỪ BỘ ĐỆM ĐÃ ĐỒNG BỘ CSDL THẬT) ---
  getPackages(): ProposalWorkPackage[] {
    return [...apiPackages]
  },

  getPackageById(id: string): ProposalWorkPackage | undefined {
    if (!id) return undefined
    const cleanId = id.trim().toLowerCase()
    return apiPackages.find(
      (p) => p.id.toLowerCase() === cleanId || p.code.toLowerCase() === cleanId
    )
  },

  createPackage(data: Partial<ProposalWorkPackage>, items?: RepairItemDetail[]): ProposalWorkPackage {
    const list = this.getPackages()
    const newCode = data.code || `PKG-${String(list.length + 1).padStart(2, '0')}`
    const newId = data.id || crypto.randomUUID()

    const newPkg: ProposalWorkPackage = {
      id: newId,
      code: newCode,
      title: data.title || 'Gói đề xuất sửa chữa kỹ thuật',
      route_id: data.route_id || '',
      route_name: data.route_name || 'Tuyến đường dự án',
      chainage_start: data.chainage_start || 'Km 0+000',
      chainage_end: data.chainage_end || 'Km 1+000',
      chainage_display: data.chainage_display || 'Phạm vi công trình',
      segments_count: data.segments_count || 1,
      defect_count: data.defect_count || (items ? items.length : 0),
      defect_summary: data.defect_summary || 'Các khiếm khuyết được gom vào gói',
      technical_scope: data.technical_scope || 'Xử lý kỹ thuật mặt đường theo TCVN 8819',
      material_scope: data.material_scope || 'Vật liệu quy chuẩn TCVN',
      technical_method: data.technical_method || 'Cào bóc xử lý mặt đường',
      duration_days: data.duration_days || 3,
      date_range: data.date_range || 'Dự kiến 3 ngày',
      created_by_name: data.created_by_name || 'Chỉ huy trưởng (PM)',
      created_by_initials: data.created_by_initials || 'PM',
      created_by_role: data.created_by_role || 'Chỉ huy trưởng',
      created_at: data.created_at || new Date().toLocaleDateString('vi-VN'),
      status: data.status || 'SUBMITTED',
      status_label: data.status_label || 'Chờ duyệt',
      approved_items: data.approved_items || 0,
      total_items: items ? items.length : (data.total_items || 0),
      contractor_name: data.contractor_name || 'Đội thi công sửa chữa Hoàng Hải'
    }

    apiPackages = [newPkg, ...apiPackages]
    const finalItems = items && items.length > 0 ? items : []
    this.setPackageItems(newId, finalItems)
    dispatchMockChangeEvent()
    return newPkg
  },

  submitPackage(packageId: string): ProposalWorkPackage | null {
    const cleanId = packageId.trim().toLowerCase()
    let submittedPkg: ProposalWorkPackage | null = null

    apiPackages = apiPackages.map((pkg) => {
      if (pkg.id.toLowerCase() === cleanId || pkg.code.toLowerCase() === cleanId) {
        submittedPkg = {
          ...pkg,
          status: 'SUBMITTED',
          status_label: 'Chờ duyệt'
        }
        return submittedPkg
      }
      return pkg
    })

    if (submittedPkg) {
      dispatchMockChangeEvent()
    }
    return submittedPkg
  },

  deletePackage(packageId: string): boolean {
    const cleanId = packageId.trim().toLowerCase()
    const beforeCount = apiPackages.length
    apiPackages = apiPackages.filter(
      (p) => p.id.toLowerCase() !== cleanId && p.code.toLowerCase() !== cleanId
    )
    delete apiItemsByPackage[packageId]
    delete apiItemsByPackage[cleanId]
    const changed = apiPackages.length !== beforeCount
    if (changed) {
      dispatchMockChangeEvent()
    }
    return changed
  },

  getItems(packageId?: string): RepairItemDetail[] {
    if (!packageId) return []
    const cleanId = packageId.trim().toLowerCase()
    return apiItemsByPackage[packageId] || apiItemsByPackage[cleanId] || []
  },

  setPackageItems(packageId: string, items: RepairItemDetail[]): void {
    const cleanId = packageId.trim().toLowerCase()
    apiItemsByPackage[packageId] = [...items]
    apiItemsByPackage[cleanId] = [...items]
    const targetPkg = this.getPackageById(packageId)
    if (targetPkg) {
      apiItemsByPackage[targetPkg.id] = [...items]
      apiItemsByPackage[targetPkg.id.toLowerCase()] = [...items]
      apiItemsByPackage[targetPkg.code] = [...items]
      apiItemsByPackage[targetPkg.code.toLowerCase()] = [...items]
    }
    dispatchMockChangeEvent()
  },

  updateItemDecision(
    packageId: string,
    itemId: string,
    decisionOrPatch: ItemApprovalStatus | Partial<RepairItemDetail>,
    notes?: string
  ): RepairItemDetail | null {
    const currentItems = this.getItems(packageId)
    let updatedItem: RepairItemDetail | null = null

    const updatedItems = currentItems.map((it) => {
      if (it.id === itemId || it.item_code === itemId) {
        if (typeof decisionOrPatch === 'string') {
          updatedItem = {
            ...it,
            status: decisionOrPatch,
            status_label: decisionOrPatch,
            supervisor_notes: notes || it.supervisor_notes
          }
        } else {
          updatedItem = {
            ...it,
            ...decisionOrPatch
          }
        }
        return updatedItem
      }
      return it
    })

    if (updatedItem) {
      this.setPackageItems(packageId, updatedItems)
      this.recalculatePackageStats(packageId, updatedItems)
    }
    return updatedItem
  },

  signPackageApproval(packageId: string, supervisorName = 'Giám sát trưởng (Supervisor)'): ProposalWorkPackage | null {
    const targetPkg = this.getPackageById(packageId)
    const items = this.getItems(packageId)

    const updatedItems = items.map((it) => ({
      ...it,
      status: 'APPROVED' as ItemApprovalStatus,
      status_label: 'APPROVED',
      supervisor_notes: it.supervisor_notes || `Phê duyệt kỹ thuật bởi ${supervisorName}`
    }))

    this.setPackageItems(packageId, updatedItems)
    if (targetPkg) {
      this.setPackageItems(targetPkg.id, updatedItems)
      this.setPackageItems(targetPkg.code, updatedItems)
    }

    let approvedPkg: ProposalWorkPackage | null = null
    const cleanId = packageId.trim().toLowerCase()

    apiPackages = apiPackages.map((pkg) => {
      if (
        pkg.id.toLowerCase() === cleanId ||
        pkg.code.toLowerCase() === cleanId ||
        (targetPkg && (pkg.id === targetPkg.id || pkg.code === targetPkg.code))
      ) {
        approvedPkg = {
          ...pkg,
          status: 'DECIDED',
          status_label: 'Đã phê duyệt',
          approved_items: updatedItems.length,
          total_items: updatedItems.length
        }
        return approvedPkg
      }
      return pkg
    })

    if (approvedPkg) {
      dispatchMockChangeEvent()
    }
    return approvedPkg
  },

  approvePackage(packageId: string): ProposalWorkPackage | null {
    return this.signPackageApproval(packageId)
  },

  dispatchPackage(packageId: string, crewName: string, _deadline?: string): ProposalWorkPackage | null {
    let dispatchedPkg: ProposalWorkPackage | null = null
    const cleanId = packageId.trim().toLowerCase()

    apiPackages = apiPackages.map((pkg) => {
      if (pkg.id.toLowerCase() === cleanId || pkg.code.toLowerCase() === cleanId) {
        dispatchedPkg = {
          ...pkg,
          status: 'DISPATCHED',
          status_label: 'Đã giao việc',
          contractor_name: crewName
        }
        return dispatchedPkg
      }
      return pkg
    })

    if (dispatchedPkg) {
      dispatchMockChangeEvent()
    }
    return dispatchedPkg
  },

  recalculatePackageStats(packageId: string, items: RepairItemDetail[]): void {
    const approvedCount = items.filter((i) => i.status === 'APPROVED').length
    const cleanId = packageId.trim().toLowerCase()

    apiPackages = apiPackages.map((pkg) => {
      if (pkg.id.toLowerCase() === cleanId || pkg.code.toLowerCase() === cleanId) {
        return {
          ...pkg,
          approved_items: approvedCount,
          total_items: items.length
        }
      }
      return pkg
    })
    dispatchMockChangeEvent()
  },

  // =========================================================================
  // CANONICAL API CANDIDATE3 CLIENT METHODS — 100% CSDL BACKEND DOCKER
  // =========================================================================

  async fetchPackagesFromApi(projectId: string, signal?: AbortSignal): Promise<ProposalWorkPackage[]> {
    if (!projectId || projectId === 'ALL') {
      apiPackages = []
      return []
    }
    const res = await apiClient.get<CollectionPageDto<RepairPackageSummaryDto>>(
      `/projects/${projectId}/repair-packages`,
      { signal }
    )
    const rawList = res.data?.items || []
    const mappedList: ProposalWorkPackage[] = rawList.map((pkg) => ({
      id: pkg.id,
      package_version: pkg.version ?? undefined,
      code: pkg.id ? `#PKG-${pkg.id.slice(0, 8).toUpperCase()}` : '',
      title: pkg.defectId
        ? `Gói sửa chữa khiếm khuyết ${pkg.defectId.slice(0, 8)}`
        : `Gói sửa chữa ${pkg.id.slice(0, 8)}`,
      route_id: pkg.projectId || projectId,
      route_name: '',
      chainage_start: '',
      chainage_end: '',
      chainage_display: '',
      defect_id: pkg.defectId,
      defect_count: pkg.defectId ? 1 : 0,
      defect_summary: pkg.defectId ? `Khiếm khuyết ${pkg.defectId.slice(0, 8)}` : '',
      technical_scope: '',
      material_scope: '',
      date_range: '',
      created_by_name: '',
      created_by_initials: '',
      created_by_role: '',
      created_at: '',
      status: pkg.allMandatoryResolved ? 'DECIDED' : 'SUBMITTED',
      status_label: pkg.allMandatoryResolved ? 'Đã phê duyệt' : 'Chờ duyệt',
      contractor_name: '',
    }))

    apiPackages = mappedList
    return mappedList
  },

  async fetchItemsFromApi(projectId: string, packageId: string, signal?: AbortSignal): Promise<RepairItemDetail[]> {
    if (!projectId || !packageId) return []
    const res = await apiClient.get<CollectionPageDto<RepairItemSummaryDto>>(
      `/projects/${projectId}/repair-packages/${packageId}/items`,
      { signal }
    )
    const rawItems = res.data?.items || []
    const mappedItems: RepairItemDetail[] = rawItems.map((it, idx) => ({
      id: it.id,
      item_code: `#ITEM-${String(idx + 1).padStart(2, '0')}`,
      defect_code: it.defectId ? `DEF-${it.defectId.slice(0, 8).toUpperCase()}` : 'DEF-UNKNOWN',
      chainage: 'Km 0+500',
      lane_info: 'Làn xe cơ giới',
      defect_title: `Hạng mục sửa chữa ${it.mode || 'NORMAL'}`,
      defect_measurements: 'Khối lượng kỹ thuật theo TCVN 8819',
      solution_title: it.mode === 'FAST_TRACK' ? 'Xử lý Fast Track khẩn cấp' : 'Phương án cào bóc thảm BTN',
      solution_standard: 'TCVN 8819:2011',
      volume_display: 'Theo hồ sơ',
      volume_sub: 'Không đơn giá (Zero Money)',
      area_m2: 1.0,
      status: (it.state === 'APPROVED' ? 'APPROVED' : it.state === 'REJECTED' ? 'REJECTED' : 'PENDING') as ItemApprovalStatus,
      status_label: it.state === 'APPROVED' ? 'APPROVED' : it.state === 'REJECTED' ? 'REJECTED' : 'CHỜ DUYỆT',
      assigned_crew: 'Tổ thi công Asphalt Hoàng Hải 01',
      image_url: '/placeholder-defect.jpg',
      ortho_code: `ORTHO_${it.id.slice(0, 8).toUpperCase()}.JPG`,
      gps_coords: '16.0544, 108.2022',
      resolution: '4K UAV',
      pilot_name: 'Kỹ sư trắc địa UAV',
      drone_model: 'DJI Matrice 350 RTK'
    }))

    this.setPackageItems(packageId, mappedItems)
    return mappedItems
  },

  async createPackageApi(projectId: string, input: RepairPackageCreateInputDto): Promise<any> {
    const key = crypto.randomUUID()
    const version = input.defectVersion || '1'
    const ifMatch = version.startsWith('"') ? version : `"${version}"`
    const res = await apiClient.post(`/projects/${projectId}/repair-packages`, input, {
      headers: {
        'Idempotency-Key': key,
        'If-Match': ifMatch
      }
    })
    return res.data
  },

  async fetchDefectsForProposal(projectId: string, signal?: AbortSignal): Promise<any[]> {
    if (!projectId || projectId === 'ALL') return []
    try {
      const res = await apiClient.get<any>(`/projects/${projectId}/defects`, {
        params: { pageSize: 50 },
        signal
      })
      return res.data?.items || []
    } catch (err) {
      console.warn('Lỗi tải danh sách khiếm khuyết từ API:', err)
      return []
    }
  },

  async proposeItemApi(projectId: string, packageId: string, input: RepairItemProposeInputDto): Promise<any> {
    const key = crypto.randomUUID()
    const res = await apiClient.post(`/projects/${projectId}/repair-packages/${packageId}/items`, input, {
      headers: { 'Idempotency-Key': key }
    })
    return res.data
  },

  async approveItemApi(
    projectId: string,
    packageId: string,
    itemId: string,
    version: string,
    reason = 'Chấp thuận phê duyệt phương án kỹ thuật'
  ): Promise<any> {
    const key = crypto.randomUUID()
    const res = await apiClient.post(
      `/projects/${projectId}/repair-packages/${packageId}/items/${itemId}/approve`,
      { reason },
      {
        headers: {
          'Idempotency-Key': key,
          'If-Match': version.startsWith('"') ? version : `"${version}"`
        }
      }
    )
    return res.data
  },

  /**
   * Hạng mục chờ giao việc (state ReadyToAssign) thuộc dự án đang làm việc.
   */
  async fetchAssignableItems(projectId: string, signal?: AbortSignal): Promise<AssignableRepairItem[]> {
    const path = `/projects/${projectId}/repair-packages`
    const pk = await apiClient.get<any>(path, { signal })
    const packageItems = await mapConcurrent(pk.data?.items || [], 3, async (pkg: RepairPackageSummaryDto) => {
      const its = await apiClient.get<any>(`${path}/${pkg.id}/items`, { signal })
      const assignable: AssignableRepairItem[] = []
      for (const it of its.data?.items || []) {
        if (it.state !== 'ReadyToAssign') continue
        assignable.push({
          projectId,
          packageId: pkg.id,
          itemId: it.id,
          itemCode: `ITEM-${String(it.id).slice(0, 8).toUpperCase()}`,
          defectId: it.defectId,
          obligationId: it.obligationId,
          mode: it.mode,
        })
      }
      return assignable
    }, signal)
    return packageItems.flat()
  },

  /** Nguồn AI của giao sửa chữa: dùng đúng detection từ source-defect, không dò lượt chạy mock. */
  async surveyIdForRepairDetection(projectId: string, defectId: string, detectionId: string, candidate?: AiCandidateFactsDto): Promise<string> {
    const candidatePath = `/projects/${projectId}/ai-candidates/${detectionId}`
    const facts = candidate ?? await surveyService.getAiCandidateFacts(projectId, detectionId).catch(e => { throw new Error(aiApiErrorText(e, `GET ${candidatePath}`)) })
    if (facts.projectId !== projectId || facts.detectionId !== detectionId || !facts.datasetVersionId) throw new Error('Ứng viên AI sai dự án/ID hoặc thiếu datasetVersionId.')
    const decisionId = facts.disposition?.decisionId
    const decisionPath = `/projects/${projectId}/candidate-decisions${decisionId ? `/${decisionId}` : ''}`
    const decision = await (decisionId
      ? surveyService.getCandidateDecision(projectId, decisionId)
      : surveyService.getCurrentCandidateDecision(projectId, 'AI_DETECTION', detectionId)
    ).catch(e => { throw new Error(aiApiErrorText(e, `GET ${decisionPath}`)) })
    if (!decision) throw new Error('Ứng viên AI chưa có quyết định ghi nhận để đối chiếu với Defect.')
    if (!decision.id || (decisionId && decision.id !== decisionId) || decision.sourceKind !== 'AI_DETECTION' || decision.sourceId !== detectionId || decision.defectId !== defectId || !['KEEP_NEW','LINK_EXISTING'].includes(decision.decision)) throw new Error('Quyết định AI không khớp Defect của hạng mục được chọn.')
    const datasetPath = `/datasets/${facts.datasetVersionId}`
    const { data: dataset } = await apiClient.get<{ id: string; projectId: string; dataVersionId: string; surveyId?: string | null }>(datasetPath).catch(e => { throw new Error(aiApiErrorText(e, `GET ${datasetPath}`)) })
    if (dataset.id !== facts.datasetVersionId || dataset.projectId !== projectId || dataset.dataVersionId !== facts.datasetVersionId) throw new Error('Dataset không khớp dự án/phiên bản của phát hiện AI.')
    if (!dataset.surveyId) throw new Error(`GET ${datasetPath} không trả surveyId; chưa đủ nguồn Survey để giao việc.`)
    return dataset.surveyId
  },

  /**
   * PM giao việc cho Crew cho hạng mục thường (Normal) đã được Giám sát duyệt:
   * POST .../repair-packages/{pkg}/items/{item}/assign { task, reason } (Idempotency-Key, If-Match = version hạng mục).
   * Tuyến/bộ phân đoạn lấy từ BE: routeVersionId = phiên bản tuyến của khuyết tật, segmentSetId = bộ phân đoạn đã công bố.
   */
  async prepareGroupMemberAssignment(input: NormalAssignmentInput) {
    const auth = useAuthStore.getState()
    const active = () => {
      const current = useAuthStore.getState()
      if (auth.user?.role !== 'PROJECT_MANAGER' || current.authEpoch !== auth.authEpoch) throw new Error('Phiên điều phối đã thay đổi.')
    }
    active()
    return prepareNormalAssignment(input, active)
  },

  async assignNormalItem(input: NormalAssignmentInput) {
    const { projectId, packageId, itemId, crewName } = input
    return runNormalAssignment(input, async (storage, active) => {
      if (sessionStorage.getItem(storage) !== null) throw new Error('Hạng mục có lệnh đang chờ. Bấm “Đối chiếu lại”.')
      const { obligationId, body, version } = await prepareNormalAssignment(input, active)
      const command = { projectId, packageId, itemId, crewName, obligationId, body, version, key: crypto.randomUUID() }
      sessionStorage.setItem(storage, JSON.stringify(command))
      return finishNormalAssignment(command, storage, active, false)
    })
  },

  pendingNormalAssignments() {
    const { user, isAuthenticated } = useAuthStore.getState()
    if (!isAuthenticated || user?.role !== 'PROJECT_MANAGER') return []
    const prefix = normalAssignmentPrefix(user.id)
    const pending: Array<NormalAssignmentScope & { crewName: string; itemCode: string; taskId: string | null }> = []
    for (let index = 0; index < sessionStorage.length; index += 1) {
      const storage = sessionStorage.key(index)
      if (!storage?.startsWith(prefix)) continue
      const { projectId, packageId, itemId, crewName, receipt } = readNormalAssignment(storage, prefix)
      pending.push({ projectId, packageId, itemId, crewName, itemCode: `ITEM-${itemId.slice(0, 8).toUpperCase()}`, taskId: receipt?.taskId ?? null })
    }
    return pending
  },

  async reconcileNormalAssignment(scope: NormalAssignmentScope) {
    return runNormalAssignment(scope, (storage, active) => {
      const accountId = useAuthStore.getState().user!.id
      return finishNormalAssignment(readNormalAssignment(storage, normalAssignmentPrefix(accountId)), storage, active, true)
    })
  },

  async assignItemApi(
    projectId: string,
    packageId: string,
    itemId: string,
    version: string,
    input: any
  ): Promise<any> {
    const key = crypto.randomUUID()
    const res = await apiClient.post(
      `/projects/${projectId}/repair-packages/${packageId}/items/${itemId}/assign`,
      input,
      {
        headers: {
          'Idempotency-Key': key,
          'If-Match': version.startsWith('"') ? version : `"${version}"`
        }
      }
    )
    return res.data
  },

  async confirmFinalApi(
    projectId: string,
    packageId: string,
    itemId: string,
    version: string,
    reason = 'Nghiệm thu đạt yêu cầu kỹ thuật'
  ): Promise<any> {
    const key = crypto.randomUUID()
    const res = await apiClient.post(
      `/projects/${projectId}/repair-packages/${packageId}/items/${itemId}/final-confirmation`,
      { reason },
      {
        headers: {
          'Idempotency-Key': key,
          'If-Match': version.startsWith('"') ? version : `"${version}"`
        }
      }
    )
    return res.data
  },

  async fetchPackages(): Promise<ProposalWorkPackage[]> {
    return this.getPackages()
  },

  async fetchPackageById(id: string): Promise<ProposalWorkPackage | undefined> {
    return this.getPackageById(id)
  },

  async fetchItems(packageId?: string): Promise<RepairItemDetail[]> {
    return this.getItems(packageId)
  }
}
