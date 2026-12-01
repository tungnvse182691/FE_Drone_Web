import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
async function component(file, name) {
  const source = await readFile(new URL(`../src/pages/(pm)/drone-review/${file}.tsx`, import.meta.url), 'utf8')
  const stripped = source.replace(/^import .*$/gm, '')
  const { code } = await transform(`const React = globalThis.reviewUiReact; const Icon = () => null; const useAuthStore = () => ({user: {role: 'PROJECT_MANAGER'}}); const RoleCode = {SUPERVISOR: 'SUPERVISOR'}; const useLocation = () => ({search: '', pathname: '/review'}); const surveyService = {hasPendingCandidate: () => false}; const Link = () => null; const DetectionFrame = () => null; const DetectionFrameDialog = () => null; const detectionLocation = () => ''; ${stripped}`, { loader: 'tsx', format: 'esm', jsx: 'transform' })
  globalThis.reviewUiReact = React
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
