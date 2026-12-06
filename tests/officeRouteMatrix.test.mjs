import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import React from 'react'
import { renderToReadableStream } from 'react-dom/server'
import * as Router from 'react-router-dom'
import { transform } from 'esbuild'

const matrix = await readFile(new URL('../reports/performance-v3/ROUTE-MATRIX.md', import.meta.url), 'utf8')
const rows = [...matrix.matchAll(/^\| (R\d+) \| ([^|]+) \| `([^`]+)` \| ([^|]+) \|/gm)]
  .map(([, id, role, path, target]) => ({ id, role, path, target }))
const Probe = React.createContext(null)
const h = React.createElement
let routes

// Keep App's actual JSX, lazy import selectors and guards. Substitute only the
// environment at the router boundary, including visual screens and auth state.
async function loadSource(path) {
  const source = await readFile(new URL('../src/' + path, import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'tsx', format: 'cjs', supported: { 'dynamic-import': false } })
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(loadDependency, module, module.exports)
  return module.exports
}

function loadDependency(name) {
  if (name === 'react') return React
  if (name === 'react-router-dom') return {
    ...Router,
    createBrowserRouter(config) { routes = config },
    // Navigate normally commits in a client effect. Record its real props for
    // SSR, then apply that same operation to the memory history in the test.
    Navigate({ to, replace }) {
      React.useContext(Probe).redirect = { to, replace }
      return null
    },
  }
  if (name.endsWith('/authStore')) return { useAuthStore: () => React.useContext(Probe).session }
  if (name.endsWith('/types/enums')) return enums
  if (name.endsWith('/ProtectedRoute')) return guards
  if (name.endsWith('/officeWarmup')) return { registerOfficeMenu() {}, registerOfficeProjectDetail() {} }
  if (['@tanstack/react-query', './api/services/storageHelper', './components/ui/ToastContainer'].includes(name)) return {}
  if (!name.startsWith('./pages/')) throw new Error('Unexpected route dependency ' + name)
  const screen = name.split('/').at(-1)
  function Screen(props) {
    const result = React.useContext(Probe)
    const params = Router.useParams()
    if (screen === 'PMLayout' || screen === 'SupLayout') {
      result.layout = screen
      return h(Router.Outlet)
    }
    result.page = { screen, params, initialSync: props.initialSync }
    return null
  }
  return { [screen]: Screen }
}

const enums = await loadSource('types/enums.ts')
const guards = await loadSource('components/layout/ProtectedRoute.tsx')
await loadSource('App.tsx')

const anonymous = { isAuthenticated: false, user: null, status: 'anonymous' }
function signedIn(role, mustChangePassword = false) {
  return { isAuthenticated: true, status: 'authenticated', user: { role, must_change_password: mustChangePassword } }
}
const pm = signedIn(enums.RoleCode.PROJECT_MANAGER)
const sup = signedIn(enums.RoleCode.SUPERVISOR)
const forcedPM = signedIn(enums.RoleCode.PROJECT_MANAGER, true)
const forcedSup = signedIn(enums.RoleCode.SUPERVISOR, true)
const sentinel = '/login?previous=1'
const suffix = '?projectId=project-42&q=road#detail'

function entry(row) {
  if (row.path === '*') return { path: '/unknown-route', params: { '*': 'unknown-route' } }
  const params = {}
  const path = row.path.replace(/:(\w+)/g, (_, key) => {
    params[key] = key + '-42'
    return params[key]
  })
  return { path, params }
}

async function open(url) {
  const router = Router.createMemoryRouter(routes, { initialEntries: [sentinel, url] })
  if (!router.state.initialized) await new Promise(resolve => {
    const unsubscribe = router.subscribe(state => {
      if (state.initialized) { unsubscribe(); resolve() }
    })
  })
  return router
}

async function render(router, session) {
  const result = { session }
  const stream = await renderToReadableStream(h(Probe.Provider, { value: result }, h(Router.RouterProvider, { router })))
  await new Response(stream).text()
  return result
}

function inventory(config, base = '') {
  return config.flatMap(route => {
    const path = route.path === undefined ? base : [base, route.path].filter(Boolean).join('/')
    return [...(route.index || route.path !== undefined ? [path] : []), ...inventory(route.children ?? [], path)]
  })
}

test('route matrix contains every declared path, nested layout and index', () => {
  assert.deepEqual(rows.map(row => row.path).sort(), inventory(routes).sort())
})

test('every matrix destination, path parameter and redirect survives memory history Back/Forward', async () => {
  for (const row of rows) {
    const { path, params } = entry(row)
    const url = path + suffix
    const router = await open(url)
    try {
      const sessions = { PM: pm, Sup: sup }
      const session = path === '/force-change-password' ? forcedPM : sessions[row.role] ?? anonymous
      const result = await render(router, session)
      const label = row.id + ' ' + path
      assert.deepEqual(router.state.matches.at(-1).params, params, label)
      if (row.role === 'PM' || row.role === 'Sup') assert.equal(result.layout, row.role + 'Layout', label)

      let destination = row.target.startsWith('Navigate → ') ? row.target.slice('Navigate → '.length) : undefined
      if (row.target.endsWith('Layout')) destination = path + '/dashboard'
      if (row.target === 'OfficeRedirect') destination = '/login'
      let finalUrl = url
      let finalPage = result.page
      if (destination) {
        assert.deepEqual(result.redirect, { to: destination, replace: true }, label)
        assert.equal(result.page, undefined, label)
        await router.navigate(result.redirect.to, { replace: result.redirect.replace })
        finalUrl = destination
        if (row.path === '*') {
          const root = await render(router, session)
          assert.deepEqual(root.redirect, { to: '/login', replace: true }, label)
          await router.navigate(root.redirect.to, { replace: root.redirect.replace })
          finalUrl = '/login'
        }
        finalPage = (await render(router, session)).page
        assert.ok(finalPage, label)
      } else {
        assert.deepEqual(result.page, {
          screen: row.target.replace(/^load/, ''), params, initialSync: path.endsWith('/conflict-center') ? true : undefined,
        }, label)
      }
      assert.equal(Router.createPath(router.state.location), finalUrl, label)
      await router.navigate(-1)
      assert.equal(Router.createPath(router.state.location), sentinel, label)
      await router.navigate(1)
      assert.equal(Router.createPath(router.state.location), finalUrl, label)
      assert.deepEqual((await render(router, session)).page, finalPage, label)
    } finally { router.dispose() }
  }
})

test('each office URL rejects anonymous, wrong-role and password-change sessions before rendering its screen', async () => {
  for (const row of rows.filter(row => ['PM', 'Sup'].includes(row.role))) {
    const router = await open(entry(row).path)
    try {
      const wrongRole = row.role === 'PM' ? [sup, '/sup/dashboard'] : [pm, '/pm/dashboard']
      for (const [session, to] of [[anonymous, '/login'], wrongRole, [forcedPM, '/force-change-password'], [forcedSup, '/force-change-password']]) {
        const result = await render(router, session)
        assert.deepEqual(result.redirect, { to, replace: true }, row.id)
        assert.equal(result.layout, undefined, row.id)
        assert.equal(result.page, undefined, row.id)
      }
    } finally { router.dispose() }
  }
})

test('public aliases, password change, root and notifications redirect both office roles', async () => {
  for (const row of rows.filter(row => !['PM', 'Sup'].includes(row.role) && row.path !== '*')) {
    const router = await open(entry(row).path)
    try {
      for (const [session, prefix] of [[pm, '/pm'], [sup, '/sup']]) {
        const to = prefix + (row.path === '/notifications' ? '/notifications' : '/dashboard')
        assert.deepEqual((await render(router, session)).redirect, { to, replace: true }, row.id)
      }
      if (row.role === 'Public') {
        for (const session of [forcedPM, forcedSup]) {
          assert.deepEqual((await render(router, session)).redirect, { to: '/force-change-password', replace: true }, row.id)
        }
      }
      if (row.path === '/force-change-password') {
        assert.deepEqual((await render(router, anonymous)).redirect, { to: '/login', replace: true }, row.id)
      }
    } finally { router.dispose() }
  }
})
