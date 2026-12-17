import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const file = new URL('../src/pages/(sup)/audit-trail/ProjectAuditTrail.tsx', import.meta.url)
const source = (await readFile(file, 'utf8')).replace(/^import .*$/gm, '')
const { code } = await transform(source + '\nexport { ProjectHistory }', { loader: 'tsx', format: 'cjs', jsx: 'transform' })
const availability = { availability: 'PARTIAL', reasonCodes: ['CASE_CANDIDATE_HISTORY_NOT_INCLUDED'] }
const row = { eventId: 'first', source: { id: 'source', type: 'RepairItem', version: 'one' },
  action: 'REPAIR.APPROVED', occurredAt: '2026-12-01T18:20:00Z', actorKind: 'SYSTEM', actorDisplay: null }

function render(result) {
  const module = { exports: {} }
  const dependencies = { React, useState: React.useState, useInfiniteQuery: () => result,
    pm12InfiniteQueryOptions: () => ({ queryKey: ['timeline'] }),
    selectPm12Session: () => ['s'],
    useAuthStore: { getState: () => ({}) },
    collectTimeline: data => data,
    eventKey: event => event.eventId,
    RgSearchField: () => null,
    isAxiosError: () => false,
    Fragment: React.Fragment, Feedback: ({ error }) => React.createElement('p', null, error),
    Empty: ({ children }) => React.createElement('p', null, children), Loading: () => null,
    PanelButton: ({ children }) => React.createElement('button', null, children),
    KV: () => null, Pill: ({ children }) => children, SectionTitle: () => null }
  new Function('module', ...Object.keys(dependencies), code)(module, ...Object.values(dependencies))
  return renderToStaticMarkup(React.createElement(module.exports.ProjectHistory, { projectId: 'p', session: 's' }))
}

test('a partial history keeps visible rows during reload without opening details', () => {
  const html = render({ data: { items: [row], availability }, isSuccess: true, isFetching: true })
  assert.match(html, /Phê duyệt hạng mục sửa chữa/)
  assert.match(html, /02\/12\/2026 01:20:00/)
  assert.match(html, /Hệ thống/)
  assert.match(html, />STT<\/th>/)
  assert.doesNotMatch(html, /Chi tiết sự kiện/)
  assert.match(html, /<details[^>]*>/)
})

test('unavailable history and failed reads are distinct from an empty result', () => {
  const unavailable = render({ data: { items: [], availability: { availability: 'UNAVAILABLE', reasonCodes: [] } }, isSuccess: true })
  assert.match(unavailable, /Nguồn lịch sử chưa khả dụng/)
  assert.doesNotMatch(unavailable, /Không có sự kiện/)
  const failed = render({ error: new Error('connection lost') })
  assert.match(failed, /Không tải được lịch sử dự án/)
  assert.doesNotMatch(failed, /Không có sự kiện/)
})
