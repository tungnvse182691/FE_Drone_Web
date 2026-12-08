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
