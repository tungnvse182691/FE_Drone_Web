import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { QueryClient, QueryObserver, queryOptions } from '@tanstack/react-query'

const source = await readFile(new URL('../src/api/services/caseReportQueries.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'cjs' })
const module = { exports: {} }
new Function('module', 'queryOptions', code)(module, queryOptions)
const {
  caseReportPhotoQuery, caseReportProgressQuery, resetCaseReportMembership,
  refreshCaseInbox, refreshCaseReportProgress,
} = module.exports
const drawer = await readFile(new URL('../src/pages/(pm)/ai-review/drawerPresentation.ts', import.meta.url), 'utf8')
const { code: drawerCode } = await transform(drawer, { loader: 'ts', format: 'esm' })
const { drawerReportPhone, drawerReportLabel } = await import(`data:text/javascript,${encodeURIComponent(drawerCode)}`)

test('an authorized phone value is shown regardless of the verification flag', () => {
  const reporterPhoneNumber = '0000000000'
  assert.equal(drawerReportPhone({ reporterPhoneNumber, reporterPhoneNumberConfirmed: true }), '0000000000 · Đã xác minh')
  assert.equal(drawerReportPhone({ reporterPhoneNumber, reporterPhoneNumberConfirmed: false }), '0000000000 · Chưa xác minh')
  assert.equal(drawerReportPhone({ reporterPhoneNumber }), reporterPhoneNumber)
  assert.equal(drawerReportPhone({ reporterPhoneNumber: null }), null)
})

test('the same evidence gets a different photo cache key when its file or version changes', () => {
  const evidence = { evidenceId: 'evidence', fileId: 'file', fileVersion: 'v1', contentPath: '/content' }
  const key = caseReportPhotoQuery(1, 'case', 'report', evidence).queryKey
  assert.notDeepEqual(caseReportPhotoQuery(2, 'case', 'report', evidence).queryKey, key)
  assert.notDeepEqual(caseReportPhotoQuery(1, 'case', 'report', { ...evidence, fileId: 'replacement' }).queryKey, key)
  assert.notDeepEqual(caseReportPhotoQuery(1, 'case', 'report', { ...evidence, fileVersion: 'v2' }).queryKey, key)
})

test('membership changes clear old report and evidence data for affected Cases only', async t => {
  const client = new QueryClient()
  t.after(() => client.clear())
  const affected = [
    ['case-reports', 7, 'master', 'previous-version'],
    ['case-reports', 7, 'source', undefined],
    caseReportProgressQuery([7, 'pm', 'PROJECT_MANAGER'], 'master', 'project', 'A2B3C', 'cursor').queryKey,
    ['case-report-photo', 7, 'source', 'report', 'evidence'],
  ]
  const unrelated = [['case-reports', 7, 'other', undefined], ['case-reports', 8, 'source', undefined]]
  for (const key of [...affected, ...unrelated]) client.setQueryData(key, 'before mutation')
  let resolve
  let readSignal
  const read = client.fetchQuery({ queryKey: affected[1], queryFn: ({ signal }) => {
    readSignal = signal
    return new Promise(done => { resolve = done })
  } })
  assert.equal(typeof resetCaseReportMembership, 'function')
  await resetCaseReportMembership(client, 7, ['master', 'source'])
  resolve('late source data')
  await assert.rejects(read)
  assert.equal(readSignal.aborted, true)
  for (const key of affected) assert.equal(client.getQueryData(key), undefined)
  for (const key of unrelated) assert.equal(client.getQueryData(key), 'before mutation')
})

test('a confirmed readback discards an earlier Inbox GET even before the list has cached data', async t => {
  const client = new QueryClient()
  t.after(() => client.clear())
  const listPrefix = ['case-inbox', '7:pm:PROJECT_MANAGER']
  const key = [...listPrefix, 'ALL']
  let reads = 0
  let oldSignal
  let resolveOld
  const observer = new QueryObserver(client, { queryKey: key, queryFn: ({ signal }) => {
    reads++
    if (reads === 1) {
      oldSignal = signal
      return new Promise(done => { resolveOld = done })
    }
    return ['new membership']
  } })
  t.after(observer.subscribe(() => {}))
  assert.equal(typeof refreshCaseInbox, 'function')
  await refreshCaseInbox(client, listPrefix)
  resolveOld(['old membership'])
  assert.equal(oldSignal.aborted, true)
  assert.equal(reads, 2)
  assert.deepEqual(client.getQueryData(key), ['new membership'])
})

test('Report display labels prefer the server code and fall back to the report label', () => {
  const reports = [
    { reportId: '11111111-1111-4111-8111-111111111111', reportCode: 'K7M3P' },
    { reportId: '22222222-2222-4222-8222-222222222222' },
  ]
  assert.equal(drawerReportLabel(reports, reports[0].reportId), 'Phản ánh K7M3P')
  assert.equal(drawerReportLabel(reports, reports[1].reportId), 'Phản ánh 2')
})

test('W31 refresh aborts an earlier read and marks filtered pages stale for the affected Case', async t => {
  const client = new QueryClient()
  t.after(() => client.clear())
  const session = [4, 'sup', 'SUPERVISOR']
  const makeKey = (id, search = '', cursor) =>
    caseReportProgressQuery(session, id, 'project', search, cursor).queryKey
  const key = makeKey('case')
  const searchedPage = makeKey('case', 'K7M3P', 'next')
  const photo = ['case-report-photo', 4, 'case', 'report', 'evidence']
  const unrelated = makeKey('other-case')
  const differentEpoch = caseReportProgressQuery([5, ...session.slice(1)], 'case', 'project', '').queryKey
  for (const cached of [searchedPage, photo, unrelated, differentEpoch]) client.setQueryData(cached, 'cached')
  let resolveOld, oldSignal
  let reads = 0
  const observer = new QueryObserver(client, {
    queryKey: key,
    queryFn: ({ signal }) => {
      if (++reads !== 1) return ['W31 progress']
      oldSignal = signal
      return new Promise(resolve => { resolveOld = resolve })
    },
  })
  t.after(observer.subscribe(() => {}))

  await refreshCaseReportProgress(client, 4, ['case'])
  resolveOld(['before W31'])
  assert.equal(oldSignal.aborted, true)
  assert.equal(reads, 2)
  assert.deepEqual(client.getQueryData(key), ['W31 progress'])
  assert.equal(client.getQueryState(searchedPage).isInvalidated, true)
  for (const untouched of [photo, unrelated, differentEpoch]) assert.equal(client.getQueryState(untouched).isInvalidated, false)
})
