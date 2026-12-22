import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const read = file => readFile(new URL('../src/' + file, import.meta.url), 'utf8')
const helper = await read('utils/mapConcurrent.ts')
const source = await read('api/services/reportSuggestionService.ts')
const { code } = await transform(helper + source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'cjs' })
const mod = { exports: {} }
let pages, reports, calls
const apiClient = { get(url, { params }) { calls.push([url, params]); return { data: pages.shift() } } }
new Function('module', 'apiClient', 'caseReportService', code)(mod, apiClient, { read: id => reports.get(id) })
const { verifySuggestions, readSuggestions, ReviewChanged, matchedReport } = mod.exports
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const project = id(90)
const side = n => ({ caseId: id(n), reportId: id(n+10), evidenceId: id(n+20), reportVersion: 'r1', caseVersion: 'v1' })
const pair = { source: side(1), candidate: side(2), suggestionId: id(30), distanceMeters: 0, timeDeltaSeconds: 10, reasonCodes: [] }
const sides = [pair.source, pair.candidate]
test('comparison shows each report once and separates unrelated suggestions without inventing links', () => {
  const edge = (a, b) => ({ ...pair, source: side(a), candidate: side(b) })
  const rows = [pair, edge(3, 2), edge(4, 5)]
  assert.deepEqual(mod.exports.comparisonGroups(rows), [[side(1), side(2), side(3)], [side(4), side(5)]])
  assert.equal(rows.length, 3)
  assert.deepEqual(mod.exports.comparisonGroups([pair, edge(1, 3), edge(2, 3)]), [[side(1), side(2), side(3)]])
})
const cases = sides.map(s => ({ id: s.caseId, projectId: project, version: s.caseVersion, reportIds: [s.reportId] }))
let reviewed
test.beforeEach(() => {
  calls = []
  pages = [{ items: [pair] }]
  reports = new Map(sides.map(s => [s.caseId, [{ ...s, originalEvidence: [], supplements: [{ evidence: [
    { evidenceId: s.evidenceId, fileId: id(50), fileVersion: 'f1', contentPath: '/content' },
  ] }] }]]))
  reviewed = [{ pair, files: sides.map(s => matchedReport(reports.get(s.caseId), s).file) }]
})
const verify = (input = cases) => verifySuggestions(project, reviewed, input, new AbortController().signal)

test('đọc đúng dự án và cursor, chấp nhận đổi chiều, đối chiếu cả ảnh bổ sung', async () => {
  pages = [{ items: [], nextCursor: 'a+b/==' }, { items: [{ ...pair, source: side(2), candidate: side(1), suggestionId: id(31) }] }]
  await verify()
  assert.deepEqual(calls[1], ['/projects/' + project + '/report-link-suggestions', { limit: 20, cursor: 'a+b/==' }])
})
test('chặn đổi phiên bản, đổi ảnh và cặp biến mất', async () => {
  for (const field of ['caseId', 'reportId', 'evidenceId', 'caseVersion', 'reportVersion']) {
    pages = [{ items: [{ ...pair, candidate: { ...side(2), [field]: id(99) } }] }]
    await assert.rejects(verify(), ReviewChanged)
  }
  pages = [{ items: [] }]
  await assert.rejects(verify(), ReviewChanged)
})
test('chặn sai dự án, phiên bản hồ sơ và tệp đã đổi', async () => {
  for (const changes of [{ projectId: id(99) }, { version: 'v2' }, { reportIds: [] }]) {
    pages = [{ items: [pair] }]
    await assert.rejects(verify([{ ...cases[0], ...changes }, cases[1]]), ReviewChanged)
  }
  pages = [{ items: [pair] }]
  reports.get(id(2))[0].supplements[0].evidence[0].fileVersion = 'f2'
  await assert.rejects(verify(), ReviewChanged)
})
test('không coi payload hỏng là rỗng, không lặp cursor vô hạn', async () => {
  pages = [{}]
  await assert.rejects(readSuggestions(project))
  pages = Array(2).fill({ items: [], nextCursor: 'x' })
  await assert.rejects(verify(), ReviewChanged)
})
