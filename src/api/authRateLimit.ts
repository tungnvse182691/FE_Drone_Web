/**
 * Xử lý giới hạn tần suất (HTTP 429 / code = "rate_limited") cho các API xác thực Web:
 * - POST /api/v1/auth/web/login
 * - POST /api/v1/auth/password-recovery-requests
 *
 * Đối chiếu contract Backend (`RoadGuardSystem.API/Authentication/AuthRateLimiting.cs`):
 * - Status: 429 Too Many Requests
 * - Body: { status: 429, code: "rate_limited", retryAfterSeconds: <int>, correlationId: "..." }
 * - Header: Retry-After: <seconds> (hoặc HTTP-date theo RFC 9110)
 *
 * Nguyên tắc:
 * - Ưu tiên `retryAfterSeconds` trong response body; fallback sang header `Retry-After`.
 * - Không hardcode 60 giây. Nếu cả body và header đều không hợp lệ → trả `null`.
 */

export interface AuthRateLimitErrorLike {
  response?: {
    status?: number
    data?: {
      code?: string
      retryAfterSeconds?: unknown
    }
    headers?: Record<string, unknown> & {
      get?: (name: string) => unknown
    }
  }
}

export function isAuthRateLimitError(error: unknown): boolean {
  const err = error as AuthRateLimitErrorLike | null | undefined
  return err?.response?.status === 429
}

function parsePositiveSeconds(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.ceil(raw) : null
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return null
    if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
      const parsed = Number(trimmed)
      return Number.isFinite(parsed) && parsed > 0 ? Math.ceil(parsed) : null
    }
  }
  return null
}

function readRetryAfterHeader(headers: AuthRateLimitErrorLike['response'] extends { headers?: infer H } ? H : unknown): string | null {
  if (!headers || typeof headers !== 'object') return null
  const h = headers as Record<string, unknown> & { get?: (name: string) => unknown }
  const direct = h['retry-after'] ?? h['Retry-After'] ?? (typeof h.get === 'function' ? h.get('retry-after') : undefined)
  if (typeof direct === 'string' && direct.trim()) return direct.trim()
  if (typeof direct === 'number' && Number.isFinite(direct)) return String(direct)
  for (const [key, val] of Object.entries(h)) {
    if (key.toLowerCase() === 'retry-after' && (typeof val === 'string' || typeof val === 'number')) {
      const s = String(val).trim()
      if (s) return s
    }
  }
  return null
}

export function parseRetryAfterSeconds(error: unknown, nowMs = Date.now()): number | null {
  if (!isAuthRateLimitError(error)) return null
  const err = error as AuthRateLimitErrorLike
  const fromBody = parsePositiveSeconds(err.response?.data?.retryAfterSeconds)
  if (fromBody != null) return fromBody

  const headerVal = readRetryAfterHeader(err.response?.headers)
  if (!headerVal) return null

  const deltaSeconds = parsePositiveSeconds(headerVal)
  if (deltaSeconds != null) return deltaSeconds

  // Fallback HTTP-date theo RFC 9110
  const dateMs = Date.parse(headerVal)
  if (Number.isFinite(dateMs)) {
    const diffSec = Math.ceil((dateMs - nowMs) / 1000)
    return diffSec > 0 ? diffSec : null
  }
  return null
}

export function formatLoginRateLimitMessage(remainingSeconds: number | null): string {
  if (remainingSeconds != null && remainingSeconds > 0) {
    return `Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau ${remainingSeconds} giây.`
  }
  return 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng chờ một lát rồi thử lại.'
}

export function formatRecoveryRateLimitMessage(remainingSeconds: number | null): string {
  if (remainingSeconds != null && remainingSeconds > 0) {
    return `Bạn đã gửi yêu cầu khôi phục mật khẩu quá nhiều lần. Vui lòng thử lại sau ${remainingSeconds} giây.`
  }
  return 'Bạn đã gửi yêu cầu khôi phục mật khẩu quá nhiều lần. Vui lòng chờ một lát rồi thử lại.'
}

export function formatRetryButtonLabel(remainingSeconds: number): string {
  return `Thử lại sau ${remainingSeconds} giây`
}
