import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

test('PMDashboard removes mock AI card, raw spec codes, and wires exact caseId & projectId navigation', async () => {
  const pmSrc = await readFile(new URL('../src/pages/(pm)/PMDashboard.tsx', import.meta.url), 'utf8')
  const invSrc = await readFile(new URL('../src/api/services/repairQueryInvalidation.ts', import.meta.url), 'utf8')

  // No mock AI / dev notes / raw spec codes
  assert.doesNotMatch(pmSrc, /AI mô phỏng|AI thực chưa có API tổng hợp|\(PM-11\)|hạng mục TCVN/)
  assert.match(pmSrc, /Khiếm khuyết đang mở/)
  assert.match(pmSrc, /projectOverviewsQuery/)

  // Exact deep-link navigation for cases & repair batches
  assert.match(pmSrc, /\/pm\/ai-inbox\?caseId=/)
  assert.match(pmSrc, /params\.set\('projectId', batch\.projectId\)/)

  // Cache invalidation includes PM clocks & SUP dashboard
  assert.match(invSrc, /'pm-dashboard', epoch, userId, role, 'clocks'/)
  assert.match(invSrc, /'sup-dashboard', epoch, userId, role/)
})

test('SupDashboard removes unavailable SLA & PCI placeholders, raw RPT-10/defect.open.v2, and translates activity enums to Vietnamese', async () => {
  const [supSrc, hdrSrc, topSrc, rightSrc] = await Promise.all([
    readFile(new URL('../src/pages/(sup)/SupDashboard.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/dashboard/DashboardHeader.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/dashboard/DashboardTopMetrics.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/dashboard/DashboardRightCards.tsx', import.meta.url), 'utf8'),
  ])

  // No raw API paths in user-facing strings, spec codes, or unavailable SLA/PCI cards
  assert.doesNotMatch(supSrc, /Danh sách dự án \(GET \/projects\)|Tổng quan dự án \(GET \/projects\/overviews\)/)
  assert.match(hdrSrc, /Tổng quan Giám sát bảo hành/)
  assert.doesNotMatch(topSrc, /defect\.open\.v2|OPEN\/VERIFIED/)
  assert.match(topSrc, /truncateKmDisplay/)
  assert.doesNotMatch(rightSrc, /Chỉ số hoàn thành đúng hạn \(SLA\)|Chỉ số chất lượng mặt đường \(PCI\)|RPT-10/)

  // Verify Vietnamese activity formatter
  const helperMatch = rightSrc.match(/const ACTIVITY_ACTION_LABELS[\s\S]*?export function formatSupActivitySummary[\s\S]*?\n\}/)
  assert.ok(helperMatch)
  const { code } = await transform(helperMatch[0], { loader: 'ts', format: 'esm' })
  const { formatSupActivityAction, formatSupActivitySummary } = await import(
    'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
  )
  assert.equal(formatSupActivityAction('REPAIR.PROPOSED'), 'Đề xuất hạng mục sửa chữa')
  assert.equal(formatSupActivityAction('FIELD.SUBMITTED'), 'Nộp kết quả hiện trường')
  assert.equal(formatSupActivitySummary('Repair workflow event recorded.', 'REPAIR.PROPOSED'), 'Đề xuất hạng mục sửa chữa')
  assert.equal(formatSupActivitySummary('FIELD workflow event recorded.', 'FIELD.REVIEWED'), 'PM thẩm định kết quả')
  assert.equal(formatSupActivitySummary('Nội dung mô tả tùy chỉnh', 'FIELD.STARTED'), 'Nội dung mô tả tùy chỉnh')
})
