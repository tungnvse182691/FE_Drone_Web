import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const path = new URL('../src/pages/(pm)/drone-review/progressiveDetectionReview.ts', import.meta.url)
const text = await readFile(path, 'utf8').catch(() => 'export const startMissionDetectionReview = undefined')
const { code } = await transform(text.replace("import { surveyService } from '../../../api/services/surveyService'", 'const surveyService = globalThis.sessionService'), { loader: 'ts', format: 'esm' })
globalThis.sessionService = {}
const { startMissionDetectionReview } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
const tick = () => new Promise(resolve => setTimeout(resolve, 5))
const until = async check => { for (let i=0;i<100&&!check();i++) await tick(); assert.ok(check(), 'condition did not settle') }
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
const row = id => ({ id, status: 'UNKNOWN', stateUnknown: true, detailState: 'unloaded' })
function setup(pageRead) {
  const calls = [], snapshots = [], candidate = deferred(), video = deferred(), controller = new AbortController()
  Object.assign(globalThis.sessionService, {
    async getReviewWork() { calls.push('work'); return { currentAttemptId: 'attempt', sourceVideoFileId: 'video' } },
    getReviewVideoSource() { calls.push('video'); return video.promise },
    async getReviewDetectionPage(mission, scope, work, offset) { calls.push(offset); return pageRead(offset) },
    getReviewCandidate(mission, scope, work, id) { calls.push('candidate:' + id); return candidate.promise.then(() => ({ ...row(id), detailState: 'ready', stateUnknown: false, status: 'PENDING' })) },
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
  fail = false; s.session.retryPage(); await tick()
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
