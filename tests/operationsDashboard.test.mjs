import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(pm)/dashboard/operationsDashboardModel.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'esm' })
const { calendarDay, itemDay, calendarPeriod, shiftPeriod, matchesPriority, nextOperationsCursor, uniqueRows, workDestination } =
  await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

test('the selected date and schedule interval use Vietnam local midnight', () => {
  const now = new Date('2026-12-16T17:00:00Z')
  assert.equal(calendarDay(null, now), '2026-12-17')
  assert.equal(calendarDay('2026-02-30', now), '2026-12-17')
  assert.equal(itemDay('2026-12-16T16:59:59Z'), '2026-12-16')
  assert.equal(itemDay('2026-12-16T17:00:00Z'), '2026-12-17')
  const week = calendarPeriod('2027-01-01', 'week')
  assert.equal(week.days.length, 7)
  assert.equal(week.from, '2026-12-28T00:00:00+07:00')
  assert.equal(week.to, '2027-01-04T00:00:00+07:00')
  const month = calendarPeriod('2027-01-01', 'month')
  assert.equal(month.days.length, 35)
  assert.equal(month.from, week.from)
  assert.equal(month.to, '2027-02-01T00:00:00+07:00')
  assert.equal(shiftPeriod('2026-12-31', 'month', 1), '2027-01-01')
})

test('paged rows preserve server order and distinguish source and project', () => {
  const first = { id: 'row', projectId: 'p1', sourceKind: 'CREW_TASK', overdue: true }
  const differentSource = { ...first, sourceKind: 'DEADLINE_CLOCK', overdue: false }
  const differentProject = { ...first, projectId: 'p2' }
  const rows = uniqueRows([
    { items: [first, differentSource] },
    { items: [{ ...first, overdue: false }, differentProject, {}] },
  ])
  assert.deepEqual(rows, [first, differentSource, differentProject])
  assert.deepEqual(rows.filter(row => matchesPriority(row, 'overdue')), [first, differentProject])
  assert.deepEqual(rows.filter(row => matchesPriority(row, 'DEADLINE_CLOCK')), [differentSource])
  assert.deepEqual(rows.filter(row => matchesPriority(row, 'all')), rows)
  assert.equal(nextOperationsCursor({ nextCursor: 'next' }, [], 'old', [undefined, 'old']), 'next')
  assert.equal(nextOperationsCursor({ nextCursor: 'old' }, [], 'old', [undefined, 'old']), undefined)
  assert.equal(nextOperationsCursor({ nextCursor: null }, [], 'old', [undefined, 'old']), undefined)
})

test('work targets use role-specific routes and fall back when detail IDs are absent', () => {
  const item = { projectId: 'p1', id: 'row', targetId: 'item-1' }
  const task = { ...item, sourceKind: 'CREW_TASK' }
  const pack = { ...item, sourceKind: 'REPAIR_PACKAGE', kind: 'NORMAL', state: 'SUBMITTED' }
  const result = { ...item, sourceKind: 'CREW_RESULT' }
  assert.equal(workDestination('pm', task), '/pm/field-tasks?projectId=p1&crewTaskId=item-1')
  assert.equal(workDestination('sup', task), '/sup/field-tasks?projectId=p1&taskId=item-1')
  assert.equal(workDestination('pm', pack), '/pm/proposals?projectId=p1&repairPackageId=item-1')
  assert.equal(workDestination('sup', pack), '/sup/proposals/item-1?projectId=p1&source=r4')
  assert.equal(workDestination('sup', { ...pack, state: 'APPROVED' }), '/sup/acceptance/item-1?projectId=p1&source=r4')
  assert.equal(workDestination('pm', result), '/pm/fast-track?projectId=p1&view=results')
  assert.equal(workDestination('sup', result), undefined)
  assert.equal(workDestination('pm', { ...task, targetId: undefined }), undefined)
})
