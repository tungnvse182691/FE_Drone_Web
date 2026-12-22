/**
 * Auth API theo tài liệu 17_10 (nhóm trưởng)
 * Web dùng cookie WebSession + CSRF token, KHÔNG dùng Bearer
 *
 * API-013: GET /api/v1/auth/web/csrf - lấy CSRF token
 * API-014: POST /api/v1/auth/web/login - đăng nhập
 * API-015: POST /api/v1/auth/web/logout - đăng xuất
 * API-016: POST /api/v1/auth/web/renew - renew session
 * API-017: GET /api/v1/auth/web/session - kiểm tra session
 */
import { apiClient } from './client'
import { formatLoginRateLimitMessage, parseRetryAfterSeconds } from './authRateLimit'

export const UNSUPPORTED_WEB_ROLE_CODE = 'UNSUPPORTED_WEB_ROLE'
export const UNSUPPORTED_WEB_ROLE_MESSAGE = 'Tài khoản hoặc vai trò không được hỗ trợ trên Web PM/Giám sát.'

export function webLoginErrorMessage(error: {
  code?: string
  message?: string
  response?: { status?: number; data?: { code?: string; retryAfterSeconds?: unknown }; headers?: Record<string, unknown> }
}): string {
  if (error?.code === UNSUPPORTED_WEB_ROLE_CODE) {
    return error.message || UNSUPPORTED_WEB_ROLE_MESSAGE
  }
  if (!error?.response) {
    return 'Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối và thử lại.'
  }
  switch (error.response.status) {
    case 401:
      return 'Email hoặc mật khẩu chưa chính xác.'
    case 403:
      return error.response.data?.code === 'csrf_failed'
        ? 'Phiên bảo mật đã hết hạn. Vui lòng thử đăng nhập lại.'
        : 'Bạn không có quyền thực hiện thao tác này.'
    case 400:
    case 422:
      return 'Thông tin đăng nhập chưa hợp lệ. Vui lòng kiểm tra lại.'
    case 429:
      return formatLoginRateLimitMessage(parseRetryAfterSeconds(error))
    case 500:
    case 502:
    case 503:
    case 504:
      return 'Hệ thống máy chủ đang tạm gián đoạn. Vui lòng thử lại sau.'
    default:
      return 'Không thể hoàn tất yêu cầu đăng nhập. Vui lòng thử lại.'
  }
}

export function webSessionErrorMessage(error: {
  code?: string
  message?: string
  response?: { status?: number }
}): string {
  if (error?.code === UNSUPPORTED_WEB_ROLE_CODE) {
    return error.message || UNSUPPORTED_WEB_ROLE_MESSAGE
  }
  if (!error?.response) {
    return 'Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối và thử lại.'
  }
  switch (error.response.status) {
    case 401:
      return 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.'
    case 403:
      return 'Bạn không có quyền sử dụng phiên làm việc này.'
    case 500:
    case 502:
    case 503:
    case 504:
      return 'Hệ thống máy chủ đang tạm gián đoạn. Vui lòng thử lại sau.'
    default:
      return 'Không thể khôi phục phiên làm việc. Vui lòng thử lại.'
  }
}

export interface CsrfResponse {
  requestToken: string
  headerName: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface SessionResponse {
  user: {
    id: string
    email?: string
    fullName?: string
    displayName: string
    role: string
    [key: string]: unknown
  }
  mustChangePassword: boolean
  issuedAt: string
  absoluteExpiresAt: string | null
  idleExpiresAt: string | null
  renewable: boolean
  ticketLifetimeSeconds: number
}

/** API-013: Lấy CSRF token (anonymous) */
export async function fetchCsrfToken(): Promise<CsrfResponse> {
  const res = await apiClient.get<CsrfResponse>('/auth/web/csrf')
  return res.data
}

/** API-014: Đăng nhập */
export async function loginApi(
  payload: LoginRequest,
  csrfToken: string
): Promise<SessionResponse> {
  const res = await apiClient.post<SessionResponse>('/auth/web/login', payload, {
    headers: { 'X-CSRF-TOKEN': csrfToken },
  })
  return res.data
}

/** API-015: Đăng xuất (cần Idempotency-Key) */
export async function logoutApi(csrfToken: string): Promise<void> {
  const idempotencyKey = crypto.randomUUID()
  await apiClient.post(
    '/auth/web/logout',
    {},
    {
      headers: {
        'X-CSRF-TOKEN': csrfToken,
        'Idempotency-Key': idempotencyKey,
      },
    }
  )
}

/** API-016: Renew session */
export async function renewSessionApi(csrfToken: string): Promise<SessionResponse> {
  const res = await apiClient.post<SessionResponse>(
    '/auth/web/renew',
    undefined,
    {
      headers: { 'X-CSRF-TOKEN': csrfToken },
    }
  )
  return res.data
}

/** API-017: Kiểm tra session hiện tại */
export async function getSessionApi(): Promise<SessionResponse> {
  const res = await apiClient.get<SessionResponse>('/auth/web/session')
  return res.data
}

/** API-008: Yêu cầu khôi phục mật khẩu (ẩn danh, kèm CSRF). BE trả 202 dù email có tồn tại hay không (không lộ tài khoản). */
export async function requestPasswordRecoveryApi(email: string): Promise<number> {
  const csrf = await fetchCsrfToken()
  const res = await apiClient.post('/auth/password-recovery-requests', { email: email.trim() }, { headers: { 'X-CSRF-TOKEN': csrf.requestToken } })
  return res.status
}

export interface ChangePasswordRequest {
  currentPassword: string
  newPassword: string
}

/** API-004: Đổi mật khẩu (yêu cầu Idempotency-Key và X-CSRF-TOKEN) */
export async function changePasswordApi(
  payload: ChangePasswordRequest,
  csrfToken: string,
  assertCurrent: () => void,
  idempotencyKey: string = crypto.randomUUID()
): Promise<number> {
  const response = await apiClient.post(
    '/auth/change-password',
    payload,
    {
      transformRequest: [(body: ChangePasswordRequest) => {
        assertCurrent()
        return JSON.stringify(body)
      }],
      headers: {
        'X-CSRF-TOKEN': csrfToken,
        'Idempotency-Key': idempotencyKey,
      },
    }
  )
  return response.status
}

