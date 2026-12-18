import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { QueryClient } from '@tanstack/react-query'
import { AxiosError, isAxiosError } from 'axios'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

async function load(path, dependencies) {
  const source = await readFile(new URL('../src/' + path, import.meta.url), 'utf8')
  const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', 'React', ...Object.keys(dependencies), code)(module, React, ...Object.values(dependencies))
  return module.exports
}

const { crewProblem } = await load('api/services/crewTaskService.ts', { isAxiosError })
const workflow = await load('pages/(pm)/field-tasks/crewWorkflow.tsx', { crewProblem })
const task = { taskId: 'task', taskCode: 'CV01', routeId: 'route', state: 'OFFERED', kind: 'MEASURE', crewName: 'Crew A' }

async function renderList({ basePath = '/pm', error, cursor, query = '', rows = [task] } = {}) {
  const client = new QueryClient()
  const params = new URLSearchParams('projectId=project&' + query)
  if (cursor) params.set('cursor', cursor)
  const result = { client }
  const { CrewTaskList } = await load('pages/(pm)/field-tasks/CrewFieldTasks.tsx', {
    ...workflow, isAxiosError, useRef: current => ({ current }),
    Link: ({ to, children }) => React.createElement('a', { href: to }, children),
    Search: () => null, SlidersHorizontal: () => null, X: () => null,
    useSearchParams: () => [params, next => { result.next = next }],
    useQueryClient: () => client,
    crewTaskService: { tasks: (projectId, filters) => ({ projectId, filters }) },
    useQuery: config => {
      result.query = config
      return { data: { items: rows, nextCursor: null }, isSuccess: !error, error }
    },
  })
  result.tree = CrewTaskList({ projectId: 'project', scope: 'scope', basePath, routeNames: new Map([['route', 'R01']]) })
  result.html = renderToStaticMarkup(result.tree)
  return result
}

function button(node, text) {
  if (!React.isValidElement(node)) return undefined
  if (node.type === 'button' && node.props.children === text) return node
  return React.Children.toArray(node.props.children).map(child => button(child, text)).find(Boolean)
}

test('Trang đầu refreshes only the first page of the same filtered list', async () => {
  const view = await renderList({ cursor: 'later', query: 'state=OFFERED' })
  const later = view.query.queryKey
  const first = [...later.slice(0, -1), undefined]
  view.client.setQueryData(first, { items: [] })
  view.client.setQueryData(later, { items: [] })
  button(view.tree, 'Trang đầu').props.onClick()
  assert.equal(view.next.toString(), 'projectId=project&state=OFFERED')
  assert.equal(view.client.getQueryState(first).isInvalidated, true)
  assert.equal(view.client.getQueryState(later).isInvalidated, false)
  view.client.clear()
})

test('a denied read reports permission and keeps server detail when available', async () => {
  const denied = data => new AxiosError('Forbidden', 'ERR_BAD_REQUEST', undefined, undefined, { status: 403, data })
  const view = await renderList({ error: denied() })
  assert.match(view.html, /Bạn không có quyền đọc nhiệm vụ của dự án./)
  assert.doesNotMatch(view.html, /CV01/)
  assert.match((await renderList({ error: denied({ detail: 'Dự án đã khóa' }) })).html, /Dự án đã khóa/)
})

test('PM table and read-only SUP rows preserve scope, route and sort in detail links', async () => {
  for (const basePath of ['/pm', '/sup']) {
    const view = await renderList({ basePath, query: 'taskRoute=route&sort=dueAtDesc&kind=MEASURE', cursor: 'page' })
    assert.match(view.html, basePath === '/pm' ? /<table class="crew-table crew-task-table"/ : /<article class="sg-list-row ux-task"/)
    assert.ok(view.html.includes(basePath + '/field-tasks?projectId=project&amp;taskRoute=route&amp;sort=dueAtDesc&amp;kind=MEASURE&amp;cursor=page&amp;crewTaskId=task'))
    const { filters } = view.query.queryFn({})
    assert.equal(filters.routeId, 'route')
    assert.equal(filters.sort, 'dueAtDesc')
    assert.equal(filters.kind, 'MEASURE')
    button(view.tree, 'Xóa bộ lọc').props.onClick()
    assert.equal(view.next.toString(), 'projectId=project')
  }
})

test('no route is inferred from the only available route', async () => {
  const view = await renderList({ rows: [] })
  assert.equal(view.query.queryFn({}).filters.routeId, undefined)
  assert.match(view.html, /Chưa có công việc trong dự án/)
})

test('scoped task aliases open the canonical detail without choosing a project', async () => {
  const taskId = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'
  const projectId = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb'
  const params = new URLSearchParams({ taskId })
  const CrewFieldTasks = () => null
  const Navigate = () => null
  const { FieldTasks } = await load('pages/(pm)/FieldTasks.tsx', {
    CrewFieldTasks, Navigate, useSearchParams: () => [params],
    useAuthStore: selector => selector({ user: { role: 'PM' } }), RoleCode: { PROJECT_MANAGER: 'PM' },
  })
  assert.equal(FieldTasks().type, CrewFieldTasks)
  params.set('taskProjectId', projectId)
  assert.equal(FieldTasks().props.to, '?projectId=' + projectId + '&crewTaskId=' + taskId)
  params.delete('taskId')
  params.delete('taskProjectId')
  params.set('projectId', projectId)
  params.set('highlightCode', taskId)
  assert.equal(FieldTasks().props.to, '?projectId=' + projectId + '&crewTaskId=' + taskId)
})

test('crew titles preserve custom text but drop the imported kind/code placeholder', () => {
  const task = {kind: 'FIELD', taskCode: 'Q1234'}
  assert.equal(workflow.crewTitle({...task, title: 'FIELD ? Q1234'}), undefined)
  assert.equal(workflow.crewTitle({...task, title: 'Xác minh vị trí'}), 'Xác minh vị trí')
})
