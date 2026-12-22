import axios, { AxiosError, InternalAxiosRequestConfig, CanceledError } from 'axios'
import { originRead, originTag } from './originRead.js'
import { useAuthStore } from '../store/authStore'
import { devFileBearerEnabled, devFileBearerEndpoint, devFileAuthorization } from './devFileBearer'

interface WebRequestConfig extends InternalAxiosRequestConfig {
  webEpoch?: number
  webRetried?: boolean
  devFileBearer?: boolean
  originResource?: string
}

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
})

function isAuthRequest(url = ''): boolean {
  return /^\/?auth\//.test(url) || url.includes('/api/v1/auth/') || url.includes('/invitations/accept') || url.includes('/invitations/preview')
}
function current(config: WebRequestConfig): boolean {
  const state = useAuthStore.getState()
  return config.webEpoch === state.authEpoch && state.isAuthenticated && state.status !== 'logging-out'
}

apiClient.interceptors.request.use(async (request: WebRequestConfig) => {
  // Ignore caller-supplied credentials; transport is selected by an explicit dev endpoint allowlist.
  request.headers.delete('Authorization')
  if (isAuthRequest(request.url)) return request
  const state = useAuthStore.getState()
  request.webEpoch ??= state.authEpoch
  if (!current(request)) throw new CanceledError('Phiên Web đã thay đổi hoặc chưa sẵn sàng.')
  request.devFileBearer=devFileBearerEnabled() && devFileBearerEndpoint(request.method || 'get',request.url || '',request.baseURL)
  if(request.devFileBearer){request.headers.set('Authorization',devFileAuthorization({id:state.user!.id,role:state.user!.role,epoch:state.authEpoch}));request.headers.delete('X-CSRF-TOKEN');request.withCredentials=false;return request}
  const mutation = !['get', 'head', 'options'].includes((request.method || 'get').toLowerCase())
  if (import.meta.env.PROD && request.baseURL === '/api/v1' && request.method === 'get' &&
      (!request.responseType || request.responseType === 'json') && !request.headers.has('X-Case-Review') &&
      !request.headers.has('If-None-Match') && !request.headers.has('Range') &&
      originRead(request.url, request.params)) {
    request.originResource = request.url
    request.params = { ...request.params, resource: request.url }
    request.url = '/versioned-read'
  }
  if (mutation) {
    request.headers['X-CSRF-TOKEN'] = await state.ensureCsrfToken()
    if (!current(request)) throw new CanceledError('Bỏ lệnh của phiên Web cũ.')
  }
  return request
})

apiClient.interceptors.response.use(
  response => {
    const config = response.config as WebRequestConfig
    config.headers.delete('Authorization')
    if (!isAuthRequest(config.url) && !current(config)) throw new CanceledError('Bỏ phản hồi của phiên Web cũ.')
    if (config.originResource && response.status === 200) {
      const tag = originTag(response.headers['x-rg-origin-etag'], response.data?.version)
      if (!tag) throw new Error('Không xác minh được phiên bản từ máy chủ. Vui lòng tải lại hồ sơ.')
      response.headers.etag = tag
    }
    return response
  },
  async (error: AxiosError) => {
    const request = error.config as WebRequestConfig | undefined
    request?.headers?.delete('Authorization')
    // Bootstrap/login/renew/logout handle their own outcome. Never recurse on 401.
    if (!request || isAuthRequest(request.url)) throw error
    if (!current(request)) throw new CanceledError('Bỏ lỗi của phiên Web cũ.')
    if(request.devFileBearer)throw error // Never retry a file request or switch transport after 401/403.
    if (error.response?.status !== 401) throw error
    if (request.webRetried) {
      error.message = `API ${request.url} từ chối xác thực dù phiên Web hợp lệ. Cần kiểm tra cookie eligibility/quyền backend; không chuyển sang Bearer.`
      throw error
    }
    request.webRetried = true
    await useAuthStore.getState().recoverSession()
    if (!current(request)) throw new CanceledError('Phiên đã thay đổi trong khi kiểm tra xác thực.')
    // A valid session may still receive 401 from a Bearer-only operation.
    // Only reads replay once; mutation identity/body/If-Match remain with its caller.
    if (['get', 'head'].includes((request.method || 'get').toLowerCase())) return apiClient(request)
    throw error
  }
)
