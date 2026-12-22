import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { renderToStaticMarkup } from 'react-dom/server'
async function component(file, name) {
  const source = await readFile(new URL(`../src/pages/(pm)/drone-review/${file}.tsx`, import.meta.url), 'utf8')
  const stripped = source.replace(/^import .*$/gm, '')
  const { code } = await transform(`const React = globalThis.reviewUiReact; const { Pause, Play, SkipBack, SkipForward } = globalThis.reviewUiIcons; const Icon = () => null; const useAuthStore = () => ({user: {role: 'PROJECT_MANAGER'}}); const RoleCode = {SUPERVISOR: 'SUPERVISOR'}; const useLocation = () => ({search: '', pathname: '/review'}); const surveyService = {hasPendingCandidate: () => false}; const Link = () => null; const useFittingPageSize = () => 8; const DetectionFrame = () => null; const DetectionFrameDialog = () => null; const detectionLocation = () => ''; const RgSelect = ({ label, value, options = [] }) => React.createElement('label', null, label, React.createElement('select', { value }, options.map(o => React.createElement('option', { key: o.value, value: o.value }, o.label)))); ${stripped}`, { loader: 'tsx', format: 'esm', jsx: 'transform' })
  globalThis.reviewUiReact = React
  globalThis.reviewUiIcons = { Pause, Play, SkipBack, SkipForward }
  return (await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64')))[name]
}
const Quality = await component('MissionQualitySection', 'MissionQualitySection')
const Scrubber = await component('MissionScrubber', 'MissionScrubber')
test('partial hydrated counts cannot claim review complete', () => {
  const html = renderToStaticMarkup(React.createElement(Quality, { statisticsComplete: false, pendingCount: 0, reviewedCount: 0, totalCount: NaN }))
  assert.doesNotMatch(html, /HOÀN TẤT/)
  assert.match(html, /chưa đầy đủ/i)
})
test('unknown timestamps never become timeline markers at zero', () => {
  const html = renderToStaticMarkup(React.createElement(Scrubber, { currentFrame: 0, totalFrames: 1000, detections: [{ id: 'unknown', code: 'UNKNOWN', type: 'CRACK', confidence: 99 }, { id: 'known', code: 'KNOWN', type: 'CRACK', timestampMs: 500, confidence: 99 }], statisticsComplete: false }))
  assert.doesNotMatch(html, /title="UNKNOWN/)
  assert.match(html, /title="KNOWN/)
  assert.match(html, /chưa đầy đủ/i)
})

const Triage = await component('MissionTriageList', 'MissionTriageList')
test('unhydrated list row renders list facts without invented bbox or pending disposition', () => {
  const html = renderToStaticMarkup(React.createElement(Triage, {
    detections: [{id: 'd', code: 'D', type: 'CRACK', confidence: 92, detailState: 'unloaded', status: 'UNKNOWN', stateUnknown: true, bbox: {dims: 'FAKE BOX', left: '0', top: '0', width: '0', height: '0'}}],
    selectedDetectionId: 'd', statusFilter: 'ALL', totalCount: NaN, statisticsComplete: false, listComplete: false, pendingCount: 0,
  }))
  assert.match(html, /CRACK/)
  assert.match(html, /92%/)
  assert.match(html, /Chưa đọc chi tiết/)
  assert.doesNotMatch(html, /role="alert"|Cần đối soát trạng thái thẩm định/)
  assert.doesNotMatch(html, /FAKE BOX|NaN|Mức độ:|Tọa độ khung bao/)
})
test('pending filter excludes unknown detail rows while labeling results incomplete', () => {
  const html = renderToStaticMarkup(React.createElement(Triage, {
    detections: [{id: 'unknown', code: 'UNREAD', status: 'UNKNOWN'}], statusFilter: 'PENDING', statisticsComplete: false, totalCount: NaN,
  }))
  assert.doesNotMatch(html, /UNREAD/)
  assert.match(html, /chưa đầy đủ/)
})
test('deep linked selection outside loaded pages is visible without changing list counts or order', () => {
  const selected = {id: 'deep', code: 'DEEP', type: 'POTHOLE', confidence: 98, status: 'PENDING', detailState: 'ready', bbox: {}}
  const props = { detections: [{id: 'first', code: 'FIRST', type: 'CRACK', confidence: 90, status: 'UNKNOWN', detailState: 'unloaded'}], prioritySelectedItem: selected, selectedDetectionId: 'deep', statusFilter: 'ALL', totalCount: NaN, loadedCount: 1, listComplete: false, statisticsComplete: false }
  const html = renderToStaticMarkup(React.createElement(Triage, props))
  assert.match(html, /DEEP/)
  assert.match(html, /chưa tới trang danh sách/)
  assert.match(html, /Đã tải 1 phát hiện/)
  assert.equal((html.match(/data-detection-id=/g) || []).length, 1)
  const appended = renderToStaticMarkup(React.createElement(Triage, {...props, detections: [...props.detections, selected]}))
  assert.doesNotMatch(appended, /chưa tới trang danh sách/)
  assert.equal((appended.match(/data-detection-id=/g) || []).length, 2)
})

const summarizeHydration = await component('MissionTriageList', 'summarizeDetectionHydration')
test('BUG-07 regression: hydration summary never counts error rows as verified and shows exact filter scope', () => {
  const detections = [
    { id: 'r1', code: 'R1', status: 'PENDING', detailState: 'ready', stateUnknown: false },
    { id: 'r2', code: 'R2', status: 'APPROVED', detailState: 'ready', stateUnknown: false },
    { id: 'e1', code: 'E1', status: 'UNKNOWN', detailState: 'error' },
    { id: 'l1', code: 'L1', status: 'UNKNOWN', detailState: 'loading' },
    { id: 'u1', code: 'U1', status: 'UNKNOWN', detailState: 'unloaded' },
  ]
  const summary = summarizeHydration(detections)
  assert.deepEqual(summary, { loadedCount: 5, verifiedCount: 2, errorCount: 1, loadingCount: 1, unreadCount: 1 })

  const html = renderToStaticMarkup(React.createElement(Triage, {
    detections,
    selectedDetectionId: 'r1',
    statusFilter: 'PENDING',
    loadedCount: 5,
    totalCount: 5,
    pendingCount: 1,
    approvedCount: 1,
    rejectedCount: 0,
    listComplete: true,
    statisticsComplete: false,
  }))
  assert.match(html, /Đã tải 5 phát hiện/)
  assert.match(html, /Đã đọc trạng thái 2\/5/)
  assert.match(html, /Đang đọc 1/)
  assert.match(html, /Chưa đọc 1/)
  assert.match(html, /Đọc lỗi 1/)
  assert.match(html, /Phạm vi lọc: đang lọc trên 2\/5 phát hiện đã đọc trạng thái \(1 đọc lỗi\)/)
  assert.match(html, /Chờ duyệt \(1…\)/)
})
