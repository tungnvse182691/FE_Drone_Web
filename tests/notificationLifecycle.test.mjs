import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const authApiSrc = await readFile(new URL('../src/api/auth.ts', import.meta.url), 'utf8')
const toastStoreSrc = await readFile(new URL('../src/store/toastStore.ts', import.meta.url), 'utf8')
const normalizerSrc = await readFile(new URL('../src/utils/errorNormalizer.ts', import.meta.url), 'utf8')
const loginSrc = await readFile(new URL('../src/pages/(auth)/Login.tsx', import.meta.url), 'utf8')
const loginHeaderSrc = await readFile(new URL('../src/pages/(auth)/login/LoginHeader.tsx', import.meta.url), 'utf8')
const appSrc = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
const authStoreSrc = await readFile(new URL('../src/store/authStore.ts', import.meta.url), 'utf8')

const stripImports = src => src.replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\r?\n?/gm, '')

const createStub = initializer => {
  let state = {}
  const set = partial => {
    const next = typeof partial === 'function' ? partial(state) : partial
    state = { ...state, ...next }
  }
  const get = () => state
  state = initializer(set, get)
  const useStore = () => state
  useStore.getState = get
  useStore.setState = set
  return useStore
}

// Load auth.ts helpers
globalThis.authApiTestDeps = { apiClient: { get: async () => ({}), post: async () => ({}) } }
const { code: authApiCode } = await transform(stripImports(authApiSrc), { loader: 'ts', format: 'esm' })
const { webLoginErrorMessage, webSessionErrorMessage } = await import(
  'data:text/javascript;base64,' +
    Buffer.from('const { apiClient } = globalThis.authApiTestDeps\n' + authApiCode).toString('base64')
)

// Load toastStore.ts
globalThis.toastStoreTestDeps = { create: createStub }
const { code: toastStoreCode } = await transform(stripImports(toastStoreSrc), { loader: 'ts', format: 'esm' })
const { useToastStore } = await import(
  'data:text/javascript;base64,' +
    Buffer.from('const { create } = globalThis.toastStoreTestDeps\n' + toastStoreCode).toString('base64')
)

// Load errorNormalizer.ts
const { code: normCode } = await transform(stripImports(normalizerSrc), { loader: 'ts', format: 'esm' })
const { normalizeAppError } = await import(
  'data:text/javascript;base64,' + Buffer.from(normCode).toString('base64')
)

test('webLoginErrorMessage and webSessionErrorMessage distinguish network vs 401 vs 403 vs 5xx', () => {
  assert.equal(webLoginErrorMessage({ response: { status: 401 } }), 'Email hoặc mật khẩu chưa chính xác.')
  assert.equal(
    webLoginErrorMessage({ code: 'ERR_NETWORK', message: 'Network Error' }),
    'Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối và thử lại.',
  )
  assert.equal(
    webLoginErrorMessage({ response: { status: 403, data: { code: 'csrf_failed' } } }),
    'Phiên bảo mật đã hết hạn. Vui lòng thử đăng nhập lại.',
  )
  assert.equal(
    webLoginErrorMessage({ response: { status: 503 } }),
    'Hệ thống máy chủ đang tạm gián đoạn. Vui lòng thử lại sau.',
  )
  assert.equal(
    webSessionErrorMessage({ response: { status: 401 } }),
    'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.',
  )
  assert.equal(
    webSessionErrorMessage({ code: 'ERR_NETWORK' }),
    'Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối và thử lại.',
  )
})

test('normalizeAppError maps categories to natural Vietnamese without raw technical dumps', () => {
  const net = normalizeAppError({ code: 'ERR_NETWORK', message: 'Network Error' }, { operation: 'op' })
  assert.equal(net.category, 'network')
  assert.equal(net.retryable, true)
  assert.ok(!/HTTP|TypeError|undefined/.test(net.message))

  const perm = normalizeAppError({ response: { status: 403, headers: { 'x-correlation-id': 'cid-99' } } }, { operation: 'op' })
  assert.equal(perm.category, 'permission')
  assert.equal(perm.correlationId, 'cid-99')
  assert.equal(perm.message, 'Bạn không có quyền thực hiện thao tác này.')

  const conflict = normalizeAppError({ response: { status: 412 } }, { operation: 'save' })
  assert.equal(conflict.category, 'conflict')
})

test('toastStore deduplicates repeated failures and limits transient global toasts to 1', () => {
  const store = useToastStore.getState()
  store.clearAll()

  store.error('Không thể kết nối máy chủ.', { dedupeKey: 'net:down' })
  store.error('Không thể kết nối máy chủ.', { dedupeKey: 'net:down' })
  store.error('Không thể kết nối máy chủ.', { dedupeKey: 'net:down' })
  assert.equal(useToastStore.getState().toasts.length, 1)

  // New transient toast replaces previous transient toast (max 1 transient visible)
  store.success('Đã lưu thành công.')
  assert.equal(useToastStore.getState().toasts.length, 1)
  assert.equal(useToastStore.getState().toasts[0].type, 'success')

  // Sticky critical toast coexists and survives clearRouteScoped
  store.critical('Cần đối chiếu đồng bộ dữ liệu.', { id: 'sync:critical' })
  store.info('Thông báo tạm của trang.', { scope: 'route' })
  assert.equal(useToastStore.getState().toasts.length, 2)

  store.clearRouteScoped()
  assert.equal(useToastStore.getState().toasts.length, 1)
  assert.equal(useToastStore.getState().toasts[0].id, 'sync:critical')

  // Logout clearAll wipes everything including sticky
  store.clearAll()
  assert.equal(useToastStore.getState().toasts.length, 0)
})

test('Login page has single error owner inside card, no alert above LoginHeader, and uses bundled assets', () => {
  const returnIdx = loginSrc.indexOf('return (')
  const headerIdx = loginSrc.indexOf('<LoginHeader />')
  assert.ok(returnIdx > 0 && headerIdx > returnIdx)
  const jsxBeforeHeader = loginSrc.slice(returnIdx, headerIdx)
  assert.equal(/ArcAlert|authError\s*&&/.test(jsxBeforeHeader), false)

  // handleLoginSubmit must not call toast.error
  const submitMatch = loginSrc.match(/const handleLoginSubmit[\s\S]*?finally\s*\{[\s\S]*?\}/)
  assert.ok(submitMatch)
  assert.equal(/toast\.error/.test(submitMatch[0]), false)

  // Login & LoginHeader use bundled WebP assets, not raw /logo.png or inline base64
  assert.ok(loginSrc.includes("brandLogoUrl from '@/assets/brand-logo.webp'"))
  assert.ok(loginSrc.includes("loginDroneBg from '@/assets/login-drone-bg.webp'"))
  assert.ok(loginHeaderSrc.includes("brandLogoUrl from '@/assets/brand-logo.webp'"))
  assert.equal(loginSrc.includes('data:image/'), false)
  assert.equal(loginSrc.includes('"/logo.png"'), false)
  assert.equal(loginHeaderSrc.includes('"/logo.png"'), false)
})

test('authStore clears global authError on login failure and App clears toasts on logout/route change', () => {
  assert.ok(authStoreSrc.includes("status: 'anonymous', authError: null"))
  assert.ok(authStoreSrc.includes('expected ? webSessionErrorMessage(error) : null'))
  assert.ok(appSrc.includes('useToastStore.getState().clearAll()'))
  assert.ok(appSrc.includes('useToastStore.getState().clearRouteScoped()'))
  assert.ok(appSrc.includes('<NetworkStatusBanner />'))
})
