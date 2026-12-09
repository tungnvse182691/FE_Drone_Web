import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = (name) => readFileSync(new URL('../src/pages/(pm)/' + name, import.meta.url), 'utf8')

test('Survey AI Review shows mission status alongside a read-only label for Supervisor', () => {
  const header = source('drone-review/MissionHeader.tsx')
  assert.match(header, /\{status && \(/)
  assert.match(header, /<span[^>]*>Giám sát chỉ xem<\/span>/)
  assert.doesNotMatch(header, /disabled/)
})

test('Survey AI Review uses the shared two-decimal truncation for displayed chainage', () => {
  assert.match(source('defect-verify/DefectVerifyHeader.tsx'), /Km \{formatKmTrunc2\(defect\.chainage_km\)\}/)
  assert.match(source('DroneMissionAIReview.tsx'), /formatKmTrunc2\(startKm\)/)
  assert.match(source('DroneMissionAIReview.tsx'), /formatKmTrunc2\(endKm\)/)
})

test('Survey AI Review keeps video status and retry outside the media frame', () => {
  const viewport = source('drone-review/MissionViewport.tsx')
  assert.doesNotMatch(viewport, /Đang xem ảnh AI gốc|Chưa xác nhận được đúng khung video|đã đệm/)
  assert.match(viewport, /<\/div>\s*\{viewerMode !== 'GIS_MAP' && activeItem && \(videoError \|\| slowSeek/)
  assert.match(viewport, /data-video-detection=\{item.id\}/)
})

test('Survey AI Review stretches desktop panels without scrolling the decision pane', () => {
  const layout = source('drone-review/reviewWorkspace.css')
  assert.match(layout, /align-items: stretch/)
  assert.doesNotMatch(layout, /\.ai-review-decision\s*\{[^}]*\b(?:max-height|overflow)\s*:/)
  assert.match(layout, /\[data-review-rail\]\s*\{[^}]*flex: 1 0 0px;[^}]*max-block-size: none/)
  assert.match(layout, /\.ai-review-viewport\s*\{[^}]*flex-grow: 1/)
  assert.match(source('drone-review/MissionViewport.tsx'), /object-contain/)
})

test('Survey AI Review labels the evidence, playback rate and role-specific return link', () => {
  assert.match(source('drone-review/MissionHeader.tsx'), /'Giám sát Drone' : 'Đợt bay Drone'/)
  assert.match(source('drone-review/MissionViewer.tsx'), /Ảnh và video/)
  assert.match(source('drone-review/MissionScrubber.tsx'), /Tốc độ.*×/)
})

test('Survey AI Review requires a verified decision and server-backed type to show a saved classification', () => {
  assert.match(source('DefectDetailVerify.tsx'), /decisionKind === 'KEEP_NEW' && detectionItem\.disposition/)
  assert.match(source('defect-verify/DefectVerifyForm.tsx'), /formatDefectTypeLabel\(savedAiTypeCode\)/)
  assert.match(source('defect-verify/DefectVerifyForm.tsx'), /Chưa có quyết định của PM/)
})
