import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

async function load(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'ts', format: 'esm' })
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
}

const { formatQuantity } = await load('../src/utils/formatQuantity.ts')
const { readStatusCount, readAcceptanceRate, readRepairItemCounts } = await load('../src/pages/(sup)/risk-analytics/reportOverviewMetrics.ts')

test('read-only quantities retain actual zero and signal tiny nonzero values', () => {
  assert.equal(formatQuantity(1250.67891), '1.250,68')
  assert.equal(formatQuantity(0), '0')
  assert.equal(formatQuantity(0.0001), '< 0,01')
  assert.equal(formatQuantity(-0.0001), '> -0,01')
  assert.equal(formatQuantity(NaN), 'Chưa có dữ liệu')
  assert.equal(formatQuantity(null), 'Chưa có dữ liệu')
})

const metric = (status, value, availability = 'AVAILABLE') => ({ dimensions: { status }, value, availability })

test('absent status is zero only in a complete status population', () => {
  assert.equal(readStatusCount([metric('OPEN', 2)], 'OPEN'), 2)
  assert.equal(readStatusCount([metric('OPEN', 2)], 'RESOLVED'), 0)
  assert.equal(readStatusCount([metric(null, 0)], 'OPEN'), 0)
  assert.equal(readStatusCount([metric(null, null, 'UNAVAILABLE')], 'OPEN'), null)
  assert.equal(readStatusCount([metric('OPEN', 2, 'PARTIAL')], 'CLOSED'), null)
  assert.equal(readStatusCount([metric('OPEN', 2), metric('OPEN', 2)], 'OPEN'), null)
  assert.equal(readStatusCount([], 'OPEN'), null)
})

test('acceptance percentage only uses the reported value', () => {
  assert.equal(readAcceptanceRate({ availability: 'UNAVAILABLE', value: null, numerator: 3, denominator: 6 }), null)
  assert.equal(readAcceptanceRate({ availability: 'AVAILABLE', value: 82.25, numerator: 3, denominator: 6 }), 82.25)
  assert.equal(readAcceptanceRate({ availability: 'AVAILABLE', value: 0 }), 0)
  assert.equal(readAcceptanceRate({ availability: 'AVAILABLE', value: 110 }), null)
})

test('dashboard repair counts require a complete status population', () => {
  assert.deepEqual(readRepairItemCounts([metric('CONFIRMED', 2), metric('ASSIGNED', 3)]), { confirmed: 2, other: 3 })
  assert.deepEqual(readRepairItemCounts([metric(null, 0)]), { confirmed: 0, other: 0 })
  assert.equal(readRepairItemCounts([]), null)
  assert.equal(readRepairItemCounts([metric('CONFIRMED', 2), metric('ASSIGNED', 3, 'PARTIAL')]), null)
  assert.equal(readRepairItemCounts([metric('ASSIGNED', 3), metric('ASSIGNED', 3)]), null)
})
