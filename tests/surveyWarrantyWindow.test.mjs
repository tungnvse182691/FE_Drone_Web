import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

async function load(path, dependencies) {
  const source = await readFile(new URL(`../src/${path}`, import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', 'require', code)(module, name => dependencies[name])
  return module.exports
}

test('project warranty window reports missing or ambiguous dates without picking another scope', async () => {
  const dates = { warrantyId: 'warranty', scope: 'PROJECT', roadSectionId: null,
    handoverDate: '2026-10-01', warrantyStartDate: '2026-10-02', warrantyEndDate: '2027-10-02' }
  const facts = await load('api/services/projectServerFacts.ts', {
    '../../utils/projectWarranty': await load('utils/projectWarranty.ts', {}),
  })
  const readWindow = facts.projectWarrantyWindow
  assert.deepEqual(readWindow([dates]), { status: 'ready', startDate: dates.warrantyStartDate, endDate: dates.warrantyEndDate })
  assert.match(readWindow([dates, { ...dates, warrantyId: 'another-warranty' }]).note, /Nhiều hồ sơ bảo hành/)
  assert.match(readWindow([{ ...dates, scope: 'ROAD_SECTION', roadSectionId: 'road' }]).note, /Chưa có hồ sơ bảo hành cấp dự án/)
  assert.match(readWindow([null]).note, /thiếu danh sách/)
  assert.match(readWindow([{ ...dates, warrantyEndDate: '2026-02-30' }]).note, /thiếu ID hoặc thời hạn hợp lệ/)
})

test('the warranty last day is inclusive in Vietnam and outside-warranty API errors map to the schedule input', async () => {
  const { warrantyScheduleContains, surveyScheduleIssue } = await load('api/services/surveyWarrantySchedule.ts', {
    axios: { isAxiosError: error => !!error.response },
  })
  assert.equal(warrantyScheduleContains('2026-12-01', '2026-12-31', '2026-12-31T23:00:00+07:00', 3600000), true)
  assert.equal(warrantyScheduleContains('2026-12-01', '2026-12-31', '2026-12-31T23:01:00+07:00', 3600000), false)
  assert.equal(warrantyScheduleContains('2026-12-01', '2026-12-31', '2027-01-01T00:00:00+07:00', 0), false)
  for (const field of ['plannedAt', 'newPlannedStartAt']) {
    const issue = surveyScheduleIssue({ response: { status: 422, data: { code: 'survey_outside_warranty', field } } })
    assert.equal(issue.field, 'plannedAt')
    assert.match(issue.hint, /ngoài thời hạn bảo hành/)
  }
})

test('assignment deadlines send Vietnam offset without changing the instant and report backend reference', async () => {
  const { formatFieldDueAt } = await load('utils/fieldDueAt.ts', {})
  const { dueAtValidationMessage } = await load('utils/errorNormalizer.ts', {})
  assert.equal(formatFieldDueAt('2030-02-01T17:30:00Z'), '2030-02-02T00:30:00.000+07:00')
  assert.equal(formatFieldDueAt('2030-02-02T00:30'), '2030-02-02T00:30:00.000+07:00')
  assert.throws(() => formatFieldDueAt('2030-02-30T00:30'), /không hợp lệ/)
  const response = { status: 422, data: { code: 'due_at_must_be_future' }, headers: { 'x-correlation-id': 'test-reference' } }
  assert.match(dueAtValidationMessage({ response }), /UTC\+07:00.*test-reference/)
  assert.equal(dueAtValidationMessage({ response: { ...response, status: 409 } }), undefined)
})

test('AI telemetry matches the half-open interval and respects the referenced clip and attempt', async () => {
  const { gpsAtDetection } = await load('pages/(pm)/drone-review/droneTelemetry.ts', {})
  const scope = { workId: 'work', attemptId: 'attempt', sourceVideoFileId: 'video' }
  const telemetry = { ...scope, positionMeaning: 'DRONE_REFERENCE_NOT_GROUND_LOCATION', status: 'EMBEDDED_SRT', measuredTelemetryStatus: 'EMBEDDED_SRT',
    intervals: [{ startMs: 100, endMs: 200, latitude: 10, longitude: 106 }] }
  const detection = { ...scope, groundLocation: { lat: 11, lng: 107 } }
  for (const timestampMs of [100, 150, 199]) {
    assert.deepEqual(gpsAtDetection(telemetry, { ...detection, timestampMs }).point, { lat: 10, lng: 106 })
  }
  for (const timestampMs of [99, 200, 2000]) assert.equal(gpsAtDetection(telemetry, { ...detection, timestampMs }).text, 'Chưa có GPS')
  assert.equal(gpsAtDetection({ ...telemetry, intervals: [] }, { ...detection, timestampMs: 100 }).text, 'Chưa có GPS')
  assert.equal(gpsAtDetection(telemetry, { ...detection, timestampMs: 100, sourceVideoFileId: 'other' }).retry, true)
  assert.equal(gpsAtDetection(telemetry, { ...detection, timestampMs: 100, attemptId: 'other' }).retry, true)
  assert.deepEqual(detection.groundLocation, { lat: 11, lng: 107 })
})

test('project create maps missing and reversed date errors to the visible field', async () => {
  const { projectCreateDateIssue } = await load('utils/projectWarranty.ts', {})
  assert.equal(projectCreateDateIssue(400, { field: 'warrantyEndDate' }).field, 'warrantyEndDate')
  assert.equal(projectCreateDateIssue(400, { field: 'handoverDate' }).field, 'handoverDate')
  assert.equal(projectCreateDateIssue(400, { field: { unexpected: true } }), null)
  assert.equal(projectCreateDateIssue(400, { errors: { WarrantyEndDate: ['Required'] } }).field, 'warrantyEndDate')
  assert.match(projectCreateDateIssue(422, { code: 'warranty_dates_invalid', field: 'warrantyEndDate' }).message, /ngày bàn giao/)
  assert.match(projectCreateDateIssue(422, { code: 'project_dates_invalid', field: 'endDate' }).message, /ngày bắt đầu/)
  assert.equal(projectCreateDateIssue(422, { code: 'project_dates_invalid', field: 'unknown' }), null)
})
