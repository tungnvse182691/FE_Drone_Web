import { apiClient } from '../client'
import { verifiedVersionEtag } from '../versionEtag'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { intentJournal } from './offlineCoordinationService'

export const droneStatusLabels = {
  ACTIVE: 'Đang hoạt động',
  MAINTENANCE: 'Đang bảo trì',
  RETIRED: 'Ngừng sử dụng',
}
export type DroneStatus = keyof typeof droneStatusLabels
export type DroneRegistrySort = 'serialNoAsc' | 'serialNoDesc' | 'modelAsc' | 'modelDesc'

export interface DroneRegistryRow {
  id: string
  serialNo: string
  model: string | null
  status: DroneStatus
  checklistVersion: string | null
  version: string
}

interface DronePage {
  items: DroneRegistryRow[]
  nextCursor: string | null
}

export interface DroneDetail {
  drone: DroneRegistryRow
  etag: string | null
}

export interface DroneFields {
  model: string
  checklistVersion: string
  status: DroneStatus
  reason: string
}

type CreateBody = Omit<DroneFields, 'model' | 'checklistVersion'> & {
  serialNo: string
  model: string | null
  checklistVersion: string | null
}
type PatchBody = Pick<CreateBody, 'reason'> & Partial<Pick<CreateBody, 'model' | 'checklistVersion' | 'status'>>
type DroneCommand = { method: 'POST'; body: CreateBody } |
  { method: 'PATCH'; id: string; body: PatchBody; etag: string }
type PendingDroneCommand = DroneCommand & {
  key: string
  uncertain?: boolean
  receipt?: { id: string; strongEtag: boolean }
}

const etagPattern = /^"[a-f0-9]{64}"$/
const versionPattern = /^[a-f0-9]{64}$/
const printableAscii = /^[ -~]*$/
const running = new Set<string>()
const optionalText = (text: string) => text.trim() || null

export const droneEtagError = 'Chưa xác minh được phiên bản thiết bị. Vui lòng đọc lại chi tiết trước khi chỉnh sửa.'

class DroneInputError extends Error {}

function supervisorSession() {
  const { user, isAuthenticated, authEpoch } = useAuthStore.getState()
  if (!isAuthenticated || user?.role !== RoleCode.SUPERVISOR || user.must_change_password) {
    throw new Error('Chỉ Giám sát có phiên hợp lệ được quản lý thiết bị Drone.')
  }
  return { storage: `rg_drone_registry:${user.id}`, authEpoch }
}

function isDrone(row: DroneRegistryRow | undefined): row is DroneRegistryRow {
  return !!row && typeof row.id === 'string' && !!row.id && typeof row.serialNo === 'string' &&
    (row.model === null || typeof row.model === 'string') &&
    (row.checklistVersion === null || typeof row.checklistVersion === 'string') &&
    Object.prototype.hasOwnProperty.call(droneStatusLabels, row.status) &&
    typeof row.version === 'string' && versionPattern.test(row.version)
}

function droneVersionEtag(header: unknown, version: string): string | null {
  const etag = verifiedVersionEtag(header, version)
  return etag && etagPattern.test(etag) ? etag : null
}

function validatedFields(fields: DroneFields) {
  const reason = fields.reason.trim()
  if (!reason || reason.length > 1000) throw new DroneInputError('Nhập lý do từ 1 đến 1.000 ký tự.')
  if (!Object.prototype.hasOwnProperty.call(droneStatusLabels, fields.status)) throw new DroneInputError('Chọn trạng thái Drone hợp lệ.')
  return { model: optionalText(fields.model), checklistVersion: optionalText(fields.checklistVersion), status: fields.status, reason }
}

function validateMetadata(body: PatchBody) {
  if (body.model && body.model.length > 120) throw new DroneInputError('Model tối đa 120 ký tự.')
  if (body.checklistVersion && (body.checklistVersion.length > 50 || !printableAscii.test(body.checklistVersion))) {
    throw new DroneInputError('Phiên bản checklist chỉ dùng ký tự ASCII in được, tối đa 50 ký tự.')
  }
}

type DroneProblem = {
  response?: {
    status?: number
    data?: { code?: string; correlationId?: string; detail?: string }
    headers?: Record<string, unknown>
  }
  message?: string
}
export const droneErrorCode = (error: unknown) => (error as DroneProblem | undefined)?.response?.data?.code

const errorMessages = new Map([
  ['validation_error', 'Thông tin thiết bị không hợp lệ. Vui lòng kiểm tra lại.'],
  ['auth_unauthorized', 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'],
  ['access_forbidden', 'Bạn không có quyền quản lý thiết bị Drone.'],
  ['csrf_failed', 'Phiên làm việc không còn hợp lệ. Vui lòng đăng nhập lại.'],
  ['not_found', 'Không tìm thấy thiết bị Drone.'],
  ['drone_serial_conflict', 'Serial thiết bị đã tồn tại.'],
  ['concurrency_conflict', 'Thông tin thiết bị đã thay đổi. Vui lòng kiểm tra lại.'],
  ['idempotency_key_reused', 'Yêu cầu đang chờ không khớp. Vui lòng kiểm tra lại.'],
  ['precondition_required', 'Không thể xác minh yêu cầu lưu. Vui lòng đọc lại thông tin thiết bị.'],
])

export function droneError(error: unknown, fallback = 'Không thể lưu thiết bị. Vui lòng thử lại.') {
  if (error instanceof DroneInputError) return error.message
  return errorMessages.get(droneErrorCode(error) ?? '') ?? fallback
}

export function logDroneError(operation: string, error: unknown) {
  const problem = error as DroneProblem | null | undefined
  const response = problem?.response
  console.error(`[Drone registry] ${operation}`, {
    status: response?.status,
    code: response?.data?.code,
    correlationId: response?.data?.correlationId ?? response?.headers?.['x-correlation-id'],
    detail: response?.data?.detail,
    message: problem?.message,
  })
}

async function readDetail(id: string, signal?: AbortSignal): Promise<DroneDetail> {
  supervisorSession()
  const { data, headers } = await apiClient.get<DroneRegistryRow>(`/drones/${encodeURIComponent(id)}`, {
    signal,
    adapter: 'fetch',
    fetchOptions: { cache: 'no-store' },
  })
  if (!isDrone(data) || data.id !== id) throw new Error('Chi tiết Drone không khớp thiết bị đã chọn hoặc sai cấu trúc.')
  return { drone: data, etag: droneVersionEtag(headers.etag, data.version) }
}

async function submit(command?: DroneCommand) {
  const { storage, authEpoch } = supervisorSession()
  const checkSession = () => {
    const current = supervisorSession()
    if (current.authEpoch !== authEpoch || current.storage !== storage) throw new Error('Phiên Giám sát đã thay đổi.')
  }
  if (running.has(storage)) throw new Error('Đang xử lý yêu cầu Drone.')
  let held = intentJournal.get<PendingDroneCommand>(storage)
  if (held && command) throw new Error('Hãy đối chiếu yêu cầu Drone đang chờ trước khi gửi yêu cầu mới.')
  if (!held && !command) throw new Error('Không có yêu cầu Drone đang chờ.')
  if (command) {
    held = { ...command, key: crypto.randomUUID() }
    intentJournal.set(storage, held)
  }
  if (!held) throw new Error('Thiếu yêu cầu Drone.')
  running.add(storage)
  try {
    if (!held.receipt) {
      try {
        const headers = { 'Idempotency-Key': held.key }
        const response = held.method === 'POST'
          ? await apiClient.post<DroneRegistryRow>('/drones', held.body, { headers })
          : await apiClient.patch<DroneRegistryRow>(`/drones/${encodeURIComponent(held.id)}`, held.body, {
            headers: { ...headers, 'If-Match': held.etag },
          })
        if (!isDrone(response.data) || (held.method === 'POST'
          ? ![200, 201].includes(response.status)
          : response.status !== 200 || response.data.id !== held.id)) {
          throw new Error('Biên nhận Drone sai cấu trúc. Yêu cầu đã được giữ để đối chiếu.')
        }
        held.receipt = { id: response.data.id, strongEtag: !!droneVersionEtag(response.headers.etag, response.data.version) }
        intentJournal.set(storage, held)
      } catch (error) {
        const status = (error as DroneProblem | undefined)?.response?.status
        const code = droneErrorCode(error)
        if (!status || status >= 500 || status === 408 || status === 429) {
          held.uncertain = true
          intentJournal.set(storage, held)
        } else if (code === 'concurrency_conflict' || code === 'drone_serial_conflict' || code === 'not_found' ||
          (!held.uncertain && code !== 'idempotency_key_reused')) {
          intentJournal.clear(storage)
        }
        throw error
      }
    }
    checkSession()
    const detail = await readDetail(held.receipt.id)
    checkSession()
    intentJournal.clear(storage)
    return { detail, strongWriteEtag: held.receipt.strongEtag }
  } finally {
    running.delete(storage)
  }
}

export const droneRegistryService = {
  async list(status?: DroneStatus, cursor?: string, signal?: AbortSignal,
    filters: { search?: string; sort?: DroneRegistrySort } = {},
  ): Promise<DronePage> {
    const session = supervisorSession()
    const search = filters.search?.trim()
    const { data } = await apiClient.get<DronePage>('/drones', {
      params: {
        ...(status ? { status } : {}),
        ...(cursor !== undefined ? { cursor } : {}),
        ...(search ? { search } : {}),
        ...(filters.sort ? { sort: filters.sort } : {}),
        limit: 25,
      },
      signal,
    })
    signal?.throwIfAborted()
    const current = supervisorSession()
    if (current.authEpoch !== session.authEpoch || current.storage !== session.storage) {
      throw new Error('Phiên Giám sát đã thay đổi.')
    }
    if (!Array.isArray(data?.items) || !data.items.every(isDrone) ||
      (data.nextCursor !== null && (typeof data.nextCursor !== 'string' || !data.nextCursor))) {
      throw new Error('Danh sách thiết bị Drone sai cấu trúc.')
    }
    return data
  },
  detail: readDetail,
  pending() {
    return intentJournal.get<PendingDroneCommand>(supervisorSession().storage)
  },
  async create(fields: DroneFields & { serialNo: string }) {
    const serialNo = fields.serialNo.trim()
    if (!serialNo || serialNo.length > 120 || !printableAscii.test(serialNo)) {
      throw new DroneInputError('Serial Drone phải có từ 1 đến 120 ký tự ASCII in được.')
    }
    const body = { serialNo, ...validatedFields(fields) }
    validateMetadata(body)
    return submit({ method: 'POST', body })
  },
  async update({ drone, etag }: DroneDetail, fields: DroneFields) {
    if (!etag || droneVersionEtag(etag, drone.version) !== etag) throw new DroneInputError(droneEtagError)
    const { model, checklistVersion, status, reason } = validatedFields(fields)
    const body: PatchBody = { reason }
    if (model !== optionalText(drone.model ?? '')) body.model = model
    if (checklistVersion !== optionalText(drone.checklistVersion ?? '')) body.checklistVersion = checklistVersion
    if (status !== drone.status) body.status = status
    if (Object.keys(body).length === 1) throw new DroneInputError('Thay đổi ít nhất một trường trước khi lưu.')
    validateMetadata(body)
    return submit({ method: 'PATCH', id: drone.id, etag, body })
  },
  resume: () => submit(),
}
