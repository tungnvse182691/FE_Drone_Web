import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/hooks/notificationArrivals.ts', import.meta.url), 'utf8').catch(() => 'export const nextNotificationArrivals = () => ({ count: 0 })')
const { code } = await transform(source, { loader: 'ts', format: 'esm' })
const { nextNotificationArrivals } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
const item = (id, seconds, read = false) => ({ id, occurredAt: new Date(seconds * 1000).toISOString(), read })

test('baseline is silent, arrivals are batched, and readback does not reannounce IDs', () => {
  const baseline = nextNotificationArrivals(undefined, [item('old', 10)])
  assert.equal(baseline.count, 0)
  const poll = nextNotificationArrivals(baseline, [item('a', 13), item('b', 12), item('read', 11, true), item('old', 10)])
  assert.equal(poll.count, 2)
  assert.equal(nextNotificationArrivals(poll, [item('a', 13, true), item('b', 12)]).count, 0)
})

test('an older unseen event revealed by a disappearing item is not a new notification', () => {
  const baseline = nextNotificationArrivals(undefined, [item('top', 10)])
  assert.equal(nextNotificationArrivals(baseline, [item('old', 9)]).count, 0)
})
