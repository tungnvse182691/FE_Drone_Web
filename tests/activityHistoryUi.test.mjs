import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Link, MemoryRouter, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, Files } from 'lucide-react'

const file = new URL('../src/pages/(sup)/audit-trail/ProjectAuditTrail.tsx', import.meta.url)
const formatter = await readFile(new URL('../src/features/reporting-v2/presentation.ts', import.meta.url), 'utf8')
const source = formatter.replace(/^import .*$/gm, '') + '\n' + (await readFile(file, 'utf8')).replace(/^import .*$/gm, '')
const { code } = await transform(source + '\nexport { ProjectHistory }', { loader: 'tsx', format: 'cjs', jsx: 'transform' })
const availability = { availability: 'PARTIAL', reasonCodes: ['CASE_CANDIDATE_HISTORY_NOT_INCLUDED'] }
const row = { eventId: 'first', source: { id: 'source', type: 'RepairItem', version: 'one' },
  action: 'REPAIR.APPROVED', occurredAt: '2026-12-01T18:20:00Z', actorKind: 'SYSTEM', actorDisplay: null }

function render(result, search = 'projectId=p') {
  const module = { exports: {} }
  const dependencies = { React, useState: React.useState, useInfiniteQuery: () => result,
    pm12InfiniteQueryOptions: () => ({ queryKey: ['timeline'] }),
    selectPm12Session: () => ['s'],
    useAuthStore: Object.assign(fn => fn({ user: { role: 'SUPERVISOR' } }), { getState: () => ({}) }),
    collectTimeline: data => data,
    eventKey: event => JSON.stringify([event.source.type, event.eventId]),
    timelineActorName: () => 'Hệ thống',
    Link, useLocation, useNavigate, useSearchParams, ChevronRight, Files, useRef: React.useRef, useEffect: React.useEffect,
    RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER' },
    readReportScope: params => ({ from: params.get('from'), to: params.get('to') }),
    reportScopeError: () => '', reportScopeSearch: params => new URLSearchParams(params), reportPeriod: () => 'Toàn bộ thời gian',
    Dialog: ({ children }) => children, DialogTrigger: ({ children }) => children, DialogContent: () => null,
    isAxiosError: () => false,
    Fragment: React.Fragment, Feedback: ({ error }) => React.createElement('p', null, error),
    Empty: ({ children }) => React.createElement('p', null, children), Loading: () => null,
    PanelButton: ({ children }) => React.createElement('button', null, children),
    KV: () => null, Pill: ({ children }) => children, SectionTitle: () => null }
  new Function('module', ...Object.keys(dependencies), code)(module, ...Object.values(dependencies))
  return renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [`/sup/audit-trail?${search}`] },
    React.createElement(module.exports.ProjectHistory, { projectId: 'p', projectName: 'Kênh Đông' })))
}

test('a partial history keeps visible rows during reload without opening details', () => {
  const html = render({ data: { items: [row], availability }, isSuccess: true, isFetching: true })
  assert.match(html, /Phê duyệt hạng mục sửa chữa/)
  assert.match(html, /02\/12\/2026/)
  assert.match(html, /<time[^>]+datetime="2026-12-01T18:20:00Z"[^>]*>01:20<\/time>/i)
  assert.match(html, /Hệ thống/)
  assert.match(html, /<ol[^>]*>/)
  assert.doesNotMatch(html, /Chi tiết sự kiện/)
  assert.match(html, /<details[^>]*>/)
})

test('an event link carries the report period and filtered list back through history', () => {
  const search = new URLSearchParams({ projectId: 'p', q: 'duyệt', from: '2026-12-01T00:00:00Z', to: '2026-12-03T00:00:00Z' })
  const result = { data: { items: [row], availability }, isSuccess: true }
  const html = render(result, search)
  const eventLink = html.match(/href="([^"]*event=.+?)"/)
  assert.ok(eventLink, 'the activity title links to a history entry')
  const eventSearch = new URL(eventLink[1].replaceAll('&amp;', '&'), 'https://office.example').searchParams
  assert.equal(eventSearch.get('q'), search.get('q'))
  assert.equal(eventSearch.get('from'), search.get('from'))
  assert.equal(eventSearch.get('to'), search.get('to'))
  const detail = render(result, eventSearch)
  assert.match(detail, /Chi tiết sự kiện/)
  assert.match(detail, /Quay lại danh sách sự kiện/)
})

test('unavailable history and failed reads are distinct from an empty result', () => {
  const unavailable = render({ data: { items: [], availability: { availability: 'UNAVAILABLE', reasonCodes: [] } }, isSuccess: true })
  assert.match(unavailable, /Nguồn lịch sử chưa khả dụng/)
  assert.doesNotMatch(unavailable, /Không có sự kiện/)
  const failed = render({ error: new Error('connection lost') })
  assert.match(failed, /Không tải được lịch sử dự án/)
  assert.doesNotMatch(failed, /Không có sự kiện/)
})
