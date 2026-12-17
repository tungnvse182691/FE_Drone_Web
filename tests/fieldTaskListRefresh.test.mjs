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
    useState: initial => [state++ === 4 && options.page ? options.page : initial, () => {}],
    useEffect: () => {},
    useLayoutEffect: () => {},
    useRef: current => ({ current }),
    useSearchParams: () => [new URLSearchParams()],
    useNavigate: () => () => {},
    useLocation: () => ({}),
    useAuthStore: () => ({ authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }),
    RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER', SUPERVISOR: 'SUPERVISOR' },
    FieldTaskFilterResponseError: class extends Error {},
    isAxiosError,
    projectCatalogQuery: () => ({ queryKey: ['catalog'] }),
    fieldTaskService: { getTaskPage: () => probe() },
    useQueryClient: () => client,
    useQuery: config => config.queryKey[0] === 'catalog'
      ? { data: [{ id: 'first' }, { id: 'second' }] }
      : { data: { items: [], nextCursor: null }, error: options.error },
    FieldTasksHeader: () => null,
    MeasurementsTab: () => null,
    Icon: () => null,
  }
  new Function('module', ...Object.keys(dependencies), code)(module, ...Object.values(dependencies))
  return module.exports.LegacyFieldTasks()
}

function findFirstPageButton(node) {
  if (!React.isValidElement(node)) return undefined
  if (node.type === 'button' && node.props.children === 'Trang đầu') return node
  return React.Children.toArray(node.props.children).map(findFirstPageButton).find(Boolean)
}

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
  await findFirstPageButton(list).props.onClick()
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
