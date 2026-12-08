import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const path = new URL('../src/pages/(pm)/drone-review/progressiveDetectionReview.ts', import.meta.url)
const text = await readFile(path, 'utf8').catch(() => 'export const startMissionDetectionReview = undefined')
const { code } = await transform(text.replace("import { AiReviewAttemptChanged, surveyService } from '../../../api/services/surveyService'",
  'const surveyService = globalThis.sessionService; class AiReviewAttemptChanged extends Error {}'), { loader: 'ts', format: 'esm' })
globalThis.sessionService = {}
const { startMissionDetectionReview } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
const tick = () => new Promise(resolve => setTimeout(resolve, 5))
const until = async check => { for (let i=0;i<100&&!check();i++) await tick(); assert.ok(check(), 'condition did not settle') }
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
const row = id => ({ id, status: 'UNKNOWN', stateUnknown: true, detailState: 'unloaded' })
function setup(pageRead, candidateRead) {
  const calls = [], snapshots = [], candidate = deferred(), video = deferred(), controller = new AbortController()
  Object.assign(globalThis.sessionService, {
    async getReviewWork() { calls.push('work'); return { currentAttemptId: 'attempt', sourceVideoFileId: 'video' } },
    getReviewVideoSource() { calls.push('video'); return video.promise },
    async getReviewDetectionPage(mission, scope, work, offset) { calls.push(offset); return pageRead(offset) },
    getReviewCandidate(mission, scope, work, id) {
      calls.push('candidate:' + id)
      if (candidateRead) return candidateRead(id)
      return candidate.promise.then(() => ({ ...row(id), detailState: 'ready', stateUnknown: false, status: 'PENDING' }))
    },
  })
  const session = startMissionDetectionReview({}, {}, controller.signal, value => snapshots.push(value))
  return { session, calls, snapshots, candidate, video, controller, get state() { return snapshots.at(-1) } }
}

test('page one is published before page two and video does not wait for candidate hydration', async () => {
  const next = deferred()
  const s = setup(offset => offset === 0 ? { items: Array.from({ length: 10 }, (_, i) => row('d' + i)), hasMore: true } : next.promise)
  await tick()
  assert.equal(s.state.items.length, 10)
  assert.equal(s.state.listComplete, false)
  s.video.resolve({ sourceVideoFileId: 'video' }); await tick()
  assert.equal(s.state.videoSourceItem.sourceVideoFileId, 'video')
  assert.equal(s.state.selectedItem.detailState, 'loading')
  next.resolve({ items: [row('d10')], hasMore: false }); await tick()
  assert.equal(s.state.items.length, 11)
  assert.equal(s.state.selectedId, 'd0')
  s.controller.abort()
})

test('failed next page retains first ten and retry resumes the failed offset only', async () => {
  let fail = true
  const s = setup(offset => { if (offset === 10 && fail) throw new Error('HTTP 503'); return { items: offset ? [row('last')] : Array.from({ length: 10 }, (_, i) => row('d' + i)), hasMore: !offset } })
  await until(() => !!s.state?.error)
  assert.equal(s.state.items.length, 10)
  assert.match(s.state.error, /503/)
  fail = false; s.session.retryPage(() => assert.fail('ordinary page errors must retain their work')); await tick()
  assert.equal(s.state.items.length, 11)
  assert.deepEqual(s.calls.filter(c => typeof c === 'number'), [0, 10, 10])
  s.controller.abort()
})

test('buffering allows the next page and selection, and abort drops late rows', async () => {
  const next = deferred()
  const s = setup(offset => offset ? next.promise : { items: [row('first')], hasMore: true })
  s.session.setBuffering(true)
  await until(() => s.calls.includes(1))
  s.session.select('outside-first-page'); await tick()
  assert.ok(s.calls.includes('candidate:outside-first-page'))
  assert.deepEqual(s.calls.filter(c => typeof c === 'number'), [0, 1])
  s.controller.abort(); const count = s.snapshots.length
  next.resolve({ items: [row('late')], hasMore: false }); await tick()
  assert.equal(s.snapshots.length, count)
})

test('deduplicates pages and rejects a repeating non-progressing page instead of looping', async () => {
  const s = setup(() => ({ items: [row('same')], hasMore: true }))
  await until(() => !!s.state?.error)
  assert.equal(s.state.items.length, 1)
  assert.match(s.state.error, /tiến triển|trùng/)
  assert.deepEqual(s.calls.filter(c => typeof c === 'number'), [0, 1])
  s.controller.abort()
})

test('the full list settles while video remains buffering', async () => {
  const s = setup(offset => ({ items: [row('d' + offset)], hasMore: !offset }))
  s.session.setBuffering(true)
  await until(() => s.state?.listComplete)
  assert.deepEqual(s.calls.filter(c => typeof c === 'number'), [0, 1])
  s.controller.abort()
})

test('a terminal page with an ID from a prior page must not mark the list complete', async () => {
  const s = setup(offset => offset
    ? { items: [row('new'), row('first')], hasMore: false }
    : { items: [row('first')], hasMore: true })
  await until(() => Boolean(s.state?.error || s.state?.listComplete))
  assert.equal(s.state.listComplete, false)
  assert.deepEqual(s.state.items.map(item => item.id), ['first'])
  assert.match(s.state.error, /trùng/)
  s.controller.abort()
})

test('hydrates all listed IDs within the cap and admits selection ahead of offscreen rows', async () => {
  const s = setup(() => ({ items: Array.from({ length: 12 }, (_, i) => row('d' + i)), hasMore: false }))
  await until(() => s.calls.filter(call => String(call).startsWith('candidate:')).length === 3)
  s.session.select('d11')
  assert.deepEqual(s.calls.filter(call => String(call).startsWith('candidate:')), [
    'candidate:d0', 'candidate:d1', 'candidate:d2', 'candidate:d11',
  ])
  s.candidate.resolve()
  await until(() => s.state.items.every(item => item.detailState === 'ready'))
  s.session.select('d5')
  assert.equal(s.calls.filter(call => call === 'candidate:d5').length, 1)
  assert.equal(s.calls.filter(call => String(call).startsWith('candidate:')).length, 12)
  s.controller.abort()
})

test('252 projections stay ordered, a failed candidate retries alone, and hydrated selections reuse the verified rows', async () => {
  const ids = Array.from({ length: 252 }, (_, i) => 'd' + i)
  const failedId = ids[126]
  let fail = true
  const s = setup(offset => ({
    items: ids.slice(offset, offset + 100).map(row),
    hasMore: offset + 100 < ids.length,
  }), async id => {
    if (id === failedId && fail) throw new Error('HTTP 503')
    return { ...row(id), detailState: 'ready', stateUnknown: false, status: 'PENDING' }
  })
  try {
    await until(() => s.state?.listComplete && s.state.items.filter(item => item.detailState === 'ready').length === 251)
    assert.deepEqual(s.state.items.map(item => item.id), ids)
    assert.equal(s.state.items[126].status, 'UNKNOWN')
    assert.match(s.state.items[126].stateError, /503/)
    fail = false
    await s.session.retryCandidate(failedId)
    await until(() => s.state.items.every(item => item.detailState === 'ready'))
    for (const index of [0, 31, 126, 193, 251]) {
      s.session.select(ids[index])
      await until(() => s.state.selectedItem?.id === ids[index])
    }
    const reads = s.calls.filter(call => String(call).startsWith('candidate:'))
    assert.equal(reads.length, 253)
    assert.equal(new Set(reads).size, 252)
    assert.equal(reads.filter(call => call === 'candidate:' + failedId).length, 2)
    assert.deepEqual(s.calls.filter(call => typeof call === 'number'), [0, 100, 200])
  } finally { s.controller.abort() }
})

test('a late hydration cannot replace a decision already verified for the same row', async () => {
  const s = setup(() => ({ items: [row('d')], hasMore: false }))
  try {
    await until(() => s.state?.selectedItem?.detailState === 'loading')
    const decision = { ...s.state.selectedItem, status: 'REJECTED', stateUnknown: false, disposition: { decisionId: 'new', version: 'v2' } }
    s.session.replace(decision)
    s.candidate.resolve()
    await until(() => s.state.selectedItem.detailState === 'ready' && !s.state.candidateLoadingId)
    assert.equal(s.state.selectedItem.status, 'REJECTED')
    assert.deepEqual(s.state.selectedItem.disposition, decision.disposition)
  } finally { s.controller.abort() }
})
