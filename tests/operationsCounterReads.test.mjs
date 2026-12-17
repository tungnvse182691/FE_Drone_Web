import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(pm)/dashboard/operationsCounterReads.ts', import.meta.url), 'utf8')
const modelSource = await readFile(new URL('../src/pages/(pm)/dashboard/operationsDashboardModel.ts', import.meta.url), 'utf8')
const moduleUrl = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
const model = await transform(modelSource, { loader: 'ts', format: 'esm' })
const replaced = source.replace(/^import .*from .*$/gm, line =>
  line.includes('./operationsDashboardModel') ? line.replace("'./operationsDashboardModel'", JSON.stringify(moduleUrl(model.code))) : '')
const { code } = await transform(replaced, { loader: 'ts', format: 'esm' })
const pm = [1, 'pm', 'PROJECT_MANAGER']
const sup = [2, 'sup', 'SUPERVISOR']
const signal = new AbortController().signal
let session
let items
const calls = []
globalThis.operationsCounterTest = {
  readPm12: async (operation, input, activeSignal) => {
    calls.push({ operation, input, signal: activeSignal })
    return { items, nextCursor: 'next-page' }
  },
  useAuthStore: { getState: () => session },
  selectPm12Session: state => state,
  RoleCode: { PROJECT_MANAGER: pm[2], SUPERVISOR: sup[2] },
}
const { readCounter } = await import(moduleUrl(
  'const { readPm12, useAuthStore, selectPm12Session, RoleCode } = globalThis.operationsCounterTest;\n' + code))

test('verification drilldown keeps ACTIVE history and project scope on every cursor', async () => {
  session = pm
  items = [
    { caseId: 'history', projectId: 'first', isHistorical: true },
    { caseId: 'other', projectId: 'second' },
    { caseId: 'active', projectId: 'first', caseCode: 'K7M3P', reportCode: 'AAAAA' },
  ]
  const page = await readCounter(pm, 'verificationCases', 'first', 'cursor+1', signal)
  assert.deepEqual(calls.at(-1), {
    operation: 'searchProjectVerificationInbox',
    input: { projectId: 'first', cursor: 'cursor+1', limit: 25, history: 'ACTIVE' },
    signal,
  })
  assert.equal(page.nextCursor, 'next-page')
  assert.deepEqual(page.items.map(({ id, code, href }) => [id, code, href]),
    [['active', 'K7M3P', '/pm/ai-inbox?projectId=first&record=operations&caseId=active']])
})

test('PM drilldowns use verified road defects and reviewable pending results', async () => {
  session = pm
  items = [
    { defectId: 'patch', status: 'VERIFIED', projectId: 'first', typeCode: 'REPAIR_PATCH' },
    { defectId: 'valid', status: 'VERIFIED', projectId: 'first', typeCode: 'CRACK', defectCode: 'K7M3P' },
  ]
  const defects = await readCounter(pm, 'verifiedDefects', 'first', undefined, signal)
  assert.equal(calls.at(-1).input.status, 'VERIFIED')
  assert.deepEqual(defects.items.map(row => row.id), ['valid'])
  items = [
    { resultId: 'old', state: 'ACCEPTED', canReview: false, projectId: 'first' },
    { resultId: 'pending', taskId: 'task', state: 'PENDING_PM', canReview: true, projectId: 'first' },
  ]
  const results = await readCounter(pm, 'pendingResults', 'first', undefined, signal)
  assert.equal(calls.at(-1).input.canReview, true)
  assert.deepEqual(results.items.map(row => row.href),
    ['/pm/fast-track?projectId=first&view=results&resultId=pending&resultTaskId=task'])
})

test('supervisor drilldowns require the matching package state and waiting role', async () => {
  session = sup
  items = [
    { packageId: 'outside', state: 'SUBMITTED', waitingFor: 'SUPERVISOR', projectId: 'other' },
    { packageId: 'pm', state: 'SUBMITTED', waitingFor: 'PROJECT_MANAGER', projectId: 'first' },
    { packageId: 'initial', state: 'SUBMITTED', waitingFor: 'SUPERVISOR', projectId: 'first', revision: 1 },
    { packageId: 'again', state: 'SUBMITTED', waitingFor: 'SUPERVISOR', projectId: 'first', revision: 2 },
    { packageId: 'accept', state: 'DISPATCHED', waitingFor: 'SUPERVISOR', projectId: 'first' },
  ]
  const approvals = await readCounter(sup, 'pendingApproval', 'first', undefined, signal)
  assert.equal(calls.at(-1).input.state, 'SUBMITTED')
  assert.deepEqual(approvals.items.map(row => row.label), ['Bản trình lần đầu', 'Bản trình lại'])
  const acceptance = await readCounter(sup, 'pendingAcceptance', 'first', undefined, signal)
  assert.equal(calls.at(-1).input.state, 'DISPATCHED')
  assert.deepEqual(acceptance.items.map(row => row.href), ['/sup/acceptance/accept?projectId=first&source=r4'])
})

test('wrong roles and stale sessions stop before a drilldown request', async () => {
  session = sup
  const requests = calls.length
  await assert.rejects(readCounter(sup, 'returnedPackages', 'first', undefined, signal))
  await assert.rejects(readCounter(pm, 'returnedPackages', 'first', undefined, signal))
  assert.equal(calls.length, requests)
})
