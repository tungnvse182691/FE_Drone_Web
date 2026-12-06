import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const authStoreSrc = await readFile(new URL('../src/store/authStore.ts', import.meta.url), 'utf8')
const authServiceSrc = await readFile(new URL('../src/api/services/authService.ts', import.meta.url), 'utf8')
const protectedRouteSrc = await readFile(new URL('../src/components/layout/ProtectedRoute.tsx', import.meta.url), 'utf8')
const sourceVideoSrc = await readFile(new URL('../src/api/services/sourceVideoService.ts', import.meta.url), 'utf8')

// Build minimal zustand + authStore harness
let refreshCalls = 0
let sessionCalls = 0
let csrfCalls = 0
let logoutCalls = 0
let loginCalls = 0
let failLoginCsrfOnce = false
let forceSession401 = false
let forceSession401Once = false
let refreshResolver = null
let sessionUser = { id: 'u1', role: 'PROJECT_MANAGER', email: 'pm@rg.vn', fullName: 'PM' }

const fakeStorage = new Map()
globalThis.sessionStorage = {
  getItem: k => fakeStorage.get(k) ?? null,
  setItem: (k, v) => fakeStorage.set(k, String(v)),
  removeItem: k => fakeStorage.delete(k),
}
globalThis.window = {}
// Node's real BroadcastChannel can keep this source-only test process alive.
// Cross-tab messaging is outside the scope of this harness.
globalThis.BroadcastChannel = undefined

const createStub = initializer => {
  let state = {}
  const listeners = new Set()
  const set = partial => {
    const prev = state
    const next = typeof partial === 'function' ? partial(state) : partial
    state = { ...state, ...next }
    for (const fn of listeners) fn(state, prev)
  }
  const get = () => state
  state = initializer(set, get)
  const useStore = () => state
  useStore.getState = get
  useStore.setState = set
  useStore.subscribe = fn => {
    listeners.add(fn)
    return () => listeners.delete(fn)
  }
  return useStore
}

globalThis.authStoreTestDeps = {
  create: createStub,
  RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER', SUPERVISOR: 'SUPERVISOR' },
  clearDevFileBearer: () => {},
  prepareDevFileBearer: async () => {},
  fetchCsrfToken: async () => {
    csrfCalls++
    return { requestToken: 'csrf-' + csrfCalls, headerName: 'X-CSRF-TOKEN' }
  },
  getSessionApi: async () => {
    sessionCalls++
    if (forceSession401Once) {
      forceSession401Once = false
      throw { response: { status: 401 } }
    }
    if (forceSession401) throw { response: { status: 401 } }
    return { user: sessionUser, mustChangePassword: false }
  },
  loginApi: async () => {
    loginCalls++
    if (failLoginCsrfOnce) {
      failLoginCsrfOnce = false
      throw { response: { status: 403, data: { code: 'csrf_failed' } } }
    }
    return { user: sessionUser, mustChangePassword: false }
  },
  logoutApi: async () => {
    logoutCalls++
  },
  renewSessionApi: () => {
    refreshCalls++
    return new Promise(resolve => {
      refreshResolver = resolve
    })
  },
  webLoginErrorMessage: e => e?.message || 'login error',
  webSessionErrorMessage: e => e?.message || 'session error',
}

const storeBindings = 'const { create, RoleCode, clearDevFileBearer, prepareDevFileBearer, fetchCsrfToken, getSessionApi, loginApi, logoutApi, renewSessionApi, webLoginErrorMessage, webSessionErrorMessage } = globalThis.authStoreTestDeps\n'
const stripImports = src => src.replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\r?\n?/gm, '')
const { code: storeCode } = await transform(stripImports(authStoreSrc), { loader: 'ts', format: 'esm' })
const { useAuthStore } = await import('data:text/javascript;base64,' + Buffer.from(storeBindings + storeCode).toString('base64'))

const serviceBindings = 'const { useAuthStore, RoleCode, changePasswordApi, getSessionApi } = globalThis.authServiceTestDeps\n'
globalThis.authServiceTestDeps = {
  useAuthStore,
  RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER', SUPERVISOR: 'SUPERVISOR' },
  changePasswordApi: async () => {},
  getSessionApi: async () => ({ user: sessionUser, mustChangePassword: false }),
}
const { code: serviceCode } = await transform(stripImports(authServiceSrc), { loader: 'ts', format: 'esm' })
const { authService } = await import('data:text/javascript;base64,' + Buffer.from(serviceBindings + serviceCode).toString('base64'))

test('authService.getCurrentRole returns null when anonymous and reflects live store role without duplicate state', () => {
  useAuthStore.getState().expireSession(null)
  assert.equal(authService.getCurrentRole(), null)
  assert.equal(/currentSessionUser/.test(authServiceSrc), false)

  useAuthStore.getState().setSession({ user: { id: 'u2', role: 'SUPERVISOR', email: 'sup@rg.vn', fullName: 'SUP' }, mustChangePassword: false })
  assert.equal(authService.getCurrentRole(), 'SUPERVISOR')

  useAuthStore.getState().expireSession('expired')
  assert.equal(authService.getCurrentRole(), null)
})

test('expireSession(null) clears status=error to anonymous so relogin exits recovery panel', () => {
  useAuthStore.setState({ status: 'error', authError: 'Network down', isAuthenticated: false })
  const prevEpoch = useAuthStore.getState().authEpoch
  useAuthStore.getState().expireSession(null)
  const state = useAuthStore.getState()
  assert.equal(state.status, 'anonymous')
  assert.equal(state.authError, null)
  assert.equal(state.authEpoch, prevEpoch + 1)
})

test('concurrent recoverSession calls share a single in-flight refresh', async () => {
  refreshCalls = 0
  sessionCalls = 0
  forceSession401 = true
  useAuthStore.getState().setSession({ user: sessionUser, mustChangePassword: false })

  const p1 = useAuthStore.getState().recoverSession()
  const p2 = useAuthStore.getState().recoverSession()
  const p3 = useAuthStore.getState().recoverSession()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(refreshCalls, 1)

  refreshResolver({ user: sessionUser, mustChangePassword: false })
  await Promise.all([p1, p2, p3])
  forceSession401 = false
  assert.equal(refreshCalls, 1)
  assert.equal(sessionCalls, 1)
  assert.equal(useAuthStore.getState().isAuthenticated, true)
})

test('ProtectedRoute relogin handlers clear error status and sourceVideoService recovers 401 Range probes', () => {
  const reloginMatches = protectedRouteSrc.match(/useAuthStore\.getState\(\)\.expireSession\(null\)/g) || []
  assert.equal(reloginMatches.length, 3)

  const probeCalls = sourceVideoSrc.match(/await probeRangeZeroWithAuthRecovery\(/g) || []
  assert.equal(probeCalls.length, 2)
  assert.ok(sourceVideoSrc.includes('useAuthStore.getState().recoverSession()'))
})

test('prefetchAnonymousCsrf reuses token and recovers 403 csrf_failed without calling logoutApi when anonymous', async () => {
  useAuthStore.getState().expireSession(null)
  csrfCalls = 0
  logoutCalls = 0
  loginCalls = 0
  sessionCalls = 0
  forceSession401Once = true
  failLoginCsrfOnce = true

  await useAuthStore.getState().prefetchAnonymousCsrf()
  assert.equal(csrfCalls, 1)

  await useAuthStore.getState().loginWithCredentials('pm@rg.vn', 'secret')
  assert.equal(loginCalls, 2)
  assert.equal(csrfCalls, 2)
  assert.equal(logoutCalls, 0)
  assert.equal(useAuthStore.getState().isAuthenticated, true)
})

test('api/client.ts remains decoupled from officeWarmup and preserves WebSession CSRF contract', async () => {
  const clientSrc = await readFile(new URL('../src/api/client.ts', import.meta.url), 'utf8')
  assert.equal(/officeWarmup|runOfficeRead|runOfficeWrite/.test(clientSrc), false)
  assert.ok(clientSrc.includes('withCredentials: true'))
  assert.ok(clientSrc.includes('X-CSRF-TOKEN'))
})
