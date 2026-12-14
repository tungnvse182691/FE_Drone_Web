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
  assert.equal(src.includes('lg:grid-cols-4'), false, 'Week calendar must NEVER split 7 days into 4+3 on desktop')
  assert.ok(src.includes('lg:grid-cols-7'), 'Week calendar must render all 7 days on a single row at lg (1024px+)')
  assert.equal(src.includes('#F47C20'), false, 'Mini calendar dots must use semantic CSS variables')
  assert.equal(src.includes('#A94109'), false, 'Mini calendar dots must use semantic CSS variables')
})

test('MANUAL-QA-04: SurveyTable delegates project filtering to unified OfficeProject selector without [CODE] prefix or raw select', async () => {
  const src = await readFile(
    new URL('../src/pages/(pm)/surveys/SurveyTable.tsx', import.meta.url),
    'utf8',
  )
  const officeProjectSrc = await readFile(
    new URL('../src/components/layout/OfficeProject.tsx', import.meta.url),
    'utf8',
  )
  assert.equal(src.includes('[${p.code}]'), false, 'SurveyTable must not prefix [CODE] to project name')
  assert.equal(src.includes('<select'), false, 'SurveyTable must not render a raw native project select')
  assert.ok(officeProjectSrc.includes('<Combobox'), 'Unified project selector must use UIArc Combobox')
  assert.ok(officeProjectSrc.includes('value: project.id'), 'Unified project selector must use project.id as option value')
  assert.ok(officeProjectSrc.includes('selected?.name'), 'Unified project selector trigger must display clean project name')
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
