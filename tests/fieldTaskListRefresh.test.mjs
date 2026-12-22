import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { AxiosError, isAxiosError } from 'axios'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const source = await readFile(new URL('../src/pages/(pm)/FieldTasks.tsx', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })

function renderList(probe, client, options = {}) {
  const module = { exports: {} }
  let state = 0
  const dependencies = {
    React,
    useState: initial => [state++ === 3 && options.page ? options.page : initial, () => {}],
    useEffect: () => {},
    useLayoutEffect: () => {},
    useRef: current => ({ current }),
    useSearchParams: () => [new URLSearchParams(options.params), options.setParams],
    useNavigate: () => () => {},
    useLocation: () => ({}),
    useAuthStore: Object.assign(() => ({ authEpoch: 1, user: { id: 'pm', role: options.role ?? 'PROJECT_MANAGER' } }),
      { getState: () => ({ authEpoch: 1 }) }),
    useGroupScope: projectId => ({ key: ['defect-groups', 1, 'pm', 'PROJECT_MANAGER', projectId] }),
    RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER', SUPERVISOR: 'SUPERVISOR' },
    FieldTaskFilterResponseError: class extends Error {},
    isAxiosError,
    projectCatalogQuery: () => ({ queryKey: ['catalog'] }),
    fieldTaskService: { getTaskPage: () => probe() },
    useQueryClient: () => client,
    useQuery: config => config.queryKey[0] === 'catalog'
      ? { data: [{ id: 'first' }, { id: 'second' }] }
      : { data: { items: [], nextCursor: null }, error: options.error },
    Button: 'button',
    FieldTasksHeader: ({ actions }) => actions,
    MeasurementsTab: () => null,
    Icon: () => null,
  }
  new Function('module', ...Object.keys(dependencies), code)(module, ...Object.values(dependencies))
  const view = module.exports.FieldTasks()
  return options.detail ? findElement(view, dependencies.MeasurementsTab) : view
}

function findElement(node, type, children) {
  if (!React.isValidElement(node)) return undefined
  if (node.type === type && (children === undefined || node.props.children === children)) return node
  return React.Children.toArray(node.props.children).map(child => findElement(child, type, children)).find(Boolean)
}

test('SUP opens batch approval for the current project from the task header', () => {
  let params
  const view = renderList(() => {}, new QueryClient(), {
    role: 'SUPERVISOR', params: { projectId: 'first' }, setParams: next => { params = next },
  })
  const header = React.Children.toArray(view.props.children).find(child => child.props?.actions)
  assert.match(renderToStaticMarkup(header), /Duyệt theo lô NORMAL/)
  header.props.actions.props.onClick()
  assert.equal(params.get('projectId'), 'first')
  assert.equal(params.get('tab'), 'GROUPS')
})

test('Trang đầu reads the first page again and leaves other pages cached', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })
  const prefix = ['field-task-page', '1:pm:PROJECT_MANAGER']
  const first = [...prefix, 'first', undefined, '', undefined]
  const later = [...prefix, 'second', undefined, '', undefined]
  let firstReads = 0
  const queryFn = async () => { firstReads++; return { items: [], nextCursor: null } }
  const scope = JSON.stringify(['1:pm:PROJECT_MANAGER', 'ALL', 'ALL', ''])
  await client.fetchQuery({ queryKey: first, queryFn })
  client.setQueryData(later, { items: [], nextCursor: null })

  const list = renderList(queryFn, client, { page: { scope, index: 1, previous: [] } })
  await findElement(list, 'button', 'Trang đầu').props.onClick()
  const observer = new QueryObserver(client, { queryKey: first, queryFn })
  const unobserve = observer.subscribe(() => {})
  try {
    await observer.getCurrentQuery().promise
    assert.equal(firstReads, 2)
    assert.equal(client.getQueryState(later).isInvalidated, false)
  } finally {
    unobserve()
    client.clear()
  }
})

test('the list gives a project permission message for a denied task read', () => {
  const error = new AxiosError('Forbidden', 'ERR_BAD_REQUEST', undefined, undefined, { status: 403 })
  const view = renderList(() => {}, new QueryClient(), { error })
  const html = renderToStaticMarkup(view)
  assert.match(html, /Bạn không có quyền đọc nhiệm vụ của dự án\./)
})

test('a task change invalidates its project batches and leaves memberships and other projects cached', () => {
  const client = new QueryClient()
  const projectId = '11111111-1111-1111-1111-111111111111'
  const taskId = '22222222-2222-2222-2222-222222222222'
  const groupKey = ['defect-groups', 1, 'pm', 'PROJECT_MANAGER', projectId]
  const expected = [[...groupKey, 'batch', 'detail'], [...groupKey, 'batches', 'group'],
    ['field-task-page', '1:pm:PROJECT_MANAGER', projectId]]
  const unrelated = [[...groupKey, 'active-memberships'],
    ['defect-groups', 1, 'pm', 'PROJECT_MANAGER', 'other-project', 'batch', 'detail']]
  for (const key of [...expected, ...unrelated]) client.setQueryData(key, {})
  const view = renderList(() => {}, client, { detail: true, params: { projectId, taskId } })
  view.props.onTaskChanged(projectId)
  for (const key of expected) assert.equal(client.getQueryState(key).isInvalidated, true)
  for (const key of unrelated) assert.equal(client.getQueryState(key).isInvalidated, false)
  client.clear()
})
