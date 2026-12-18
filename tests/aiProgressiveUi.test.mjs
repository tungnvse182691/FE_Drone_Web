import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as icons from 'lucide-react'

const source = await readFile(new URL('../src/pages/(pm)/drone-review/FlightCandidateEvidence.tsx', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import [\s\S]*? from '[^']+'\r?$/gm, ''), { loader: 'tsx', format: 'cjs' })
const row = { candidateId: 'selected', code: 'POTHOLE', sourceStatus: 'READY',
  trace: { timestampMs: 1000, frameWidth: 1920, frameHeight: 1080, boundingBox: { x: .1, y: .2, width: .3, height: .4 } } }
let evidence
const dependencies = {
  React, ...React, ChevronDown: icons.ChevronDown, Image: icons.Image, Map: icons.Map, Scan: icons.Scan, Video: icons.Video,
  useQuery: ({ queryKey }) => queryKey[0] === 'b6-candidate-evidence' ? evidence : {},
  useBlobUrl: () => 'blob:frame', flightText: value => value, flightRouteLabel: () => 'Tuyến',
  flightMissionLabel: () => 'Chuyến bay', flightTime: value => String(value),
  currentCandidateClip: item => item.trace?.timestampMs != null && { clipId: 'current' },
  FlightCandidateDecision: () => React.createElement('form'), FlightClipPlayer: ({ overlay }) => overlay,
}
const mod = { exports: {} }
new Function('module', ...Object.keys(dependencies), code)(mod, ...Object.values(dependencies))
function render(overrides = {}, trace = row.trace) {
  evidence = { data: { mission: {}, trace, clip: { clipId: 'current' }, tag: 'verified' } }
  return renderToStaticMarkup(React.createElement(mod.exports.FlightCandidateEvidence, {
    row, rows: [row], session: [], projectId: 'project', mode: 'photo', showRegion: true, ...overrides,
  }))
}
test('validated frame draws the normalized box and offers the verdict', () => {
  const html = render()
  assert.match(html, /class="ai-box" style="left:10%;top:20%;width:30%;height:40%"/)
  assert.match(html, /<form/)
})
test('invalid regions never become synthetic boxes', () => {
  for (const boundingBox of [null, {}, { x: .8, y: .2, width: .3, height: .3 }]) {
    assert.doesNotMatch(render({}, { ...row.trace, boundingBox }), /class="ai-box"/)
  }
})
test('historical evidence cannot display cached media or permit decisions', () => {
  const html = render({ row: { ...row, sourceStatus: 'HISTORICAL' } })
  assert.match(html, /Quyết định đã khóa/)
  assert.doesNotMatch(html, /<form|<img|class="ai-box"/)
})
test('absent GPS never enables the map', () => {
  assert.match(render(), /Chưa có tọa độ hợp lệ/)
  assert.doesNotMatch(render(), /Bản đồ/)
})
test('frames outside the current generation and unknown timestamps are excluded', () => {
  const stale = { ...row, candidateId: 'old', code: 'STALE', trace: { ...row.trace, clipGeneration: 3 } }
  const unknown = { ...row, candidateId: 'no-time', code: 'UNKNOWN', trace: {} }
  const html = render({ rows: [row, stale, unknown] })
  assert.doesNotMatch(html, /STALE|UNKNOWN/)
  assert.match(html, /1 khung đã tải/)
})
test('film strip loads at most three thumbnails, retaining selected evidence', () => {
  const other = Array.from({ length: 8 }, (_, i) => ({ ...row, candidateId: String(i), trace: { ...row.trace, timestampMs: i * 1000 } }))
  const html = render({ rows: [row, ...other] })
  assert.equal((html.match(/<img/g) || []).length, 4)
  assert.match(html, /aria-current="true"/)
})
