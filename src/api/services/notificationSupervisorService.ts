import { apiClient } from '../client'
import { verifiedVersionEtag } from '../versionEtag'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'

export interface NotificationSupervisor {
  assignmentId: string
  supervisorId: string
  status: string
  assignedAt: string
  revokedAt?: string | null
  version: string
}

export type NotificationScope = { projectId: string; packageId: string; itemId: string }

type Command = {
  method: 'PUT' | 'DELETE'
  path: string
  body?: { supervisorId: string }
  key: string
  ifMatch: string
  assignmentId: string
  receipt?: { assignmentId: string; etag: string }
}

const guid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const etag = /^"[A-Za-z0-9+/]{11}="$/
const quote = (value: string) => value.startsWith('"') ? value : '"' + value + '"'
const path = ({ projectId, packageId, itemId }: NotificationScope) =>
  '/projects/' + projectId + '/repair-packages/' + packageId + '/items/' + itemId + '/notification-supervisor'
const busy = new Set<string>()

function session() {
  const { user, authEpoch } = useAuthStore.getState()
  if (!user || user.role !== RoleCode.PROJECT_MANAGER) throw new Error('Cần phiên Chỉ huy trưởng.')
  return { userId: user.id, epoch: authEpoch }
}

function assertSession(expected: ReturnType<typeof session>) {
  const current = session()
  if (current.userId !== expected.userId || current.epoch !== expected.epoch) throw new Error('Phiên làm việc đã thay đổi.')
}

const journalKey = (owner: string, scope: NotificationScope) => 'rg_notification_supervisor:' + owner + ':' + path(scope)

function validateRead(data: NotificationSupervisor, version: unknown) {
  if (!data?.assignmentId || !data.supervisorId || !data.version || !etag.test(quote(data.version)) || !verifiedVersionEtag(version, quote(data.version).slice(1, -1))) {
    throw new Error('Chưa xác minh được phiên bản chỉ định.')
  }
  return data
}

export const notificationSupervisorService = {
  async read(scope: NotificationScope, signal?: AbortSignal) {
    const owner = session()
    const { data, headers } = await apiClient.get<NotificationSupervisor>(path(scope), { signal })
    assertSession(owner)
    return validateRead(data, headers.etag)
  },

  pending(scope: NotificationScope): Command | null {
    const raw = sessionStorage.getItem(journalKey(session().userId, scope))
    if (!raw) return null
    const command = JSON.parse(raw) as Command
    if (command.path !== path(scope) || !guid.test(command.key) || !guid.test(command.assignmentId) || !etag.test(command.ifMatch) ||
      (command.method !== 'PUT' && command.method !== 'DELETE') ||
      (command.method === 'PUT' ? !guid.test(command.body?.supervisorId ?? '') : command.body !== undefined) ||
      (command.receipt && (!guid.test(command.receipt.assignmentId) || !etag.test(command.receipt.etag)))) {
      throw new Error('Chưa xác minh được yêu cầu đã lưu.')
    }
    return command
  },

  async run(scope: NotificationScope, intent?: { current: NotificationSupervisor; supervisorId?: string }) {
    const owner = session()
    const key = journalKey(owner.userId, scope)
    if (busy.has(key)) throw new Error('Yêu cầu đang được xử lý.')
    busy.add(key)
    try {
      let command = this.pending(scope)
      if (command && intent) throw new Error('Cần đối soát yêu cầu đang chờ.')
      if (!command) {
        if (!intent) throw new Error('Chưa có yêu cầu đang chờ.')
        const supervisorId = intent.supervisorId?.trim()
        if (supervisorId !== undefined && !guid.test(supervisorId)) throw new Error('Mã Giám sát không hợp lệ.')
        command = {
          method: supervisorId === undefined ? 'DELETE' : 'PUT',
          path: path(scope), key: crypto.randomUUID(), ifMatch: quote(intent.current.version),
          assignmentId: intent.current.assignmentId,
          ...(supervisorId === undefined ? {} : { body: { supervisorId } }),
        }
        sessionStorage.setItem(key, JSON.stringify(command))
      }
      if (!command.receipt) {
        const response = await apiClient.request<NotificationSupervisor>({
          method: command.method, url: command.path, data: command.body,
          headers: { 'Idempotency-Key': command.key, 'If-Match': command.ifMatch },
          transformRequest: [(body: unknown) => {
            assertSession(owner)
            return body === undefined ? undefined : JSON.stringify(body)
          }],
        })
        const version = response.headers.etag
        if (command.method === 'PUT') {
          const result = validateRead(response.data, version)
          if (result.supervisorId.toLowerCase() !== command.body!.supervisorId.toLowerCase() || result.revokedAt) {
            throw new Error('Chưa xác minh được kết quả chỉ định.')
          }
          command.receipt = { assignmentId: result.assignmentId, etag: quote(result.version) }
        } else {
          const receiptTag = typeof version === 'string' ? /^(?:W\/)?("[A-Za-z0-9+/]{11}=")$/.exec(version)?.[1] : undefined
          if (response.status !== 204 || !receiptTag) {
            throw new Error('Chưa xác minh được kết quả thu hồi.')
          }
          command.receipt = { assignmentId: command.assignmentId, etag: receiptTag }
        }
        // Store the reply for the original owner even if the view changed while it was in flight.
        sessionStorage.setItem(key, JSON.stringify(command))
      }
      assertSession(owner)
      const current = await this.read(scope)
      if (current.assignmentId !== command.receipt.assignmentId || quote(current.version) !== command.receipt.etag ||
        (command.method === 'DELETE' ? !current.revokedAt : !!current.revokedAt ||
          current.supervisorId.toLowerCase() !== command.body!.supervisorId.toLowerCase())) {
        throw new Error('Kết quả hiện tại chưa khớp yêu cầu đã gửi.')
      }
      sessionStorage.removeItem(key)
      return current
    } finally {
      busy.delete(key)
    }
  },
}
