import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(pm)/surveys/surveyCalendarDates.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'esm' })
const { wallTime, calendarDays, moveCalendar, surveyCalendarPlacement, layoutDay, surveyPlanRelations, surveyCalendarEntries } =
  await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

test('scheduled times cross midnight in Vietnam independently of the client timezone', () => {
  const day = Date.UTC(2026, 11, 1)
  assert.equal(wallTime(Date.parse('2026-11-30T17:00:00Z')), day)
  assert.deepEqual(surveyCalendarPlacement('2026-11-30T16:30:00Z', '2026-11-30T17:15:00Z').slots, [
    { day: day - 86_400_000, start: 1410, end: 1440 },
    { day, start: 0, end: 15 },
  ])
  assert.deepEqual(surveyCalendarPlacement('2026-11-30T16:30:00Z', '2026-11-30T17:00:00Z', [day]), { kind: 'TIMED', slots: [] })
})

test('incomplete schedules use their known Vietnam date without making a time slot', () => {
  const day = Date.UTC(2026, 11, 1)
  const start = '2026-11-30T17:15:00Z'
  assert.deepEqual(surveyCalendarPlacement(start), { kind: 'DATE_ONLY', day })
  assert.deepEqual(surveyCalendarPlacement(null, start), { kind: 'DATE_ONLY', day })
  assert.deepEqual(surveyCalendarPlacement(start, '2026-11-30T16:30:00Z'), { kind: 'DATE_ONLY', day })
  assert.deepEqual(surveyCalendarPlacement(start, start), { kind: 'DATE_ONLY', day })
  assert.deepEqual(surveyCalendarPlacement(undefined, 'invalid'), { kind: 'UNDATED' })
})

test('assigned tasks and supplements follow the exact plan for their recurring flight', () => {
  const first = { id: 'first', project_id: 'p', serverRecordKind: 'PLAN',
    plannedStartAt: '2026-12-03T15:32:00+07:00', plannedEndAt: '2026-12-03T16:32:00+07:00' }
  const second = { ...first, id: 'second', plannedStartAt: '2026-12-10T15:32:00+07:00', plannedEndAt: '2026-12-10T16:32:00+07:00' }
  const task = { id: 'task', project_id: 'p', serverRecordKind: 'TASK', plan_id: second.id, due_label: '31/12/2026' }
  const supplement = { ...task, id: 'supplement', plan_id: null, parent_task_id: task.id }
  const otherProject = { ...task, id: 'other', project_id: 'q' }
  const relations = surveyPlanRelations([first, second, task, supplement, otherProject])
  assert.deepEqual(relations.tasksByPlan.get(second), [task, supplement])
  assert.equal(relations.planByTask.get(otherProject), undefined)

  const entries = surveyCalendarEntries([first, second, task, supplement, otherProject], relations)
  assert.deepEqual(entries.map(({ mission, hasTask, placement }) => [mission.id, hasTask, placement.kind]),
    [['first', false, 'TIMED'], ['second', true, 'TIMED'], ['other', true, 'UNDATED']])
  const filtered = surveyCalendarEntries([supplement], relations)
  assert.equal(filtered[0].mission, second)
  assert.equal(filtered[0].placement.slots[0].day, Date.UTC(2026, 11, 10))
})

test('a linked plan with only a known date can place an undated task without inventing hours', () => {
  const plan = { id: 'plan', project_id: 'p', serverRecordKind: 'PLAN', plannedStartAt: '2026-12-03T08:00:00+07:00' }
  const task = { id: 'task', project_id: 'p', serverRecordKind: 'TASK', plan_id: plan.id }
  const datedTask = { ...task, id: 'timed', plannedStartAt: '2026-12-05T08:00:00+07:00', plannedEndAt: '2026-12-05T09:00:00+07:00' }
  const orphan = { ...task, id: 'orphan', plan_id: null, parent_task_id: 'loop' }
  const loop = { ...orphan, id: 'loop', parent_task_id: orphan.id }
  const relations = surveyPlanRelations([plan, task, datedTask, orphan, loop])
  assert.deepEqual(surveyCalendarEntries([plan, task, datedTask, orphan], relations)
    .map(({ mission, placement }) => [mission.id, placement.kind]), [['plan', 'DATE_ONLY'], ['timed', 'TIMED'], ['orphan', 'UNDATED']])
})

test('month starts on Monday, includes the last day, and navigates by calendar months', () => {
  const august = calendarDays(Date.UTC(2026, 7, 31), 'MONTH')
  assert.equal(august.length, 42)
  assert.equal(august[0], Date.UTC(2026, 6, 27))
  assert.equal(august.at(-1), Date.UTC(2026, 8, 6))
  assert.equal(moveCalendar(Date.UTC(2026, 11, 31), 'MONTH', 1), Date.UTC(2027, 0, 1))
  assert.equal(moveCalendar(Date.UTC(2027, 0, 31), 'MONTH', 1), Date.UTC(2027, 1, 1))
  assert.deepEqual(calendarDays(Date.UTC(2027, 0, 1), 'WEEK'),
    Array.from({ length: 7 }, (_, index) => Date.UTC(2026, 11, 28 + index)))
})

test('overlapping slots get lanes and a later independent slot uses full width', () => {
  const rows = layoutDay([{ start: 60, end: 120 }, { start: 90, end: 150 }, { start: 150, end: 180 }])
  assert.deepEqual(rows.map(({ lane, laneCount }) => [lane, laneCount]), [[0, 2], [1, 2], [0, 1]])
})
