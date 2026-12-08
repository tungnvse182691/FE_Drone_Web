export type AppErrorCategory =
  | 'auth'
  | 'permission'
  | 'network'
  | 'validation'
  | 'conflict'
  | 'not_found'
  | 'rate_limit'
  | 'server'
  | 'unknown'

export interface NormalizedAppError {
  category: AppErrorCategory
  title: string
  message: string
  status?: number
  code?: string
  correlationId?: string
  dedupeKey: string
  retryable: boolean
}

type ErrorLike = {
  code?: string
  message?: string
  response?: {
    status?: number
    headers?: Record<string, string | undefined>
    data?: {
      code?: string
      title?: string
      detail?: string
      message?: string
      correlationId?: string
    }
  }
}

export function extractCorrelationId(error: unknown): string | undefined {
  const err = error as ErrorLike | null | undefined
  return (
    err?.response?.data?.correlationId ||
    err?.response?.headers?.['x-correlation-id'] ||
    err?.response?.headers?.['X-Correlation-Id'] ||
    undefined
  )
}

export function dueAtValidationMessage(error: unknown): string | undefined {
  const response = (error as ErrorLike | null | undefined)?.response
  if (response?.status !== 422 || response.data?.code !== 'due_at_must_be_future') return
  const reference = extractCorrelationId(error)
  return 'Hạn hoàn thành phải sau thời điểm máy chủ nhận yêu cầu (UTC+07:00).' +
    (reference ? ' Mã tham chiếu ' + reference + '.' : '')
}

export function isNetworkError(error: unknown): boolean {
  const err = error as ErrorLike | null | undefined
  if (!err || typeof err !== 'object') return false
  if (err.response) return false
  if (err.code === 'ERR_NETWORK' || err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
    return true
  }
  const msg = (err.message || '').toLowerCase()
  return (
    msg.includes('network error') ||
    msg.includes('failed to fetch') ||
    msg.includes('load failed') ||
    msg.includes('timeout')
  )
}

export function normalizeAppError(
  error: unknown,
  context: { operation?: string; fallbackMessage?: string } = {},
): NormalizedAppError {
  const err = error as ErrorLike | null | undefined
  const status = err?.response?.status
  const code = err?.response?.data?.code
  const correlationId = extractCorrelationId(error)
  const op = context.operation || 'general'

  if (isNetworkError(error)) {
    return {
      category: 'network',
      title: 'Mất kết nối máy chủ',
      message: 'Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối và thử lại.',
      code: err?.code,
      correlationId,
      dedupeKey: `${op}:network`,
      retryable: true,
    }
  }

  if (status === 401) {
    return {
      category: 'auth',
      title: 'Phiên làm việc đã hết hạn',
      message: 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.',
      status,
      code,
      correlationId,
      dedupeKey: `${op}:401`,
      retryable: false,
    }
  }

  if (status === 403) {
    const isCsrf = code === 'csrf_failed'
    return {
      category: 'permission',
      title: isCsrf ? 'Phiên bảo mật cần làm mới' : 'Không đủ quyền truy cập',
      message: isCsrf
        ? 'Phiên bảo mật đã hết hạn. Vui lòng thử lại.'
        : 'Bạn không có quyền thực hiện thao tác này.',
      status,
      code,
      correlationId,
      dedupeKey: `${op}:403:${code || 'denied'}`,
      retryable: isCsrf,
    }
  }

  if (status === 404) {
    return {
      category: 'not_found',
      title: 'Không tìm thấy dữ liệu',
      message: 'Dữ liệu yêu cầu không tồn tại hoặc đã bị gỡ bỏ.',
      status,
      code,
      correlationId,
      dedupeKey: `${op}:404`,
      retryable: false,
    }
  }

  if (status === 409 || status === 412) {
    return {
      category: 'conflict',
      title: 'Dữ liệu đã thay đổi',
      message: 'Dữ liệu đã được cập nhật bởi thao tác khác. Vui lòng tải lại trước khi thử lại.',
      status,
      code,
      correlationId,
      dedupeKey: `${op}:conflict`,
      retryable: true,
    }
  }

  if (status === 429) {
    return {
      category: 'rate_limit',
      title: 'Thao tác quá nhanh',
      message: 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng đợi một lát rồi thử lại.',
      status,
      code,
      correlationId,
      dedupeKey: `${op}:429`,
      retryable: true,
    }
  }

  if (status === 400 || status === 422) {
    return {
      category: 'validation',
      title: 'Dữ liệu chưa hợp lệ',
      message: 'Thông tin gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.',
      status,
      code,
      correlationId,
      dedupeKey: `${op}:validation:${code || status}`,
      retryable: false,
    }
  }

  if (status && status >= 500) {
    return {
      category: 'server',
      title: 'Hệ thống tạm gián đoạn',
      message: 'Hệ thống máy chủ đang tạm gián đoạn. Vui lòng thử lại sau.',
      status,
      code,
      correlationId,
      dedupeKey: `${op}:5xx`,
      retryable: true,
    }
  }

  return {
    category: 'unknown',
    title: 'Không thể hoàn tất thao tác',
    message: context.fallbackMessage || 'Không thể tải dữ liệu. Vui lòng thử lại.',
    status,
    code,
    correlationId,
    dedupeKey: correlationId ? `${op}:${correlationId}` : `${op}:unknown`,
    retryable: true,
  }
}
