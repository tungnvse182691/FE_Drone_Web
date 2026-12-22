import { apiClient } from '../client'
import { useAuthStore } from '../../store/authStore'

interface Command { method?: 'POST'|'PUT'; path: string; body: unknown; etag?: string; key: string; uncertain?: boolean; receipt?: any; reconciled?: boolean }
const running = new Set<string>()
export function fastTrackIdentity() {
  const s = useAuthStore.getState()
  if (!s.user || !s.isAuthenticated) throw new Error('Chưa đăng nhập.')
  return `${s.user.id}:${s.user.role}`
}
export function fastTrackStorage(project: string, operation: string) {
  return `rg_fasttrack:${fastTrackIdentity()}:${project}:${operation}`
}
export function fastTrackPending(project: string, operation: string): Command | null {
  const value = localStorage.getItem(fastTrackStorage(project, operation))
  return value ? JSON.parse(value) : null
}
// Exact command identity survives reload and ambiguous transport outcomes. No credentials are stored.
export async function fastTrackCommand<T>(project: string, operation: string, path: string, body: unknown,
  preflight: () => Promise<string | undefined>, readback: (receipt: any) => Promise<T>, method:'POST'|'PUT'='POST', freshSignal?: AbortSignal): Promise<T> {
  const storage = fastTrackStorage(project, operation), epoch = useAuthStore.getState().authEpoch
  const active = () => { if (epoch !== useAuthStore.getState().authEpoch || storage !== fastTrackStorage(project, operation)) throw new Error('Phiên Fast Track đã thay đổi.') }
  if (useAuthStore.getState().user?.role !== (operation === 'coverage' ? 'SUPERVISOR' : 'PROJECT_MANAGER')) throw new Error('Không có quyền thực hiện thao tác này.')
  if (running.has(storage)) throw new Error('Thao tác đang xử lý.')
  running.add(storage)
  let held = fastTrackPending(project, operation)
  const signal = held ? undefined : freshSignal
  const save = () => localStorage.setItem(storage, JSON.stringify(held))
  const reconcile = async (command: Command) => {
    const result = await readback(command.receipt)
    active()
    if (operation.startsWith('assign:')) {
      command.reconciled = true
      save()
    } else if (!/^(package:|propose:|policy-create($|:)|policy-update:|policy-publish:|policy-revoke:)/.test(operation)) {
      localStorage.removeItem(storage)
    }
    return result
  }
  try {
    // A receipt always reconciles by GET, regardless of edits made after reload.
    if (held?.receipt) {
      return await reconcile(held)
    }
    if (held && ((held.method || 'POST')!==method || held.path !== path || JSON.stringify(held.body) !== JSON.stringify(body))) throw new Error('Có yêu cầu chưa rõ kết quả. Giữ nguyên nội dung cũ để đối chiếu, không tạo yêu cầu mới.')
    if (!held) {
      const etag = await preflight(); active(); signal?.throwIfAborted()
      held = {...(method==='PUT'?{method}:{}),path, body: JSON.parse(JSON.stringify(body)), etag, key: crypto.randomUUID()}; save()
    }
    let dispatched = false
    try {
      const response = await (method==='PUT' ? apiClient.put : apiClient.post)(held.path, held.body, {
        headers: {'Idempotency-Key': held.key, ...(held.etag ? {'If-Match': held.etag} : {})},
        transformRequest: [(data: unknown) => {
          active()
          signal?.throwIfAborted()
          const serialized = JSON.stringify(data)
          dispatched = true
          return serialized
        }],
      })
      // Save receipt even if the actor changes while receiving the response; never POST it again.
      held.receipt = response.data; save()
    } catch (error: any) {
      const status = error.response?.status
      if (signal?.aborted && !dispatched) localStorage.removeItem(storage)
      else if (!status || status >= 500 || status === 408 || status === 429) {held.uncertain = true; save()}
      else if (!held.uncertain || operation.startsWith('assign:') && status === 422 && error.response?.data?.code === 'due_at_must_be_future') localStorage.removeItem(storage)
      throw error
    }
    active()
    return await reconcile(held)
  } finally { running.delete(storage) }
}
