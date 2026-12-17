import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('MANUAL-QA-02: SurveyCalendar removes hourly 00:00-23:59 grid and stacks cards per day sorted by start time', async () => {
  const src = await readFile(
    new URL('../src/pages/(pm)/surveys/SurveyCalendar.tsx', import.meta.url),
    'utf8',
  )
  assert.equal(src.includes('aria-label="Lịch theo giờ"'), false, 'Week calendar must not render hourly grid')
  assert.equal(src.includes('const hourHeight'), false, 'Week calendar must not size cards proportionally by hourHeight')
  assert.equal(src.includes('Array.from({ length: 24 }'), false, 'Week calendar must not render 24 hourly rows')
  assert.ok(src.includes('data-testid="survey-calendar-week-grid"'), 'Week calendar must render stacked day grid')
  assert.ok(src.includes('.sort((a, b) => a.start - b.start || a.end - b.end)'), 'Day cards must be sorted by start time')
  assert.ok(src.includes('{clockLabel(start)}–{clockLabel(end)}'), 'Cards must display start-end clock time')
})

test('MANUAL-QA-04: survey and mission lists share the header project filter', async () => {
  const read = path => readFile(new URL('../src/' + path, import.meta.url), 'utf8')
  const picker = await read('components/layout/OfficeProjectPicker.tsx')
  assert.match(picker, /selected \? selected\.name/)
  assert.match(picker, /choose\(''\)/)
  const table = await read('pages/(pm)/surveys/SurveyTable.tsx')
  const flights = await read('pages/(pm)/surveys/FlightOperationsList.tsx')
  assert.doesNotMatch(table, /survey-project-filter|setSelectedRouteFilter/)
  assert.doesNotMatch(flights, /change\('flightProject'/)
  assert.match(flights, /params\.get\('flightProject'\)/)
})

test('MANUAL-QA-05 & MANUAL-QA-06: SurveyDatasetPanel is placed right before SurveyRecordActions and related plan card is clarified', async () => {
  const src = await readFile(
    new URL('../src/pages/(pm)/surveys/SurveyRecordDetailModal.tsx', import.meta.url),
    'utf8',
  )
  const datasetIdx = src.indexOf('<SurveyDatasetPanel')
  const actionsIdx = src.indexOf('<SurveyRecordActions')
  const scopesIdx = src.indexOf('Phạm vi khảo sát')
  assert.ok(datasetIdx > scopesIdx, 'SurveyDatasetPanel must appear after Phạm vi khảo sát')
  assert.ok(datasetIdx < actionsIdx, 'SurveyDatasetPanel must appear immediately before SurveyRecordActions')

  assert.ok(src.includes('Xem kế hoạch khảo sát'), 'Related plan link must use clear action label Xem kế hoạch khảo sát')
  assert.ok(src.includes('Kế hoạch khảo sát liên quan'), 'Related plan section must clarify relationship to task')
})
