import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

test('PMDashboard removes mock AI card, raw spec codes, and wires exact caseId & projectId navigation', async () => {
  const pmSrc = await readFile(new URL('../src/pages/(pm)/PMDashboard.tsx', import.meta.url), 'utf8')
  const invSrc = await readFile(new URL('../src/api/services/repairQueryInvalidation.ts', import.meta.url), 'utf8')

  // No mock AI / dev notes / raw spec codes
  assert.doesNotMatch(pmSrc, /AI mô phỏng|AI thực chưa có API tổng hợp|\(PM-11\)|hạng mục TCVN/)
  assert.match(pmSrc, /Phản ánh chờ xử lý/)
  assert.match(pmSrc, /Khiếm khuyết đang mở/)
  assert.match(pmSrc, /Nhiệm vụ đang xử lý/)
  assert.match(pmSrc, /Hồ sơ chờ xem xét/)
  assert.match(pmSrc, /\/pm\/defect-stock/)
  assert.match(pmSrc, /tab: 'pending'/)
  assert.doesNotMatch(pmSrc, /\/pm\/field-observations/)
  assert.match(pmSrc, /Công việc cần PM thẩm định/)
  assert.match(pmSrc, /data-testid="pm-repair-progress"/)
  assert.match(pmSrc, /projectOverviewsQuery/)

  // "Khiếm khuyết đang mở" KPI card is non-clickable (does not link to fast-track)
  const openDefectBlock = pmSrc.slice(pmSrc.indexOf('Khiếm khuyết đang mở') - 120, pmSrc.indexOf('Khiếm khuyết đang mở') + 260)
  assert.doesNotMatch(openDefectBlock, /onClick=/)

  // Exact deep-link navigation for cases & repair batches
  assert.match(pmSrc, /\/pm\/ai-inbox\?caseId=/)
  assert.match(pmSrc, /params\.set\('projectId', batch\.projectId\)/)

  // Cache invalidation includes PM clocks, work-queue & SUP dashboard
  assert.match(invSrc, /'pm-dashboard', epoch, userId, role, 'clocks'/)
  assert.match(invSrc, /'pm-dashboard', epoch, userId, role, 'work-queue'/)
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
  assert.match(topSrc, /Hạng mục sửa chữa chờ phê duyệt/)
  assert.match(topSrc, /Hồ sơ chờ nghiệm thu/)
  assert.match(topSrc, /Dự án đang bảo hành/)
  assert.match(topSrc, /Công việc quá hạn của Giám sát/)
  assert.match(supSrc, /data-testid="sup-action-queue"/)
  assert.match(supSrc, /data-testid="sup-secondary-stats"/)
  assert.match(supSrc, /truncateKmDisplay/)
  assert.doesNotMatch(rightSrc, /Chỉ số hoàn thành đúng hạn \(SLA\)|Chỉ số chất lượng mặt đường \(PCI\)|RPT-10/)

  // "Khiếm khuyết đang mở" in secondary stats strip is non-clickable
  const supOpenDefectBlock = supSrc.slice(supSrc.indexOf('Khiếm khuyết đang mở') - 120, supSrc.indexOf('Khiếm khuyết đang mở') + 220)
  assert.doesNotMatch(supOpenDefectBlock, /onClick=|navigate\(/)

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

test('roleDashboardActionService pure classifiers exclude Cancelled, FastTrack SUP acceptance, and completed clocks', async () => {
  const [svcSrc, dashSvcSrc] = await Promise.all([
    readFile(new URL('../src/api/services/roleDashboardActionService.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/api/services/dashboardService.ts', import.meta.url), 'utf8'),
  ])

  // dashboardService.getPMClocks filters out completed clocks
  assert.match(dashSvcSrc, /\.filter\(\(c\) => !c\.completedAt\)/)

  // Extract pure helper block and test runtime behavior
  const startIdx = svcSrc.indexOf('const ACTIVE_TASK_STATUSES')
  const endIdx = svcSrc.indexOf('async function readAllPendingObservations')
  assert.ok(startIdx > 0 && endIdx > startIdx)
  const pureBlock = svcSrc.slice(startIdx, endIdx).replace(/: keyof PmRepairProgress \| null/g, '')
  const { code } = await transform(pureBlock, { loader: 'ts', format: 'esm' })
  const {
    normalizeTaskStatus,
    classifyRepairProgressItem,
    isSupPendingNormalApproval,
    isSupPendingNormalAcceptance,
    isActiveSupOverdueClock,
  } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

  assert.equal(normalizeTaskStatus('New_Assigned'), 'NEWASSIGNED')
  assert.equal(normalizeTaskStatus('Supplement Required'), 'SUPPLEMENTREQUIRED')

  // Repair progress classification excludes Cancelled
  assert.equal(classifyRepairProgressItem('AwaitingApproval'), 'waitingAssign')
  assert.equal(classifyRepairProgressItem('ReadyToAssign'), 'waitingAssign')
  assert.equal(classifyRepairProgressItem('Assigned'), 'inProgress')
  assert.equal(classifyRepairProgressItem('InProgress'), 'inProgress')
  assert.equal(classifyRepairProgressItem('CorrectionRequired'), 'inProgress')
  assert.equal(classifyRepairProgressItem('Submitted'), 'waitingAcceptance')
  assert.equal(classifyRepairProgressItem('Reviewed'), 'waitingAcceptance')
  assert.equal(classifyRepairProgressItem('Confirmed'), 'confirmed')
  assert.equal(classifyRepairProgressItem('Cancelled'), null)

  // SUP Normal approval only counts Normal + AwaitingApproval
  assert.equal(isSupPendingNormalApproval({ mode: 'Normal', state: 'AwaitingApproval' }), true)
  assert.equal(isSupPendingNormalApproval({ mode: 'FastTrack', state: 'AwaitingApproval' }), false)
  assert.equal(isSupPendingNormalApproval({ mode: 'Normal', state: 'Cancelled' }), false)
  assert.equal(isSupPendingNormalApproval({ mode: 'Normal', state: 'Reviewed' }), false)

  // SUP Normal acceptance only counts Normal + Reviewed (never FastTrack)
  assert.equal(isSupPendingNormalAcceptance({ mode: 'Normal', state: 'Reviewed' }), true)
  assert.equal(isSupPendingNormalAcceptance({ mode: 'FastTrack', state: 'Reviewed' }), false)
  assert.equal(isSupPendingNormalAcceptance({ mode: 'Normal', state: 'Confirmed' }), false)
  assert.equal(isSupPendingNormalAcceptance({ mode: 'Normal', state: 'Cancelled' }), false)

  // SUP overdue clocks exclude completedAt != null and non-SUP clock kinds
  assert.equal(isActiveSupOverdueClock({ kind: 'SupervisorInitialApproval', overdue: true, completedAt: null }), true)
  assert.equal(isActiveSupOverdueClock({ kind: 'SupervisorFinalConfirmation', overdue: true, completedAt: null }), true)
  assert.equal(isActiveSupOverdueClock({ kind: 'SupervisorInitialApproval', overdue: true, completedAt: '2026-12-09T10:00:00Z' }), false)
  assert.equal(isActiveSupOverdueClock({ kind: 'SupervisorFinalConfirmation', overdue: false, completedAt: null }), false)
  assert.equal(isActiveSupOverdueClock({ kind: 'PmProposalPreparation', overdue: true, completedAt: null }), false)
})
