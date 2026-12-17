import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const caseId = '00000000-0000-4000-8000-000000000001'
const accepted = { publicStatus: 'ACCEPTED', completed: 0, total: 0, complete: false }
const repaired = { publicStatus: 'REPAIRED', completed: 1, total: 1, complete: true }
const first = { items: [{ caseId, reportId: 'report-1', reportCode: 'K7M3P', progress: accepted }], nextCursor: 'next' }
const second = { items: [{ caseId, reportId: 'report-2', reportCode: 'B2K9M', progress: repaired }], nextCursor: null }
let get, epoch
globalThis.pm13ProgressTest = {
  apiClient: { get: (...args) => get(...args) },
  useAuthStore: { getState: () => ({ authEpoch: epoch }) },
}
const source = await readFile(new URL('../src/api/services/caseReportService.ts', import.meta.url), 'utf8')
const bindings = 'const { apiClient, useAuthStore } = globalThis.pm13ProgressTest;'
const { code } = await transform(`${bindings}\n${source.replace(/^import .+$/gm, '')}`, { loader: 'ts', format: 'esm' })
const { caseReportService } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)

test('PM13 sends trimmed search to the server before reading any other pages', async () => {
  epoch = 4
  const requests = []
  const signal = new AbortController().signal
  get = async (path, config) => {
    assert.equal(path, `/cases/${caseId}/reports`)
    assert.equal(config.signal, signal)
    requests.push(config.params)
    return { data: config.params.cursor ? second : first }
  }
  const page1 = await caseReportService.readPage(caseId, { search: ' k7m3p ' }, signal)
  assert.deepEqual(requests, [{ limit: 25, search: 'k7m3p', sort: undefined, cursor: undefined }])
  assert.equal(page1.items[0].reportCode, 'K7M3P')
})

test('PM13 follows one page at a time and preserves progress per Report', async () => {
  epoch = 4
  get = async (_, { params }) => {
    assert.equal(params.limit, 25)
    assert.equal(params.search, undefined)
    assert.ok(params.cursor === undefined || params.cursor === 'next')
    return { data: params.cursor ? second : first }
  }
  const page1 = await caseReportService.readPage(caseId, {})
  const page2 = await caseReportService.readPage(caseId, { cursor: page1.nextCursor })
  assert.deepEqual(page1.items.map(({ reportId, reportCode, progress }) => ({ reportId, reportCode, progress })),
    [{ reportId: 'report-1', reportCode: 'K7M3P', progress: accepted }])
  assert.deepEqual(page2.items.map(({ reportId, reportCode, progress }) => ({ reportId, reportCode, progress })),
    [{ reportId: 'report-2', reportCode: 'B2K9M', progress: repaired }])
  assert.equal(page2.nextCursor, null)
})

test('PM13 report pages reject cross-Case rows and responses from an earlier session', async () => {
  epoch = 4
  get = async () => ({ data: { ...first, items: [{ ...first.items[0], caseId: 'other-case' }] } })
  await assert.rejects(caseReportService.readPage(caseId, {}), /sai Case/)
  get = async () => {
    epoch++
    return { data: first }
  }
  await assert.rejects(caseReportService.readPage(caseId, {}), /Phiên đọc/)
})

test('complete membership reads still load every page and reject repeated Reports', async () => {
  epoch = 4
  get = async (_, { params }) => ({ data: params.cursor ? second : first })
  assert.deepEqual((await caseReportService.read(caseId)).map(row => row.reportId), ['report-1', 'report-2'])
  get = async (_, { params }) => ({ data: params.cursor ? { ...first, nextCursor: null } : first })
  await assert.rejects(caseReportService.read(caseId), /trùng/)
})
