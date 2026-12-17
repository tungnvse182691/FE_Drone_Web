import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { transform } from 'esbuild'
import React from 'react'

async function compile(path, loader) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader, format: 'cjs' })
  return dependencies => {
    const module = { exports: {} }
    new Function('module', ...Object.keys(dependencies), code)(module, ...Object.values(dependencies))
    return module.exports
  }
}

const createBell = await compile('../src/components/layout/NotificationBell.tsx', 'tsx')
const createInboxHooks = await compile('../src/hooks/useNotificationInbox.ts', 'ts')
const queryKey = ['notification-inbox', 1, 'pm', 'PROJECT_MANAGER']
const otherKey = ['notification-inbox', 2, 'sup', 'SUPERVISOR']
const serverTime = '2026-12-03T00:00:00Z'

function action({ nextCursor, unreadCount = 0, pending = false, operation = async () => 1, getHead } = {}) {
  const client = new QueryClient()
  const page = { items: [{ id: 'recent', read: true }], serverTime, nextCursor, unreadCount }
  const calls = []
  let actor = { isAuthenticated: true, authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }
  const historyKey = [...queryKey, 'history', nextCursor]
  const otherHistory = [...otherKey, 'history', nextCursor]
  client.setQueryData(historyKey, 'old history')
  client.setQueryData(otherHistory, 'other account history')
  const head = new QueryObserver(client, {
    queryKey, initialData: page, staleTime: Infinity,
    queryFn: async ({ signal }) => {
      calls.push(['get head'])
      return getHead ? getHead(signal, page) : page
    },
  })
  const unsubscribe = head.subscribe(() => {})
  let stateIndex = 0
  const PanelButton = () => null
  const useAuthStore = { getState: () => actor }
  const { refreshNotificationInbox, isCurrentNotificationScope } = createInboxHooks({ useAuthStore })
  const { NotificationBell } = createBell({
    React, PanelButton, Bell: () => null, Check: () => null, Link: () => null,
    useLocation: () => ({}), useQueryClient: () => client, useEffect: () => {},
    useRef: current => ({ current }),
    useState: initial => {
      const index = stateIndex++
      return [index === 0 ? true : initial, value => { if (index === 3 && value) calls.push(['error', value]) }]
    },
    useNotificationHead: () => ({ page, head: head.getCurrentResult(), queryKey }),
    useAuthStore,
    useToastStore: { getState: () => ({ show: (...params) => calls.push(params) }) },
    notificationTime: () => '', notificationTitle: () => '', notificationError: error => error.message,
    notificationService: {
      hasPendingBatch: () => pending, hasPendingRead: () => false,
      markAllRead: cutoff => { calls.push(['read batch', cutoff]); return operation() },
    },
    refreshNotificationInbox, isCurrentNotificationScope,
  })
  function find(node) {
    if (!React.isValidElement(node)) return undefined
    if (node.type === PanelButton && node.props.children === 'Đánh dấu cả hộp thư đã đọc') return node
    if (node.type === PanelButton && node.props.children === 'Đối soát đọc cả hộp thư') return node
    return React.Children.toArray(node.props.children).map(find).find(Boolean)
  }
  return {
    button: find(NotificationBell({ inboxPath: '/pm/notifications' })), calls,
    history: () => client.getQueryData(historyKey), otherHistory: () => client.getQueryData(otherHistory),
    refetch: () => head.refetch(),
    switchAccount: () => { actor = { isAuthenticated: true, authEpoch: 2, user: { id: 'sup', role: 'SUPERVISOR' } } },
    cleanup: () => { unsubscribe(); client.clear() },
  }
}

test('bulk read covers older pages and refreshes the shared head and current history', async t => {
  const fixture = action({ nextCursor: 'older', unreadCount: 42, operation: async () => 42 })
  t.after(fixture.cleanup)
  assert.equal(fixture.button.props.disabled, false)
  await fixture.button.props.onClick()
  assert.deepEqual(fixture.calls[0], ['read batch', serverTime])
  assert.ok(fixture.calls.some(call => call[0] === 'success' && /42/.test(call[1])))
  assert.equal(fixture.calls.filter(call => call[0] === 'get head').length, 1)
  assert.equal(fixture.history(), undefined)
  assert.equal(fixture.otherHistory(), 'other account history')
})

test('a read batch can be reconciled after failure even when the loaded inbox is exhausted', async t => {
  const noUnread = action({ nextCursor: 'older', unreadCount: 0 })
  t.after(noUnread.cleanup)
  assert.equal(noUnread.button.props.disabled, true)
  const exhausted = action()
  t.after(exhausted.cleanup)
  assert.equal(exhausted.button.props.disabled, true)
  const fixture = action({ pending: true, operation: async () => { throw new Error('Không xác nhận được') } })
  t.after(fixture.cleanup)
  assert.equal(fixture.button.props.children, 'Đối soát đọc cả hộp thư')
  assert.equal(fixture.button.props.disabled, false)
  await fixture.button.props.onClick()
  assert.deepEqual(fixture.calls, [['read batch', serverTime], ['error', 'Không xác nhận được'], ['get head']])
})

test('completion in a previous account does not toast or refresh for the current account', async t => {
  let complete
  const fixture = action({ nextCursor: 'older', unreadCount: 1, operation: () => new Promise(resolve => { complete = resolve }) })
  t.after(fixture.cleanup)
  const run = fixture.button.props.onClick()
  fixture.switchAccount()
  complete(1)
  await run
  assert.deepEqual(fixture.calls, [['read batch', serverTime]])
  assert.equal(fixture.otherHistory(), 'other account history')
})

test('a poll started before bulk read is canceled before refetching the updated head', async t => {
  let firstSignal
  const fixture = action({ nextCursor: 'older', unreadCount: 1, getHead: (signal, page) => {
    if (firstSignal) return page
    firstSignal = signal
    return new Promise(() => {})
  } })
  t.after(fixture.cleanup)
  const poll = fixture.refetch()
  await fixture.button.props.onClick()
  await poll
  assert.equal(firstSignal.aborted, true)
  assert.equal(fixture.calls.filter(call => call[0] === 'get head').length, 2)
})
