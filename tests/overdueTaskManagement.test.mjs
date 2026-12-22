import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const fieldDueAtSrc = await readFile(new URL('../src/utils/fieldDueAt.ts', import.meta.url), 'utf8')
const taskDeadlineSrc = await readFile(new URL('../src/utils/taskDeadline.ts', import.meta.url), 'utf8')

const { code: dueCode } = await transform(fieldDueAtSrc, { loader: 'ts', format: 'cjs' })
const dueMod = { exports: {} }
new Function('module', 'exports', dueCode)(dueMod, dueMod.exports)

const { code: deadlineCode } = await transform(
  taskDeadlineSrc.replace(/^import .*$/gm, ''),
  { loader: 'ts', format: 'cjs' },
)
const deadlineMod = { exports: {} }
new Function('module', 'exports', 'parseFieldDueAt', deadlineCode)(
  deadlineMod,
  deadlineMod.exports,
  dueMod.exports.parseFieldDueAt,
)

const { evaluateTaskDeadline, formatOverdueDuration, validateFutureDueAt } = deadlineMod.exports

const NOW = Date.parse('2026-12-07T12:00:00Z')

test('OVERDUE-01: task not yet due is ON_TRACK and not overdue', () => {
  const res = evaluateTaskDeadline({
    status: 'NewAssigned',
    assignedAt: '2026-12-06T12:00:00Z',
    dueAt: '2026-12-08T12:00:00Z',
    nowMs: NOW,
  })
  assert.equal(res.state, 'ON_TRACK')
  assert.equal(res.isOverdue, false)
  assert.equal(res.isDueNow, false)
  assert.equal(res.overdueDurationLabel, null)
  assert.equal(res.assignedAfterDue, false)
})

test('OVERDUE-02: task exactly at deadline is DUE_NOW and not yet overdue', () => {
  const res = evaluateTaskDeadline({
    status: 'Accepted',
    assignedAt: '2026-12-06T12:00:00Z',
    dueAt: '2026-12-07T12:00:00Z',
    nowMs: NOW,
  })
  assert.equal(res.state, 'DUE_NOW')
  assert.equal(res.isDueNow, true)
  assert.equal(res.isOverdue, false)
  assert.equal(res.overdueMs, 0)
})

test('OVERDUE-03: overdue unstarted task (NewAssigned / Accepted) reports exact duration', () => {
  const twoDaysFourHours = evaluateTaskDeadline({
    status: 'NewAssigned',
    assignedAt: '2026-12-04T08:00:00Z',
    dueAt: '2026-12-05T08:00:00Z',
    nowMs: NOW,
  })
  assert.equal(twoDaysFourHours.state, 'OVERDUE')
  assert.equal(twoDaysFourHours.isOverdue, true)
  assert.equal(twoDaysFourHours.overdueDurationLabel, 'Quá hạn 2 ngày 4 giờ')

  const underOneMinute = formatOverdueDuration(30_000)
  assert.equal(underOneMinute, 'Quá hạn < 1 phút')
  assert.equal(formatOverdueDuration(45 * 60_000), 'Quá hạn 45 phút')
  assert.equal(formatOverdueDuration((3 * 60 + 15) * 60_000), 'Quá hạn 3 giờ 15 phút')
})

test('OVERDUE-04: overdue in-progress & supplement-required tasks stay OVERDUE without mutating real status', () => {
  for (const status of ['InProgress', 'SupplementRequired']) {
    const res = evaluateTaskDeadline({
      status,
      dueAt: '2026-12-07T10:30:00Z',
      nowMs: NOW,
    })
    assert.equal(res.state, 'OVERDUE')
    assert.equal(res.isOpen, true)
    assert.equal(res.isOverdue, true)
    assert.equal(res.overdueDurationLabel, 'Quá hạn 1 giờ 30 phút')
  }
})

test('OVERDUE-05: late submission is marked SUBMITTED_LATE (not actively overdue, never auto-rejected)', () => {
  const res = evaluateTaskDeadline({
    status: 'Submitted',
    dueAt: '2026-12-07T09:00:00Z',
    submittedAt: '2026-12-07T11:15:00Z',
    nowMs: NOW,
  })
  assert.equal(res.state, 'SUBMITTED_LATE')
  assert.equal(res.isOpen, false)
  assert.equal(res.isOverdue, false)
  assert.equal(res.isSubmittedLate, true)
  assert.equal(res.overdueDurationLabel, 'Quá hạn 2 giờ 15 phút')
})

test('OVERDUE-06: completed, cancelled, and rejected tasks are CLOSED and never overdue', () => {
  for (const status of ['Completed', 'Cancelled', 'Rejected']) {
    const res = evaluateTaskDeadline({
      status,
      dueAt: '2026-12-01T00:00:00Z',
      nowMs: NOW,
    })
    assert.equal(res.state, 'CLOSED')
    assert.equal(res.isOpen, false)
    assert.equal(res.isOverdue, false)
  }
})

test('OVERDUE-07: Fast Track execution authorization expiry is strictly separated from task dueAt', () => {
  // Case A: execution window expired, but task dueAt is still in the future
  const execExpiredOnly = evaluateTaskDeadline({
    status: 'InProgress',
    dueAt: '2026-12-10T12:00:00Z',
    executionExpiresAt: '2026-12-07T10:00:00Z',
    nowMs: NOW,
  })
  assert.equal(execExpiredOnly.state, 'ON_TRACK')
  assert.equal(execExpiredOnly.isOverdue, false)
  assert.equal(execExpiredOnly.executionWindowExpired, true)

  // Case B: task dueAt is overdue, while execution window is still valid
  const dueOverdueOnly = evaluateTaskDeadline({
    status: 'InProgress',
    dueAt: '2026-12-07T10:00:00Z',
    executionExpiresAt: '2026-12-08T12:00:00Z',
    nowMs: NOW,
  })
  assert.equal(dueOverdueOnly.state, 'OVERDUE')
  assert.equal(dueOverdueOnly.isOverdue, true)
  assert.equal(dueOverdueOnly.executionWindowExpired, false)
})

test('OVERDUE-08: detects historical dueAt <= assignedAt anomaly and validates future dueAt for new tasks', () => {
  const historical = evaluateTaskDeadline({
    status: 'InProgress',
    assignedAt: '2026-12-03T19:13:37Z',
    dueAt: '2026-12-03T19:12:00Z',
    nowMs: NOW,
  })
  assert.equal(historical.assignedAfterDue, true)
  assert.equal(historical.isOverdue, true)

  // Validation rejects past / equal Vietnam time (NOW = 2026-12-07T12:00:00Z = 19:00 UTC+7)
  assert.ok(validateFutureDueAt('2026-12-07T19:00', NOW).includes('lớn hơn thời điểm hiện tại'))
  assert.ok(validateFutureDueAt('2026-12-07T18:59', NOW).includes('lớn hơn thời điểm hiện tại'))
  assert.equal(validateFutureDueAt('2026-12-07T19:01', NOW), '')
  assert.ok(validateFutureDueAt('', NOW).includes('Vui lòng chọn'))
})

test('OVERDUE-09: UI components expose overdue badge, duration, filter, and no fake deadline extension API', async () => {
  const tabSrc = await readFile(new URL('../src/pages/(pm)/field-tasks/MeasurementsTab.tsx', import.meta.url), 'utf8')
  const detailSrc = await readFile(new URL('../src/pages/(pm)/field-tasks/FieldTaskReadDetails.tsx', import.meta.url), 'utf8')
  const ftSrc = await readFile(new URL('../src/pages/(pm)/fast-track/FastTrackDispatchModal.tsx', import.meta.url), 'utf8')

  assert.ok(tabSrc.includes('field-tasks-overdue-filter'), 'MeasurementsTab must expose overdue filter button')
  assert.ok(tabSrc.includes('field-task-overdue-badge'), 'MeasurementsTab must keep red Quá hạn badge')
  assert.ok(tabSrc.includes('field-task-overdue-duration'), 'MeasurementsTab must display overdue duration')
  assert.ok(detailSrc.includes('field-task-overdue-banner'), 'FieldTaskReadDetails must render overdue/late banner')
  assert.ok(ftSrc.includes('Hạn hoàn thành phải lớn hơn thời điểm hiện tại'), 'FastTrackDispatchModal must reject past dueAt on new dispatch')
  assert.ok(!tabSrc.includes('/due-at/extensions'), 'Must not invent fake task extension endpoint')
})
