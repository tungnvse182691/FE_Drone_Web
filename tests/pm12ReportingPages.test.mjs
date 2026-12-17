import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(sup)/audit-trail/reportingPages.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'cjs' })
const module = { exports: {} }
new Function('module', code)(module)
const { collectTimeline, collectReportItems } = module.exports

function page(items, nextCursor, availability = 'AVAILABLE', reasonCodes = []) {
  return { schemaVersion: 'anh02.reporting.v1', items, nextCursor, availability: { availability, reasonCodes } }
}

function event(eventId, type = 'SurveyRequest') {
  return {
    eventId, occurredAt: '2026-12-17T06:00:00Z', action: 'Created',
    source: { type, id: 'source', version: 'version' },
  }
}

test('timeline preserves server order and distinct source types and accumulates page coverage', () => {
  const first = event('first')
  const second = event('second')
  const distinct = event('second', 'Task')
  const result = collectTimeline({
    pages: [page([first, second], 'opaque+/cursor'), page([second, distinct], null, 'PARTIAL', ['SOURCE_LIMIT'])],
    pageParams: [undefined, 'opaque+/cursor'],
  })
  assert.deepEqual(result.items.map(row => [row.eventId, row.source.type]), [
    ['first', 'SurveyRequest'], ['second', 'SurveyRequest'], ['second', 'Task'],
  ])
  assert.deepEqual(result.availability, { availability: 'PARTIAL', reasonCodes: ['SOURCE_LIMIT'] })
  assert.equal(result.repeatedCursor, false)
})

test('report items flag a repeated cursor and reject rows for a different metric', () => {
  const metric = 'surveyTasksByStatus'
  const row = { id: 'record', type: 'SurveyTask', version: 'version', metric }
  const withMetric = (items) => ({ ...page(items, 'previous'), metric })
  const data = { pages: [withMetric([row]), withMetric([row])], pageParams: [undefined, 'previous'] }
  assert.equal(collectReportItems(data, metric).repeatedCursor, true)
  assert.deepEqual(collectReportItems(data, metric).items, [row])
  assert.throws(() => collectReportItems({ ...data, pages: [withMetric([{ ...row, metric: 'other' }])] }, metric))
  const reset = { pages: [withMetric([row])], pageParams: [undefined] }
  assert.equal(collectReportItems(reset, metric).repeatedCursor, false)
})
