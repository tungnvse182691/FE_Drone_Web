import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transform } from 'esbuild'
import { createElement as h, useRef } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const project = '00000000-0000-4000-8000-000000000001'
const other = '00000000-0000-4000-8000-000000000002'
const normal = '00000000-0000-4000-8000-000000000003'
const fast = '00000000-0000-4000-8000-000000000004'
const supervisor = [1, 'supervisor', 'SUPERVISOR']
const manager = [1, 'manager', 'PROJECT_MANAGER']

async function load(path, bindings = {}) {
  const source = await readFile(new URL('../src/' + path, import.meta.url), 'utf8')
  const { code } = await transform(source.replace(/^import .+$/gm, ''), { loader: 'tsx', jsx: 'automatic', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', 'require', ...Object.keys(bindings), code)(module, require, ...Object.values(bindings))
  return module.exports
}

const { createPmCursor, resetPmCursor, movePmCursor } = await load('components/ui/PmListControls.tsx')
const { projectSwitchPath } = await load('components/layout/officeProjectScope.ts')
const idPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i
const button = ({ children }) => h('button', null, children)

async function panel(role) {
  let params, results, submissions, cursor, pagination, request, w24
  let detail
  const session = role === 'SUPERVISOR' ? supervisor : manager
  const bindings = {
    useState: initial => [cursor ??= initial(), next => { cursor = next }],
    useLayoutEffect() {}, useRef,
    useShallow: selector => selector,
    useAuthStore: () => session,
    selectPm12Session() {},
    RoleCode: { SUPERVISOR: 'SUPERVISOR' },
    useSearchParams: () => [params, () => {}],
    useQueryClient: () => ({}),
    useLocation: () => ({}),
    useNavigate: () => () => {},
    submissionKey: (...scope) => ['submissions', ...scope],
    supervisorPackageService: { list: (...args) => args },
    pm12QueryOptions: (actor, operation, input) => ({ actor, operation, input }),
    useInfiniteQuery: options => { w24 = options; return { data: { pages: [{ items: submissions }] } } },
    useQuery: options => {
      request = options
      if (!options.actor) return {}
      const page = { items: results, nextCursor: 'cursor+/==' }
      return { data: options.select?.(page) ?? page }
    },
    createPmCursor, resetPmCursor,
    PmCursorPagination: props => { pagination = props; return null },
    SelectProjectState: ({ description }) => h('p', null, description),
    NoSearchResultsState: () => h('p', null, 'No matches'),
    EmptyState: ({ title }) => h('p', null, title),
    Link: ({ to, children }) => h('a', { href: to }, children),
    Button: button,
    repairId: value => idPattern.test(value ?? ''),
    PmRepairDetail: props => { detail = props; return null },
    Heading: ({ title, actions }) => h('header', null, h('h1', null, title), actions),
    Status: ({ value }) => h('span', null, value),
    dateLabel: () => '—',
    control: '', mono: '', muted: '', panel: '', split: '',
    states: {},
  }
  const Component = role === 'SUPERVISOR'
    ? (await load('pages/(sup)/evidence-closeout/SupervisorAcceptanceList.tsx', bindings)).SupervisorAcceptanceList
    : (await load('pages/(pm)/repair-proposals/PmRepairWorkspace.tsx', bindings)).PmRepairWorkspace

  return {
    render(search, fixtures = {}) {
      params = new URLSearchParams(search)
      results = fixtures.results ?? []
      submissions = fixtures.submissions ?? []
      pagination = detail = undefined
      const html = renderToStaticMarkup(h(Component, { session }))
      return { html, request, w24, detail }
    },
    next() {
      const { state, nextCursor, rowCount, onChange } = pagination
      onChange(state, movePmCursor(state, state, 'next', { cursor: nextCursor, rowCount }))
    },
  }
}

test('Supervisor searches outside the W24 page and preserves both R4 detail destinations', async () => {
  const view = await panel('SUPERVISOR')
  const noProject = view.render('projectId=ALL&q=some-id')
  assert.equal(noProject.request.actor, null)
  assert.equal(noProject.w24.enabled, false)
  assert.match(noProject.html, /trên thanh đầu trang/u)

  const w24 = view.render('projectId=' + project, { submissions: [{ packageId: normal, kind: 'NORMAL', state: 'SUBMITTED' }] })
  assert.equal(w24.w24.enabled, true)
  assert.deepEqual(w24.w24.queryFn({ pageParam: 'w24-next', signal: undefined }), [project, 'w24-next', undefined])
  assert.equal(w24.request.actor, null)
  assert.match(w24.html, /\/sup\/proposals\//)

  const search = 'projectId=' + project + '&q=+defect-id+&status=SUBMITTED'
  const fixture = { results: [{ projectId: project, packageId: fast, kind: 'FAST_TRACK_ONLY', state: 'SUBMITTED' }] }
  const first = view.render(search, fixture)
  assert.equal(first.w24.enabled, false)
  assert.deepEqual(first.request.actor, supervisor)
  assert.equal(first.request.operation, 'SearchOperationsPackages')
  assert.deepEqual(first.request.input, { projectId: project, search: 'defect-id', state: 'SUBMITTED', cursor: undefined, limit: 25 })
  assert.match(first.html, /<th[^>]*>STT<\/th>/)
  assert.match(first.html, new RegExp('/sup/acceptance/' + fast + '\\?projectId=' + project + '&amp;source=r4'))
  assert.match(first.html, /\/sup\/acceptance\?source=legacy/)
  assert.doesNotMatch(first.html, new RegExp(normal))
  view.next()
  assert.equal(view.render(search, fixture).request.input.cursor, 'cursor+/==')
  assert.equal(view.render(search.replace('SUBMITTED', 'CLOSED')).request.input.cursor, undefined)
})

test('PM uses only the header scope, and a project switch drops detail and resets pagination', async () => {
  const view = await panel('PROJECT_MANAGER')
  for (const scope of ['', 'ALL', 'invalid']) {
    const missing = view.render('projectId=' + scope + '&repairPackageId=' + normal)
    assert.equal(missing.request.actor, null)
    assert.equal(missing.detail, undefined)
    assert.match(missing.html, /trên thanh đầu trang/u)
    assert.doesNotMatch(missing.html, /Lập kế hoạch/u)
  }
  const search = 'projectId=' + project + '&status=APPROVED&kind=NORMAL'
  const fixture = { results: [{ projectId: project, packageId: normal, kind: 'NORMAL', state: 'APPROVED' }] }
  const first = view.render(search, fixture)
  assert.deepEqual(first.request.actor, manager)
  assert.equal(first.request.operation, 'SearchOperationsPackages')
  assert.equal(first.request.input.projectId, project)
  assert.equal(first.request.input.state, 'APPROVED')
  assert.equal(first.request.input.kind, 'NORMAL')
  assert.match(first.html, /<th[^>]*>STT<\/th>/)
  assert.equal((first.html.match(/<select\b/g) ?? []).length, 2)
  assert.match(first.html, /legacy=1/)
  view.next()
  const open = search + '&repairPackageId=' + normal
  assert.equal(view.render(open, fixture).detail.id, normal)
  assert.equal(view.render(open, fixture).request.input.cursor, 'cursor+/==')
  const switched = projectSwitchPath('/pm/repair-batches', '?' + open, other)
  const next = view.render(switched.split('?')[1])
  assert.equal(next.request.input.projectId, other)
  assert.equal(next.request.input.cursor, undefined)
  assert.equal(next.detail, undefined)
})
