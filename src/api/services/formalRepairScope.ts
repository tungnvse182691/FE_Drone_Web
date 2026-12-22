import { repairScopeDecimalError } from '../../utils/repairScopeDecimal'
import { isAxiosError } from 'axios'
import { apiClient } from '../client'
import { aiApiErrorText } from './aiRunDetailService'

interface FormalScope {
  physicalRoadId: string
  routeVersionId: string
  segmentSetId?: string | null
  layoutRevisionId?: string | null
  slabId?: string | null
  fromMeters: number
  toMeters: number
  offsetFromMeters: number
  offsetToMeters: number
}

interface ScopeAdmission {
  eligible: boolean | null
  code?: string | null
  reason?: string | null
  obligationId?: string | null
  packageId?: string | null
  itemId?: string | null
  mode?: string | null
  status?: string | null
}

export async function requireAvailableFormalScope(projectId: string, defectId: string, scope: FormalScope, signal?: AbortSignal) {
  const decimalError = repairScopeDecimalError(scope)
  if (decimalError) throw new Error(decimalError)
  signal?.throwIfAborted()
  const params: Record<string, string | number> = { defectId }
  for (const [field, value] of Object.entries(scope)) {
    if (value != null && value !== '') params['scope.' + field] = value
  }
  const { data } = await apiClient.get<ScopeAdmission>('/projects/' + projectId + '/repair-packages/eligibility', { params, signal })
    .catch(error => {
      if (signal?.aborted) throw error
      const unavailable = isAxiosError(error) && error.response?.status === 405
      throw new Error(aiApiErrorText(error, unavailable
        ? 'Phiên bản máy chủ này chưa cho phép GET kiểm tra phạm vi. Chưa thể tạo gói mới'
        : 'Chưa xác minh được phạm vi nghĩa vụ sửa chữa. Chưa thể tạo gói mới'))
    })
  signal?.throwIfAborted()
  if (data?.eligible === true && data.reason === 'FORMAL_SCOPE_AVAILABLE_NOT_EXECUTION_AUTHORITY') return
  if (data?.eligible === false) {
    const detail = data.reason === 'SCOPE_COMPARISON_UNVERIFIED' ? 'Máy chủ chưa xác minh được hai phạm vi tách biệt.'
      : data.code === 'completed_scope_conflict' ? 'Phạm vi xung đột với nghĩa vụ đã hoàn tất.' : 'Phạm vi đang được giữ cho nghĩa vụ sửa chữa.'
    throw new Error(detail)
  }
  if (data?.eligible === null && data.code === 'scope_required') throw new Error('Chưa đủ phạm vi để kiểm tra nghĩa vụ sửa chữa (scope_required).')
  throw new Error('Máy chủ chưa trả kết quả kiểm tra phạm vi theo contract. Chưa thể tạo gói mới.')
}
