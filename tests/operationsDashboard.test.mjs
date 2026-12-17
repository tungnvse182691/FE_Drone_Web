import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(pm)/dashboard/operationsDashboardModel.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'esm' })
const { calendarDay, itemDay, calendarPeriod, shiftPeriod, matchesPriority, nextOperationsCursor, uniqueRows, workDestination, scheduleRows, scheduleCode, routeWarranties } =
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

test('PM13 schedules gate flight rows by role, project and state and use source-specific codes', () => {
  const task = { id: 'task-row', projectId: 'p1', sourceKind: 'CREW_TASK', taskCode: 'K7M3P', missionCode: 'AAAAA' }
  const mission = {
    id: 'mission-row', projectId: 'p1', sourceKind: 'DRONE_MISSION', state: 'ACCEPTED',
    missionId: 'mission', targetId: 'mission', missionCode: 'AB8NP', taskCode: 'BBBBB',
  }
  const pages = [{ items: [task, mission,
    { ...mission, id: 'old', state: 'CANCELLED' },
    { ...mission, id: 'other', projectId: 'p2' },
  ] }]
  assert.deepEqual(scheduleRows('pm', pages, ['p1']), [task, mission])
  assert.deepEqual(scheduleRows('sup', pages, []), [task])
  assert.equal(scheduleCode(task), 'K7M3P')
  assert.equal(scheduleCode(mission), 'AB8NP')
  assert.equal(scheduleCode({ ...mission, missionCode: 'missing-code' }), undefined)
  assert.equal(scheduleCode({ ...task, taskCode: null }), undefined)
  assert.equal(workDestination('pm', mission), '/pm/drone-mission/mission?projectId=p1&mode=b6')
  assert.equal(workDestination('sup', mission), undefined)
})

test('route warranties retain project and section dates and disregard unrelated sections', () => {
  const warranties = [
    { warrantyId: '1', scope: 'PROJECT', warrantyEndDate: '2027-03-12', status: 'ACTIVE' },
    { warrantyId: '2', scope: 'ROAD_SECTION', roadSectionId: 's1', warrantyEndDate: '2028-03-12', status: 'ACTIVE' },
    { warrantyId: '3', scope: 'ROAD_SECTION', roadSectionId: 's2', warrantyEndDate: '2026-01-01', status: 'EXPIRED' },
  ]
  assert.deepEqual(routeWarranties({ warranties }), warranties.map(warranty => ({ warranty, section: undefined })))
  assert.deepEqual(routeWarranties({ warranties }, ['other', 'S2']), [
    { warranty: warranties[0], section: undefined },
    { warranty: warranties[2], section: 2 },
  ])
  assert.deepEqual(routeWarranties({ warranties }, []), [{ warranty: warranties[0], section: undefined }])
})

test('work targets use role-specific routes and require valid crew task scope', () => {
  const item = { projectId: 'p1', id: 'row', targetId: 'item-1' }
  const projectId = '11111111-1111-4111-8111-111111111111'
  const crewTaskId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  const task = { ...item, projectId, targetId: crewTaskId, sourceKind: 'CREW_TASK' }
  const pack = { ...item, sourceKind: 'REPAIR_PACKAGE', kind: 'NORMAL', state: 'SUBMITTED' }
  const result = { ...item, sourceKind: 'CREW_RESULT' }
  assert.equal(workDestination('pm', task), `/pm/field-tasks?projectId=${projectId}&crewTaskId=${crewTaskId}`)
  assert.equal(workDestination('sup', task), `/sup/field-tasks?projectId=${projectId}&crewTaskId=${crewTaskId}`)
  assert.equal(workDestination('pm', pack), '/pm/proposals?projectId=p1&repairPackageId=item-1')
  assert.equal(workDestination('sup', pack), '/sup/proposals/item-1?projectId=p1&source=r4')
  assert.equal(workDestination('sup', { ...pack, state: 'APPROVED' }), '/sup/acceptance/item-1?projectId=p1&source=r4')
  assert.equal(workDestination('pm', result), '/pm/fast-track?projectId=p1&view=results')
  assert.equal(workDestination('sup', result), undefined)
  for (const role of ['pm', 'sup']) {
    assert.equal(workDestination(role, { ...task, targetId: undefined }), undefined)
    assert.equal(workDestination(role, { ...task, targetId: item.targetId }), undefined)
    assert.equal(workDestination(role, { ...task, projectId: undefined }), undefined)
    assert.equal(workDestination(role, { ...task, projectId: item.projectId }), undefined)
  }
})
