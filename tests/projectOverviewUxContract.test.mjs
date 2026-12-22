import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (rel) => readFile(new URL(`../${rel}`, import.meta.url), 'utf8')

test('ProjectOverview and ProjectWarrantyCard assign unique React keys to sibling cards', async () => {
  const overview = await read('src/pages/(pm)/ProjectOverview.tsx')
  const warranty = await read('src/pages/(pm)/project-overview/ProjectWarrantyCard.tsx')
  assert.match(overview, /<ProjectPersonnelCard[\s\S]*?key=\{`personnel:\$\{submissionScope\}`\}/)
  assert.match(overview, /<ProjectRenewScopeCard\s+key=\{`renew:\$\{submissionScope\}`\}/)
  assert.match(warranty, /<OriginalHandover\s+key=\{`handover:\$\{scope\}`\}/)
  assert.match(warranty, /<CoverageDocumentUpload\s+key=\{`coverage-upload:\$\{scope\}`\}/)
})

test('ProjectOverviewHeader and ProjectTimelineStepper contain no invented SLA, 4-stage model, or fake fallback dates', async () => {
  const header = await read('src/pages/(pm)/project-overview/ProjectOverviewHeader.tsx')
  const stepper = await read('src/pages/(pm)/project-overview/ProjectTimelineStepper.tsx')
  assert.doesNotMatch(header, /SLA CẢNH BÁO/)
  assert.doesNotMatch(header, /15\/01\/2026/)
  assert.doesNotMatch(header, /Tối thiểu 5 năm/)
  assert.doesNotMatch(stepper, /Giai đoạn: 03\/04/)
  assert.doesNotMatch(stepper, /Sạch 100% lỗi/)
  assert.doesNotMatch(stepper, /lưu trữ 5 năm/)
})

test('ProjectWarrantyCard formats file sizes, media types, Vietnamese dates, and mapped warranty statuses', async () => {
  const warranty = await read('src/pages/(pm)/project-overview/ProjectWarrantyCard.tsx')
  assert.match(warranty, /WARRANTY_STATUS_LABEL/)
  assert.match(warranty, /formatFileSize/)
  assert.match(warranty, /formatMediaType/)
  assert.match(warranty, /formatViDate/)
  assert.doesNotMatch(warranty, /Hồ sơ hiện có:/)
})

test('Project detail UX simplification removes duplicated metrics, raw enums, and extra post-confirm form', async () => {
  const overview = await read('src/pages/(pm)/ProjectOverview.tsx')
  const header = await read('src/pages/(pm)/project-overview/ProjectOverviewHeader.tsx')
  const highlights = await read('src/pages/(pm)/project-overview/ProjectHighlightsGrid.tsx')
  const personnel = await read('src/pages/(pm)/project-overview/ProjectPersonnelCard.tsx')
  const construction = await read('src/pages/(pm)/project-overview/ProjectConstructionCard.tsx')
  const renew = await read('src/pages/(pm)/project-overview/ProjectRenewScopeCard.tsx')

  assert.doesNotMatch(overview, /<ProjectTimelineStepper/)
  assert.doesNotMatch(header, /Dự án hiện có/)
  assert.doesNotMatch(highlights, /warranty_passed_percent/)
  assert.doesNotMatch(highlights, /% đã qua/)
  assert.doesNotMatch(highlights, /Dải lý trình trục chính/)
  assert.match(personnel, /Đang hoạt động/)
  assert.doesNotMatch(personnel, /\{mem\.role_code\}/)
  assert.doesNotMatch(construction, /Ghi nhận bổ sung/)
  assert.doesNotMatch(renew, /<details|<summary/)
  assert.doesNotMatch(renew, /Bản ghi lịch sử/)
})

test('Global typography unifies Tailwind font tokens and .rg-row-meta onto Be Vietnam Pro', async () => {
  const tw = await read('tailwind.config.js')
  const css = await read('src/index.css')
  assert.match(tw, /display:\s*\['var\(--font-display\)'/)
  assert.match(tw, /body:\s*\['var\(--font-body\)'/)
  assert.match(css, /\.rg-row-meta\s*\{[^}]*font-family:\s*var\(--rg-font-sans\)/)
})
