import { isAxiosError } from 'axios'
import { apiClient } from '../../api/client'
import { personnelService, type UpdateUserPayload } from '../../api/services/personnelService'
import { personnelSnapshot } from '../../api/services/personnelScreen'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'

export type AccountSnapshot = Awaited<ReturnType<typeof personnelSnapshot>>
export type AccountChange =
  | { kind: 'account'; payload: UpdateUserPayload }
  | { kind: 'phone'; phone: string }
  | { kind: 'password'; password: string; reason: string }

type Intent = { id: string; etag: string; key: string; change: AccountChange; accepted: boolean; uncertain: boolean; busy: boolean }
let pending: Intent | undefined
useAuthStore.subscribe((current, previous) => {
  if (current.authEpoch !== previous.authEpoch || current.user?.id !== previous.user?.id ||
      current.user?.role !== previous.user?.role || !current.isAuthenticated) pending = undefined
})

export function pendingAccountAdmin() {
  return pending && { id: pending.id, accepted: pending.accepted }
}

export async function saveAccountAdmin(snapshot: AccountSnapshot, change?: AccountChange): Promise<void> {
  const { user, authEpoch, isAuthenticated } = useAuthStore.getState()
  if (!isAuthenticated || user?.role !== RoleCode.SUPERVISOR) throw new Error('Chỉ Giám sát được quản trị tài khoản.')
  const id = snapshot.account.id
  if (pending?.busy || (pending && (pending.id !== id || change)) || (!pending && !change)) {
    throw new Error('Hãy đối chiếu đúng yêu cầu đang chờ.')
  }

  const intent = pending ?? { id, etag: snapshot.etag, key: crypto.randomUUID(), change: change!, accepted: false, uncertain: false, busy: false }
  const current = () => {
    const state = useAuthStore.getState()
    if (!state.isAuthenticated || state.authEpoch !== authEpoch || state.user?.id !== user.id ||
        state.user.role !== RoleCode.SUPERVISOR) throw new Error('Phiên đã thay đổi.')
  }
  pending = intent
  intent.busy = true
  const previouslyUncertain = intent.uncertain
  try {
    const original = intent.change
    if (!intent.accepted) {
      const path = '/users/' + encodeURIComponent(id)
      intent.uncertain = true
      if (original.kind === 'account') {
        const receipt = await personnelService.updateUser(id, original.payload, intent.etag, intent.key)
        if (receipt.data?.id !== id || receipt.data.role !== original.payload.role || !receipt.etag) {
          intent.accepted = true
          throw new Error('Phản hồi cập nhật tài khoản chưa đầy đủ.')
        }
      } else if (original.kind === 'phone') {
        const result = await apiClient.patch(path + '/phone-number', { phoneNumber: original.phone }, {
          headers: { 'Idempotency-Key': intent.key, 'If-Match': intent.etag },
        })
        if (result.status !== 204) throw new Error('Chưa xác nhận được cập nhật số điện thoại.')
      } else {
        const result = await apiClient.post(path + '/password-reset', {
          temporaryPassword: original.password, reason: original.reason,
        }, { headers: { 'Idempotency-Key': intent.key } })
        if (result.status !== 204) throw new Error('Chưa xác nhận được đặt lại mật khẩu.')
      }
      current()
      intent.accepted = true
    }
    if (original.kind !== 'password') {
      const fresh = await personnelSnapshot(id)
      current()
      const confirmed = original.kind === 'phone' ? fresh.account.phone === original.phone
        : fresh.account.status === original.payload.status && fresh.wireRole === original.payload.role
      if (!confirmed) throw new Error('Kết quả đọc lại chưa khớp với yêu cầu.')
    }
    if (pending === intent) pending = undefined
  } catch (error) {
    current()
    const status = isAxiosError(error) ? error.response?.status : undefined
    if (!intent.accepted && !previouslyUncertain && status && status >= 400 && status < 500) pending = undefined
    throw error
  } finally {
    intent.busy = false
  }
}
