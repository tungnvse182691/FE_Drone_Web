import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(pm)/surveys/surveyCalendarDates.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'esm' })
const { wallTime, calendarDays, moveCalendar, surveyCalendarPlacement, layoutDay } =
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
