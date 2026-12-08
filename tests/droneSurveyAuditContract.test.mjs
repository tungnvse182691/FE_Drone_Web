import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (rel) => readFile(new URL(`../${rel}`, import.meta.url), 'utf8')

test('Drone Survey module removes redundant KPI cards, developer jargon, raw MIME/enums, and broken dark-mode contrast', async () => {
  const [requests, createSurvey, createForm, sourceVideo, detailModal] = await Promise.all([
    read('src/pages/(pm)/SurveyRequests.tsx'),
    read('src/pages/(pm)/CreateSurvey.tsx'),
    read('src/pages/(pm)/create-survey/CreateSurveyForm.tsx'),
    read('src/pages/(pm)/surveys/SourceVideoPanel.tsx'),
    read('src/pages/(pm)/surveys/SurveyRecordDetailModal.tsx'),
  ])

  assert.doesNotMatch(requests, /<SurveyKpiCards/)
  assert.doesNotMatch(createSurvey, /label="Dự án server"/)
  assert.doesNotMatch(createSurvey, /label="Tuyến đường server"/)
  assert.doesNotMatch(createSurvey, /bg-\[var\(--cta-bg\)\]/)
  assert.doesNotMatch(createForm, /Mặt đường \(SURFACE\)/)
  assert.doesNotMatch(createForm, /membership Operator/)
  assert.doesNotMatch(sourceVideo, /MIME chưa rõ/)
  assert.match(sourceVideo, /videoFormatLabel/)
  assert.doesNotMatch(detailModal, /bg-sky-50 text-sky-800/)
  const calendar = await read('src/pages/(pm)/surveys/SurveyCalendar.tsx')
  const table = await read('src/pages/(pm)/surveys/SurveyTable.tsx')
  assert.match(calendar, /compactCode/)
  assert.match(calendar, /VI_WEEKDAYS/)
  assert.match(calendar, /primaryName/)
  assert.doesNotMatch(calendar, /font-mono tabular-nums/)
  assert.match(table, /aria-label="Chế độ xem"/)
  assert.match(table, /aria-label="Lọc theo loại hồ sơ"/)
  assert.doesNotMatch(createSurvey, /Theo quy chuẩn kỹ thuật bay trắc địa mặt đường UAV/)
  assert.doesNotMatch(createSurvey, /Chọn tuyến đã xác nhận từ máy chủ/)
})

test('Drone Survey forms align with Backend DTO limits, reuse serverValidation.ts, and preserve GPS 5-state contract', async () => {
  const [actions, schedule, completeTask, completePlan, datasetPanel] = await Promise.all([
    read('src/pages/(pm)/surveys/SurveyRecordActions.tsx'),
    read('src/pages/(pm)/surveys/SurveyOccurrenceSchedule.tsx'),
    read('src/pages/(pm)/surveys/SurveyCompleteCard.tsx'),
    read('src/pages/(pm)/surveys/SurveyPlanCompleteCard.tsx'),
    read('src/pages/(pm)/surveys/SurveyDatasetPanel.tsx'),
  ])

  for (const src of [actions, schedule, completeTask, completePlan, datasetPanel]) {
    assert.match(src, /extractServerFieldErrors/)
    assert.doesNotMatch(src, /text-rose-700/)
    assert.doesNotMatch(src, /text-amber-800/)
  }

  // OpenAPI RetryProcessingJobRequestDto.reason.maxLength = 1000
  assert.match(datasetPanel, /aria-label="Lý do xử lý lại"[\s\S]*?maxLength=\{1000\}/)
  // GPS Drone 5 statuses & 5 reason codes preserved
  for (const token of [
    'Đang kiểm tra GPS',
    'GPS đạt yêu cầu',
    'Cần bay bổ sung',
    'Đang thử kiểm GPS lại',
    'Lỗi kiểm GPS trên hệ thống',
    'NO_SUBTITLE_STREAM',
    'INVALID_TELEMETRY',
    'GPS_COVERAGE_GAP',
    'SRT_CHECK_RETRY',
    'SRT_CHECK_FAILED',
  ]) {
    assert.ok(datasetPanel.includes(token), `Missing GPS contract token: ${token}`)
  }
})
