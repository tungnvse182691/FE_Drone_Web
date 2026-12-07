import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/reportMatchingService.ts', import.meta.url), 'utf8')
const helper = await readFile(new URL('../src/utils/mapConcurrent.ts', import.meta.url), 'utf8')
const { code } = await transform(helper.replace('export async function', 'async function') + source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
const fixture = 'const { apiClient, useAuthStore, sessionStorage, assertCaseReportMember, runReportCaseCommand } = globalThis.reportMatchingFixture\n'
const ids = [1, 2, 3, 4].map(n => '00000000-0000-0000-0000-00000000000' + n)
const projectId = ids[3]
const caseId = '10000000-0000-0000-0000-000000000000'
const storage = new Map(), locations = new Map(), receipts = new Map(), writes = []
let members, onWrite, onRead, running
const reportIdFrom = url => url.split('/').at(-2)
globalThis.reportMatchingFixture = {
  useAuthStore: { getState: () => ({ user: { id: 'pm', role: 'PROJECT_MANAGER' }, authEpoch: 1 }) },
  sessionStorage: {
    getItem: key => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  },
  async assertCaseReportMember(_, reportId) {
    if (!members.includes(reportId)) throw new Error('Phản ánh đã rời hồ sơ.')
  },
  async runReportCaseCommand(_project, _case, run) {
    if (running) throw new Error('Đang xử lý')
    running = true
    try { return await run() } finally { running = false }
  },
  apiClient: {
    async get(url, options) {
      const id = reportIdFrom(url)
      return { data: await (onRead?.(id, options?.signal) ?? locations.get(id)) }
    },
    async post(url, body, options) {
      const reportId = reportIdFrom(url)
      const key = options.headers['Idempotency-Key']
      writes.push({ reportId, body, key })
      if (receipts.has(key)) return { data: receipts.get(key) }
      const current = locations.get(reportId)
      assert.equal(body.sourceVersion, current.sourceVersion)
      assert.equal(body.geometryVersion, current.geometryVersion)
      assert.equal(body.evidenceId, current.evidence[0].evidenceId)
      const receipt = {
        ...current, sourceVersion: 'after-' + reportId, status: 'GPS_CONFIRMED',
        confirmation: { ...current.evidence[0], id: key, sequence: 1, actorId: 'pm', reason: body.reason, segmentIds: body.segmentIds },
      }
      receipts.set(key, receipt)
      locations.set(reportId, receipt)
      onWrite?.(reportId)
      return { data: receipt }
    },
  },
}
const { reportMatchingService: matching } =
  await import('data:text/javascript;base64,' + Buffer.from(fixture + code).toString('base64'))

function reset() {
  storage.clear(); locations.clear(); receipts.clear(); writes.length = 0
  members = ids.slice(0, 3)
  onWrite = onRead = undefined
  for (const [i, reportId] of ids.entries()) locations.set(reportId, {
    reportId, sourceVersion: 'source-' + i, geometryVersion: 'geometry-' + i, status: 'GPS_UNCONFIRMED', confirmation: null,
    evidence: [{ evidenceId: '10000000-0000-0000-0000-00000000000' + i, latitude: i + 10, longitude: 106, accuracyMeters: 3 }],
  })
}
function reviewed(reportId) {
  const data = locations.get(reportId)
  return { reportId, previousId: null, input: {
    sourceVersion: data.sourceVersion, geometryVersion: data.geometryVersion, evidenceId: data.evidence[0].evidenceId,
    segmentIds: [], reason: 'Cùng phạm vi khảo sát',
  } }
}
const confirm = sources => matching.confirmGroup(projectId, caseId, sources)
const resume = () => confirm(undefined)

test('matching reads overlap with a cap of two and preserve independent results', async () => {
  reset()
  const started = [], results = new Map()
  let release
  const slow = new Promise(resolve => { release = resolve })
  onRead = async id => {
    started.push(id)
    if (id === ids[0]) await slow
    if (id === ids[1]) throw new Error('Lỗi đọc nguồn riêng')
    return locations.get(id)
  }
  const controller = new AbortController()
  const read = matching.readGroupLocations(projectId, members, (id, value) => results.set(id, value), controller.signal)
  try {
    assert.deepEqual(started, ids.slice(0, 2))
    await new Promise(setImmediate)
    assert.equal(results.get(ids[1]).error, 'Lỗi đọc nguồn riêng')
    assert.equal(results.get(ids[2]).data.reportId, ids[2])
    assert.equal(results.has(ids[0]), false)
  } finally {
    release()
    await read
  }
  assert.equal(results.get(ids[0]).data.reportId, ids[0])
})

test('leaving the matching panel prevents queued reads and late results', async () => {
  reset()
  const started = [], results = new Map()
  let release
  const pending = new Promise(resolve => { release = resolve })
  const controller = new AbortController()
  onRead = async (id, signal) => {
    assert.equal(signal, controller.signal)
    started.push(id)
    await pending
    return locations.get(id)
  }
  const read = matching.readGroupLocations(projectId, members, (id, value) => results.set(id, value), controller.signal)
  controller.abort()
  release()
  await read
  assert.deepEqual(started, ids.slice(0, 2))
  assert.equal(results.size, 0)
})

test('one confirmation handles three distinct reports with their own versions and evidence', async () => {
  reset()
  const result = await confirm(members.map(reviewed))
  assert.equal(writes.length, 3)
  assert.equal(new Set(writes.map(write => write.body.evidenceId)).size, 3)
  assert.equal(new Set(writes.map(write => write.body.reason)).size, 1)
  assert.equal(result.sources.filter(row => row.confirmationId).length, 3)
  assert.deepEqual(result.errors, {})
  assert.equal(matching.pendingGroup(projectId, caseId), null)
})

test('missing GPS is reported without posting or borrowing evidence from another report', async () => {
  reset()
  const result = await confirm([...members.slice(0, 2).map(reviewed), { reportId: ids[2], error: 'Thiếu GPS' }])
  assert.equal(result.sources.filter(row => row.confirmationId).length, 2)
  assert.equal(result.errors[ids[2]], 'Thiếu GPS')
  assert.deepEqual(writes.map(write => write.reportId), ids.slice(0, 2))
})

test('lost GPS response is explicitly replayed with the same key and body, leaving verified sources intact', async () => {
  reset()
  onWrite = id => { if (id === ids[1]) throw new Error('Network Error') }
  const first = await confirm(members.map(reviewed))
  assert.equal(first.retryable, true)
  assert.equal(first.sources.filter(row => row.confirmationId).length, 2)
  assert.equal(matching.pendingGroup(projectId, caseId).length, 3)
  await matching.read(projectId, ids[1])
  assert.equal(writes.length, 3)
  const finished = await resume()
  assert.equal(finished.sources.filter(row => row.confirmationId).length, 3)
  assert.deepEqual(writes[3], writes[1])
  assert.equal(matching.pendingGroup(projectId, caseId), null)
})

test('confirmation from a different readback identity keeps the journal and retry with a receipt only reads', async () => {
  reset()
  const id = ids[0]
  onRead = reportId => {
    const data = locations.get(reportId)
    if (data.confirmation) return { ...data, confirmation: { ...data.confirmation, id: 'newer' } }
  }
  const result = await confirm([reviewed(id)])
  assert.match(result.errors[id], /không khớp/)
  assert.equal(result.retryable, true)
  assert.ok(matching.pending(projectId, id).receipt)
  assert.equal(writes.length, 1)
  onRead = undefined
  assert.equal((await resume()).sources.filter(row => row.confirmationId).length, 1)
  assert.equal(writes.length, 1)
  assert.equal(matching.pending(projectId, id), null)
})

test('a detached report, a new member and a duplicate click cannot add extra writes', async () => {
  reset()
  onWrite = id => { if (id === ids[0]) members = [ids[0], ids[2], ids[3]] }
  const inFlight = confirm(members.map(reviewed))
  await assert.rejects(confirm([reviewed(ids[0])]), /Đang xử lý/)
  const result = await inFlight
  assert.match(result.errors[ids[1]], /đã rời hồ sơ/)
  assert.deepEqual(writes.map(write => write.reportId), [ids[0], ids[2]])
})
