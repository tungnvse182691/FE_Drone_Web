import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: ['src/features/dispatch/dispatchInbox.ts'],
  bundle: true,
  define: { 'import.meta.env': '{}' },
  format: 'esm',
  write: false,
})
const { validRoutingSearch, dispatchRoute, inboxInput, inboxRows, reportHref } =
  await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const caseId = '10000000-0000-4000-8000-000000000001'
const reportA = '10000000-0000-4000-8000-000000000002'
const reportB = '10000000-0000-4000-8000-000000000003'

test('routing inbox leaves the default sort to the API and omits blank search', () => {
  assert.deepEqual(inboxInput('  ', 'unknown'), { limit: 20 })
  assert.deepEqual(inboxInput('  RG-123 ', 'reportCountDesc'), {
    limit: 20, search: 'RG-123', sort: 'reportCountDesc',
  })
})

test('canonical and command-palette URLs resolve to the same report and retain queue filters', () => {
  const filters = new URLSearchParams('q=RG-123&sort=reportCountDesc')
  const canonical = reportHref(caseId, reportB, filters)
  const legacy = new URLSearchParams({
    q: 'RG-123', sort: 'reportCountDesc', caseId, reportId: reportB, record: 'operations',
  })
  assert.equal(canonical, `/sup/cases/${caseId}?q=RG-123&sort=reportCountDesc&reportId=${reportB}`)
  assert.deepEqual(dispatchRoute('/sup/ai-inbox', undefined, legacy), { redirect: canonical })
  assert.deepEqual(dispatchRoute('/sup/cases', undefined, legacy), { redirect: canonical })
  assert.deepEqual(dispatchRoute(`/sup/cases/${caseId}`, caseId, new URL(canonical, 'https://example.test').searchParams), {
    caseId, reportId: reportB, filters,
  })
  assert.deepEqual(dispatchRoute(`/sup/cases/${caseId}`, caseId, new URLSearchParams()), {
    redirect: `/sup/history?caseId=${caseId}`,
  })
})

test('cursor pages retain distinct reports from the same case and drop overlapping rows', () => {
  const rows = [reportA, reportB].map(reportId => ({ caseId, reportId, state: 'AWAITING_ROUTING' }))
  assert.deepEqual(inboxRows([{ items: [rows[0]] }, { items: rows }]), rows)
  assert.equal(inboxRows([{ items: [{ caseId, state: 'AWAITING_ROUTING' }] }]), null)
  assert.equal(inboxRows([{ items: [{ ...rows[0], state: 'WAITING_REPORTER' }] }]), null)
})

test('routing search accepts display codes and hexadecimal fragments only', () => {
  for (const text of ['', ' ABCDE ', 'zzzzz', 'SB3VK', reportA, 'de-ad', '0']) assert.ok(validRoutingSearch(text))
  for (const text of ['N0ZZZ', 'RG-QA-NO-MATCH-11234', '---', 'a'.repeat(81)]) assert.equal(validRoutingSearch(text), false)
})
