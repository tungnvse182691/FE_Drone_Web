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

async function panel(role, plans = false) {
  let params, results, cursor, pagination, request
  let detail
  const session = role === 'SUPERVISOR' ? supervisor : manager
  const bindings = {
    displayCode: (await load('pages/(pm)/repair-proposals/pmRepairControls.tsx')).displayCode,
    CrewActionDialog: ({ children }) => children(() => {}),
    ...await load('pages/(pm)/repair-proposals/PackageListFields.tsx', { control: '', ResultPhotoGallery: () => null }),

    PM_SEARCH_MAX_LENGTH: 255,
    projectCatalogOptions: () => ({}),
    useLayoutEffect() {}, useRef,
    useShallow: selector => selector,
    useAuthStore: () => session,
    selectPm12Session() {},
    RoleCode: { SUPERVISOR: 'SUPERVISOR' },
    useSearchParams: () => [params, (_, options) => { cursor = options.state }],
    useQueryClient: () => ({}),
    useLocation: () => ({ state: cursor }),
    useNavigate: () => () => {},
    pm12QueryOptions: (actor, operation, input) => ({ actor, operation, input }),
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
  const Component = plans
    ? (await load('pages/(sup)/proposal-approval/SupervisorPlanList.tsx', bindings)).SupervisorPlanList
    : role === 'SUPERVISOR'
    ? (await load('pages/(sup)/evidence-closeout/SupervisorAcceptanceList.tsx', bindings)).SupervisorAcceptanceList
    : (await load('pages/(pm)/repair-proposals/PmRepairWorkspace.tsx', bindings)).PmRepairWorkspace

  return {
    render(search, fixtures = {}) {
      params = new URLSearchParams(search)
      results = fixtures.results ?? []
      pagination = detail = undefined
      const html = renderToStaticMarkup(h(Component, { session }))
      return { html, request, detail }
    },
    next() {
      const { state, nextCursor, rowCount, onChange } = pagination
      onChange(state, movePmCursor(state, state, 'next', { cursor: nextCursor, rowCount }))
    },
  }
}

test('Supervisor opens submitted normal packages from the scoped proposal list', async () => {
  const view = await panel('SUPERVISOR', true)
  const page = view.render('projectId=' + project + '&state=SUBMITTED', { results: [
    { projectId: project, packageId: normal, packageCode: 'K7M3P', kind: 'NORMAL', state: 'SUBMITTED', revision: 2 },
  ] })
  assert.equal(page.request.input.kind, 'NORMAL')
  assert.equal(page.request.input.state, 'SUBMITTED')
  assert.match(page.html, new RegExp('/sup/proposals/' + normal + '\\?projectId=' + project))
})

test('Supervisor acceptance excludes submitted plans and links both eligible package kinds', async () => {
  const view = await panel('SUPERVISOR')
  const noProject = view.render('projectId=ALL&q=some-id')
  assert.equal(noProject.request.actor, null)
  assert.match(noProject.html, /trên thanh đầu trang/u)

  const unfiltered = view.render('projectId=' + project, { results: [
    { projectId: project, packageId: normal, packageCode: 'K7M3P', kind: 'NORMAL', state: 'APPROVED', revision: 2 },
    { projectId: project, packageId: other, packageCode: 'C2222', kind: 'NORMAL', state: 'SUBMITTED' },
    { projectId: project, packageId: fast, packageCode: null, kind: 'FAST_TRACK_ONLY', state: 'SUBMITTED' },
  ] })
  assert.equal(unfiltered.request.operation, 'SearchOperationsPackages')
  assert.doesNotMatch(unfiltered.html, /C2222/)
  for (const id of [normal, fast]) assert.match(unfiltered.html, new RegExp('/sup/acceptance/' + id))
  assert.match(unfiltered.html, />K7M3P<\/a>/)
  assert.match(unfiltered.html, />Gói sửa chữa<\/a>/)
  assert.match(unfiltered.html, /Bản 2/)
  assert.doesNotMatch(unfiltered.html, new RegExp('>' + normal + '<'))

  const search = 'projectId=' + project + '&search=+k7m3p+&state=SUBMITTED'
  const fixture = { results: [{ projectId: project, packageId: fast, packageCode: 'K7M3P', kind: 'FAST_TRACK_ONLY', state: 'SUBMITTED', waitingFor: 'SUPERVISOR' }] }
  const first = view.render(search, fixture)
  assert.deepEqual(first.request.actor, supervisor)
  assert.equal(first.request.operation, 'SearchOperationsPackages')
  assert.deepEqual(first.request.input, { projectId: project, search: 'k7m3p', state: 'SUBMITTED', kind: 'FAST_TRACK_ONLY', sort: undefined, queue: undefined, cursor: undefined, limit: 25 })
  assert.match(first.html, /<th[^>]*>STT<\/th>/)
  assert.match(first.html, new RegExp('/sup/acceptance/' + fast + '\\?projectId=' + project + '&amp;source=r4'))
  assert.match(first.html, /\/sup\/acceptance\?source=legacy/)
  assert.doesNotMatch(first.html, new RegExp(normal))
  view.next()
  assert.equal(view.render(search, fixture).request.input.cursor, 'cursor+/==')
  assert.equal(view.render(search.replace('k7m3p', 'aa222')).request.input.cursor, undefined)
  const dispatched = 'projectId=' + project + '&state=DISPATCHED'
  const waiting = { projectId: project, packageId: normal, packageCode: 'A2222', kind: 'NORMAL', state: 'DISPATCHED', waitingFor: 'SUPERVISOR' }
  const crew = { ...waiting, packageId: fast, packageCode: 'B2222', waitingFor: 'CREW' }
  const drilldown = view.render(dispatched, { results: [waiting] })
  assert.equal(drilldown.request.input.queue, 'pendingAcceptance')
  assert.equal(drilldown.request.input.state, undefined)
  assert.equal(drilldown.request.input.cursor, undefined)
  assert.match(drilldown.html, new RegExp('/sup/acceptance/' + normal))
  const submittedCrew = { ...crew, state: 'SUBMITTED', kind: 'FAST_TRACK_ONLY' }
  const emptyPage = view.render(search, { results: [submittedCrew] })
  assert.doesNotMatch(emptyPage.html, /B2222/)
  assert.match(emptyPage.html, /Trang này không có gói chờ Giám sát/)
  view.next()
  assert.equal(view.render(search, fixture).request.input.cursor, 'cursor+/==')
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
  const search = 'projectId=' + project + '&state=RETURNED&kind=NORMAL'
  const fixture = { results: [{ projectId: project, packageId: normal, packageCode: 'K7M3P', kind: 'NORMAL', state: 'RETURNED' }] }
  const first = view.render(search, fixture)
  assert.deepEqual(first.request.actor, manager)
  assert.equal(first.request.operation, 'SearchOperationsPackages')
  assert.equal(first.request.input.projectId, project)
  assert.equal(first.request.input.state, 'RETURNED')
  assert.match(first.html, />K7M3P<\/button>/)
  assert.doesNotMatch(first.html.replace(/ id="repair-(?:open|code)-[^"]+"/g, ''), new RegExp(normal))
  assert.equal(first.request.input.kind, 'NORMAL')
  assert.match(first.html, /<th[^>]*>STT<\/th>/)
  assert.equal((first.html.match(/<select\b/g) ?? []).length, 3)
  assert.doesNotMatch(first.html, /legacy=1/)
  view.next()
  const open = search + '&repairPackageId=' + normal
  assert.equal(view.render(open, fixture).detail.id, normal)
  assert.equal(view.render(open, fixture).detail.packageCode, 'K7M3P')
  assert.equal(view.render(open, fixture).request.input.cursor, 'cursor+/==')
  const switched = projectSwitchPath('/pm/repair-batches', '?' + open, other)
  const next = view.render(switched.split('?')[1])
  assert.equal(next.request.input.projectId, other)
  assert.equal(next.request.input.cursor, undefined)
  assert.equal(next.detail, undefined)
})
