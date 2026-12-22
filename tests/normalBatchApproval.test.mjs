import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

async function load(path, deps) {
  const src = await readFile(new URL('../src/' + path, import.meta.url), 'utf8')
  const { code } = await transform(src.replace(/^import .+$/gm, ''), { loader: 'tsx', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', ...Object.keys(deps), code)(module, ...Object.values(deps))
  return module.exports
}
const dialog = 'pages/(sup)/proposal-approval/NormalBatchApprovalDialog.tsx'
const row = id => ({
  point: { defectId: id },
  items: [{ pkg: { id: 'pkg' + id, projectId: 'p', defectId: id },
    item: { id, projectId: 'p', defectId: id, version: 'v1', mode: 'Normal', state: 'AwaitingApproval', obligationId: 'o' } }],
})
const auth = { getState: () => ({ authEpoch: 1, user: { id: 'sup', role: 'SUPERVISOR' } }) }

test('batch excludes conflicts, different projects, Fast Track and completed decisions', async () => {
  const { batchApprovalTargets } = await load(dialog, {})
  const rows = ['a','b','c','d','e'].map(row)
  rows[0].items.push(rows[0].items[0])
  rows[1].items[0].item.projectId = 'other'
  rows[2].items[0].item.mode = 'FastTrack'
  rows[3].items[0].item.state = 'ReadyToAssign'
  assert.deepEqual(batchApprovalTargets('p', rows).map(t => t.label), ['Điểm 5'])
})

test('approval rejects changed version and retry after receipt only reads back', async () => {
  let stored, posts = 0
  const item = row('a').items[0].item
  const approved = { ...item, state: 'ReadyToAssign', version: 'v2' }
  const { repairWorkflowService: service } = await load('api/services/repairWorkflowService.ts', {
    useAuthStore: auth, crypto: { randomUUID: () => 'key' },
    sessionStorage: { getItem: () => stored, setItem: (_, v) => { stored = v }, removeItem: () => { stored = null } },
    apiClient: { post: async () => { posts++; return { data: approved } } },
  })
  const decide = () => service.decide('p', 'pkga', 'a', 'approve', 'ok', item)
  service.detail = async () => ({ ...item, version: 'changed' })
  await assert.rejects(decide, /đã thay đổi/)
  assert.equal(posts, 0)
  service.detail = async () => item
  await assert.rejects(decide, /GET/)
  service.detail = async () => approved
  await decide()
  assert.equal(posts, 1)
  assert.equal(stored, null)
})

test('SUP unchecks one item, stops on error, then resumes without resending approved items', async () => {
  const calls = [], slots = []
  let cursor = 0
  const { batchApprovalTargets, NormalBatchApprovalDialog } = await load(dialog, {
    React: { createElement: (tag, props, ...children) => ({ tag, props, children }) },
    AppDialog: 'dialog', Link: 'link', Button: 'button', RgTextarea: 'textarea',
    useState(initial) {
      const i = cursor++
      if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial
      return [slots[i], v => { slots[i] = typeof v === 'function' ? v(slots[i]) : v }]
    },
    useEffect() {}, useRef: current => ({ current }), useCaseNavigationState() {},
    useAuthStore: auth, RoleCode: { SUPERVISOR: 'SUPERVISOR' }, unifiedError: e => e.message,
    useToastStore: { getState: () => ({ success() {}, warning() {} }) },
    repairWorkflowService: { pending: () => null, async decide(p, pkg, id, action, reason) {
      assert.equal(reason, 'ok')
      calls.push(id)
      if (calls.length === 2) throw Error('timeout')
    } },
  })
  const targets = batchApprovalTargets('p', ['a','b','c','d'].map(row))
  function render() {
    cursor = 0
    const flatten = node => node?.tag ? [node, ...node.children.flat().flatMap(flatten)] : []
    return flatten(NormalBatchApprovalDialog({ projectId: 'p', targets, onChange() {} }))
  }
  render().filter(n => n.tag === 'input')[2].props.onChange({ target: { checked: false } })
  render().find(n => n.tag === 'textarea').props.onChange({ target: { value: 'ok' } })
  const submit = () => render().find(n => n.props?.variant === 'primary').props.onClick()
  await submit()
  assert.deepEqual(calls, ['a', 'c'])
  await submit()
  assert.deepEqual(calls, ['a', 'c', 'c', 'd'])
})
