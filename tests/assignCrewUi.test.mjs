import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const source = await readFile(new URL('../src/pages/(pm)/AssignCrew.tsx', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })
const module = { exports: {} }
const timeModule = { exports: {} }
const timeSource = await readFile(new URL('../src/utils/fieldDueAt.ts', import.meta.url), 'utf8')
new Function('module', (await transform(timeSource, { loader: 'ts', format: 'cjs' })).code)(timeModule)
const deadlineModule = { exports: {} }
const deadlineSource = await readFile(new URL('../src/utils/taskDeadline.ts', import.meta.url), 'utf8')
new Function('module', 'require', (await transform(deadlineSource, { loader: 'ts', format: 'cjs' })).code)(deadlineModule, () => timeModule.exports)
const displayCodes = { exports: {} }
const displayCodeSource = await readFile(new URL('../src/utils/shortDisplayCodes.ts', import.meta.url), 'utf8')
new Function('module', (await transform(displayCodeSource, { loader: 'ts', format: 'cjs' })).code)(displayCodes)
const Card = ({ children }) => React.createElement('div', null, children)
const Button = ({ children, disabled }) => React.createElement('button', { disabled }, children)
let initialItems
let initialSelection
let initialResults
let initialCrews = []
let stateIndex
let workflow
let stateUpdates
const useState = (initial) => {
  const index = stateIndex++
  const seeded = new Map([
    [0, initialItems], [1, false], [3, initialSelection], [4, initialCrews],
    [7, { status: 'ready', sources: [{ id: 'source', label: 'Nguồn đã xác nhận' }], issues: [] }],
    [8, 'source'], [9, initialResults],
  ])
  if (workflow) {
    const values = new Map([[4, [{ id: 'crew', name: 'Crew' }]], [5, 'crew'], [7, { status: 'ready', sources: [{ id: 'source', pins: { sourceKind: 'REPORTER' } }], issues: [] }], [10, 'An toàn']])
    const value = values.get(index) ?? seeded.get(index) ?? initial
    return [typeof value === 'function' ? value() : value, next => stateUpdates.set(index, next)]
  }
  return React.useState(seeded.has(index) ? seeded.get(index) : initial)
}
const useAuthStore = select => select(useAuthStore.getState())
useAuthStore.getState = () => ({ authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } })
const queryClient = {}
const dependencies = {
  RepairLocationPanel: () => null,
  shortDisplayCode: displayCodes.exports.shortDisplayCode,
  shortDisplayCodes: displayCodes.exports.shortDisplayCodes,
  Link: ({ to, children }) => React.createElement('a', { href: to }, children),
  CopyButton: ({ value, label }) => React.createElement('button', { 'data-copy-value': value }, label),
  React, useState, useEffect: (...args) => { if (!workflow) React.useEffect(...args) },
  useRef: initial => workflow ? { current: initial } : React.useRef(initial), Card, Button,
  InputField: () => null, useSearchParams: () => [new URLSearchParams({ projectId: 'project' })],
  CaseNavigationGuard: ({ children }) => children,
  useCaseNavigationState: () => {},
  useNavigate: () => (...args) => workflow.calls.push(['navigate', ...args]),
  useToastStore: () => Object.fromEntries(['success', 'warning', 'error'].map(level => [level, message => workflow.calls.push([level, message])])),
  useSubmitGuard: () => ({ acquire: () => true, release: () => {} }), useAuthStore,
  useQueryClient: () => queryClient,
  invalidateRepairWorkflow: (client, ...scope) => {
    assert.equal(client, queryClient)
    workflow.calls.push(['invalidate', ...scope])
  },
  repairService: {
    assignNormalItem: () => workflow.completion,
    reconcileNormalAssignment: () => workflow.completion,
    pendingNormalAssignments: () => workflow.pending,
    fetchAssignableItems: async () => [],
  },
  fieldTimeInput: () => '2027-01-01',
  validateFutureDueAt: dueAt => deadlineModule.exports.validateFutureDueAt(dueAt, Date.parse('2026-12-01T00:00:00Z')),
  dueAtValidationMessage: () => '',
  Users2: () => null, ClipboardCheck: () => null, ShieldAlert: () => null,
}
new Function('module', ...Object.keys(dependencies), code)(module, ...Object.values(dependencies))

function render(items, selection, results = []) {
  initialItems = items
  initialSelection = selection
  initialResults = results
  stateIndex = 0
  return renderToStaticMarkup(React.createElement(module.exports.AssignCrew))
}

test('the assignment action is absent when a previously selected item is no longer assignable', () => {
  assert.doesNotMatch(render([], 'project:item'), /Ban Hành Lệnh Giao Việc/)
})

const ready = { projectId: 'project', projectName: 'Kênh Đông', packageId: 'package', itemId: 'item', itemCode: 'ITEM-A', mode: 'Normal' }
test('a selected ready item shows its assignment action and no generated package code', () => {
  const html = render([ready], 'project:item')
  assert.match(html, /ITEM-A \(Sửa chữa thường\)/)
  assert.doesNotMatch(html, /Kênh Đông/)
  assert.match(html, /Ban Hành Lệnh Giao Việc/)
})

test('pending readback blocks only that item and stays available when another item is selected', () => {
  const pending = { ...ready, taskId: 'task', crewName: 'Crew', state: 'pending' }
  const selector = /<button disabled="">Ban Hành Lệnh Giao Việc<\/button>/
  assert.match(render([ready], 'project:item', [pending]), selector)
  const other = { ...ready, itemId: 'other' }
  const html = render([ready, other], 'project:other', [pending])
  assert.match(html, /Đối chiếu lại/)
  assert.doesNotMatch(html, selector)
  assert.match(html, /<button>Ban Hành Lệnh Giao Việc<\/button>/)
})

test('a pending command without a receipt offers reconciliation without showing an empty task ID', () => {
  const pending = { ...ready, taskId: null, crewName: 'Crew', state: 'pending' }
  const html = render([], '', [pending])
  assert.match(html, /Đối chiếu lại/)
  assert.doesNotMatch(html, /Mã nhiệm vụ|Xem nhiệm vụ|Ban Hành Lệnh Giao Việc/)
})

function findElement(node, matches) {
  if (!React.isValidElement(node)) return
  if (matches(node)) return node
  return React.Children.toArray(node.props.children).map(child => findElement(child, matches)).find(Boolean)
}

for (const action of ['submit', 'reconcile']) {
  for (const outcome of ['confirmed', 'unresolved']) {
    test(`${action} ${outcome} only exposes a confirmed task after successful readback`, async () => {
      const pending = { ...ready, taskId: null, crewName: 'Crew', state: 'pending' }
      stateUpdates = new Map()
      let settle
      workflow = { calls: [], pending: [pending], completion: new Promise((resolve, reject) => { settle = outcome === 'confirmed' ? resolve : reject }) }
      try {
        initialItems = [ready]
        initialSelection = 'project:item'
        initialResults = action === 'reconcile' ? [pending] : []
        stateIndex = 0
        const tree = module.exports.AssignCrew().props.children.type()
        const run = action === 'submit'
          ? findElement(tree, element => element.type === 'form').props.onSubmit({ preventDefault() {} })
          : findElement(tree, element => element.props.children === 'Đối chiếu lại').props.onClick()
        assert.deepEqual(workflow.calls, [])
        settle(outcome === 'confirmed' ? { taskId: 'task' } : new Error('Readback unavailable'))
        await run
        await new Promise(resolve => setImmediate(resolve))
        if (outcome === 'confirmed') {
          assert.deepEqual(workflow.calls, [['invalidate', 1, 'pm', 'PROJECT_MANAGER', 'project']])
          assert.ok([...stateUpdates.values()].some(value => value?.taskId === 'task' && value.itemId === 'item'))
        } else {
          assert.ok(![...stateUpdates.values()].some(value => value?.taskId))
          assert.equal(workflow.calls.length, 1)
          assert.equal(workflow.calls[0][0], action === 'submit' ? 'warning' : 'error')
        }
      } finally {
        workflow = undefined
      }
    })
  }
}

test('assignment receipts display the short task ID and copy its complete value', () => {
  const taskId = '0012abcd-1234-4567-8910-abcdef123456'
  const html = render([], '', [{ ...ready, taskId, crewName: 'Crew', state: 'pending' }])
  assert.match(html, /TASK-0012ABCD/)
  assert.ok(html.includes('data-copy-value="' + taskId + '"'))
})
test('duplicate crew names show distinct choices and the list identifies each real ID', () => {
  const a = '0012abcd-1234-4567-8910-abcdef123456'
  const b = '0212abcd-1234-4567-8910-abcdef123456'
  initialCrews = [{ id: a, name: 'Tổ A' }, { id: b, name: 'Tổ A' }]
  try {
    const html = render([ready], 'project:item')
    assert.match(html, /Tổ A · CREW-0012ABCD/)
    assert.match(html, /Tổ A · CREW-0212ABCD/)
    assert.ok(html.includes('value="' + a + '"'))
    assert.ok(html.includes('value="' + b + '"'))
  } finally {
    initialCrews = []
  }
})
