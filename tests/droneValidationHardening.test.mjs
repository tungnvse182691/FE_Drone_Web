import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { transform } from 'esbuild'

async function importTs(relPath) {
  const source = await readFile(new URL(relPath, import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'ts', format: 'esm' })
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
}

const dt = await importTs('../src/utils/surveyDateTimeValidation.ts')
const wd = await importTs('../src/utils/warrantyDeadline.ts')
const sv = await importTs('../src/utils/serverValidation.ts')

const FIXED_NOW_MS = Date.parse('2026-12-08T10:00:00+07:00')

test('parseVietnamDateTime strictly validates Gregorian calendar dates and prevents JS Date rollover', () => {
  // Leap years
  const leap2024 = dt.parseVietnamDateTime('2024-02-29T10:30')
  assert.equal(leap2024.ok, true)
  assert.equal(leap2024.isoUtc, '2024-02-29T03:30:00.000Z')

  const leap2000 = dt.parseVietnamDateTime('2000-02-29T00:00')
  assert.equal(leap2000.ok, true)

  // Non-leap years MUST fail (never rollover to March 1)
  const nonLeap2025 = dt.parseVietnamDateTime('2025-02-29T10:30')
  assert.equal(nonLeap2025.ok, false)
  assert.match(nonLeap2025.error, /29\/02\/2025.*năm nhuận/)

  const nonLeap2100 = dt.parseVietnamDateTime('2100-02-29T10:30')
  assert.equal(nonLeap2100.ok, false)

  // 31st on 30-day months MUST fail
  for (const bad of ['2026-04-31T08:00', '2026-06-31T08:00', '2026-09-31T08:00', '2026-11-31T08:00']) {
    const res = dt.parseVietnamDateTime(bad)
    assert.equal(res.ok, false, `Expected ${bad} to be rejected`)
    assert.match(res.error, /chỉ có 30 ngày/)
  }

  // Invalid months, hours, minutes, incomplete strings, 5-digit years, sentinels
  for (const bad of [
    '',
    '   ',
    '2026-12-08',
    '2026-12-08T',
    '2026-13-01T10:00',
    '2026-00-01T10:00',
    '2026-12-08T24:00',
    '2026-12-08T25:15',
    '2026-12-08T10:60',
    '20260-01-01T10:00',
    '0000-01-01T00:00',
    '0001-01-01T00:00',
    'not-a-date',
  ]) {
    assert.equal(dt.parseVietnamDateTime(bad).ok, false, `Expected "${bad}" to fail`)
  }
})

test('Vietnam timezone (+07:00) conversion crosses midnight cleanly without double offset', () => {
  const vnEarlyMorning = dt.parseVietnamDateTime('2026-12-08T01:30')
  assert.equal(vnEarlyMorning.ok, true)
  assert.equal(vnEarlyMorning.isoUtc, '2026-12-07T18:30:00.000Z')
  assert.equal(vnEarlyMorning.isoVietnam, '2026-12-08T01:30:00.000+07:00')

  // Explicit UTC Z input must not double-add +07:00
  const explicitUtc = dt.parseVietnamDateTime('2026-12-07T18:30:00Z')
  assert.equal(explicitUtc.ok, true)
  assert.equal(explicitUtc.instantMs, vnEarlyMorning.instantMs)
  assert.equal(explicitUtc.isoVietnam, '2026-12-08T01:30:00.000+07:00')

  // Explicit +07:00 input must not double-offset
  const explicitVn = dt.parseVietnamDateTime('2026-12-08T01:30:00+07:00')
  assert.equal(explicitVn.ok, true)
  assert.equal(explicitVn.instantMs, vnEarlyMorning.instantMs)
})

test('validateSurveyPlannedAt enforces calendar integrity, warranty boundaries, advisory past warning, and replay pass-through', () => {
  // Missing required
  assert.match(dt.validateSurveyPlannedAt('', { required: true, nowMs: FIXED_NOW_MS }).error, /Vui lòng nhập/)

  // Invalid date
  assert.match(dt.validateSurveyPlannedAt('2025-02-29T09:00', { nowMs: FIXED_NOW_MS }).error, /29\/02\/2025/)

  // Past plannedAt: non-blocking advisory warning (BUSINESS_RULE_UNVERIFIED)
  const past = dt.validateSurveyPlannedAt('2026-12-08T09:00', { nowMs: FIXED_NOW_MS })
  assert.equal(past.error, '')
  assert.match(past.warning, /quá khứ/)

  // Future plannedAt: clean
  const future = dt.validateSurveyPlannedAt('2026-12-09T09:00', { nowMs: FIXED_NOW_MS })
  assert.equal(future.error, '')
  assert.equal(future.warning, '')

  // Warranty boundaries (1h flight = 3_600_000ms)
  assert.equal(
    dt.validateSurveyPlannedAt('2026-12-01T00:00', {
      warrantyStart: '2026-12-01',
      warrantyEnd: '2026-12-31',
      nowMs: Date.parse('2026-11-01T00:00:00+07:00'),
    }).error,
    '',
  )
  assert.match(
    dt.validateSurveyPlannedAt('2026-11-30T23:59', {
      warrantyStart: '2026-12-01',
      warrantyEnd: '2026-12-31',
      nowMs: Date.parse('2026-11-01T00:00:00+07:00'),
    }).error,
    /thời hạn bảo hành/,
  )
  assert.equal(
    dt.validateSurveyPlannedAt('2026-12-31T23:00', {
      warrantyStart: '2026-12-01',
      warrantyEnd: '2026-12-31',
      nowMs: FIXED_NOW_MS,
    }).error,
    '',
  )
  assert.match(
    dt.validateSurveyPlannedAt('2026-12-31T23:01', {
      warrantyStart: '2026-12-01',
      warrantyEnd: '2026-12-31',
      nowMs: FIXED_NOW_MS,
    }).error,
    /thời hạn bảo hành/,
  )

  // Pending journal replay MUST NOT be blocked by elapsed time
  const replay = dt.validateSurveyPlannedAt('2025-01-01T08:00', {
    nowMs: FIXED_NOW_MS,
    warrantyStart: '2026-12-01',
    warrantyEnd: '2026-12-31',
    isReplay: true,
  })
  assert.equal(replay.error, '')
  assert.equal(replay.warning, '')
})

test('validateSurveyDueAt enforces future instant, cross-field plannedAt relation, warranty bounds, and replay pass-through', () => {
  // Optional empty passes
  assert.equal(dt.validateSurveyDueAt('', { required: false, nowMs: FIXED_NOW_MS }).error, '')
  // Required empty fails
  assert.match(dt.validateSurveyDueAt('', { required: true, nowMs: FIXED_NOW_MS }).error, /Vui lòng chọn/)

  // Past and exact-now MUST fail (CONTRACT_VERIFIED: due_at_must_be_future)
  assert.match(dt.validateSurveyDueAt('2026-12-08T09:59', { nowMs: FIXED_NOW_MS }).error, /lớn hơn thời điểm hiện tại/)
  assert.match(dt.validateSurveyDueAt('2026-12-08T10:00', { nowMs: FIXED_NOW_MS }).error, /lớn hơn thời điểm hiện tại/)

  // Cross-field: dueAt strictly before plannedAt MUST fail (INPUT_INTEGRITY)
  assert.match(
    dt.validateSurveyDueAt('2026-12-09T08:00', {
      plannedAt: '2026-12-09T10:00',
      nowMs: FIXED_NOW_MS,
    }).error,
    /không được sớm hơn thời gian dự kiến bay/,
  )

  // Cross-field: dueAt === plannedAt allowed client-side (BUSINESS_RULE_UNVERIFIED, BE decides)
  assert.equal(
    dt.validateSurveyDueAt('2026-12-09T10:00', {
      plannedAt: '2026-12-09T10:00',
      nowMs: FIXED_NOW_MS,
    }).error,
    '',
  )

  // Cross-field: dueAt after plannedAt inside warranty passes
  assert.equal(
    dt.validateSurveyDueAt('2026-12-09T14:00', {
      plannedAt: '2026-12-09T10:00',
      warrantyStart: '2026-12-01',
      warrantyEnd: '2026-12-31',
      nowMs: FIXED_NOW_MS,
    }).error,
    '',
  )

  // Cross-field re-validation when plannedAt moves later than dueAt
  assert.match(
    dt.validateSurveyDueAt('2026-12-09T14:00', {
      plannedAt: '2026-12-10T09:00',
      warrantyStart: '2026-12-01',
      warrantyEnd: '2026-12-31',
      nowMs: FIXED_NOW_MS,
    }).error,
    /không được sớm hơn/,
  )

  // Outside warranty end (2027-01-01T00:00+07:00) MUST fail
  assert.match(
    dt.validateSurveyDueAt('2027-01-01T00:00', {
      plannedAt: '2026-12-31T10:00',
      warrantyStart: '2026-12-01',
      warrantyEnd: '2026-12-31',
      nowMs: FIXED_NOW_MS,
    }).error,
    /thời hạn bảo hành/,
  )

  // Replay MUST NOT block expired dueAt
  assert.equal(
    dt.validateSurveyDueAt('2026-12-08T08:00', {
      plannedAt: '2026-12-08T09:00',
      nowMs: FIXED_NOW_MS,
      isReplay: true,
    }).error,
    '',
  )
})

test('warrantyDueError checks both startDate and endDate in Vietnam UTC+07:00', () => {
  const win = { status: 'ready', startDate: '2026-12-01', endDate: '2026-12-31' }
  assert.match(wd.warrantyDueError(win, '2026-11-30T23:59', 'Hạn hoàn thành'), /sớm hơn ngày bắt đầu bảo hành/)
  assert.equal(wd.warrantyDueError(win, '2026-12-01T00:00', 'Hạn hoàn thành'), '')
  assert.equal(wd.warrantyDueError(win, '2026-12-31T23:59', 'Hạn hoàn thành'), '')
  assert.match(wd.warrantyDueError(win, '2027-01-01T00:00', 'Hạn hoàn thành'), /vượt thời hạn bảo hành/)
})

test('validateSurveyReason and isValidUuid enforce trim, DTO limits, and UUID format', () => {
  assert.match(dt.validateSurveyReason('   ', { required: true, maxLength: 2000 }), /Vui lòng nhập/)
  assert.equal(dt.validateSurveyReason('a'.repeat(1000), { required: true, maxLength: 1000 }), '')
  assert.match(dt.validateSurveyReason('a'.repeat(1001), { required: true, maxLength: 1000 }), /tối đa 1\.000 ký tự/)
  assert.equal(dt.isValidUuid('12753989-6f39-4bb7-9c8e-47b651360c2f'), true)
  assert.equal(dt.isValidUuid('not-a-uuid'), false)
})

test('extractServerFieldErrors maps nested ProblemDetails.errors including accessPoint.point.latitude', () => {
  const err = {
    response: {
      status: 422,
      data: {
        errors: {
          'accessPoint.point.latitude': ['Vĩ độ điểm tiếp cận ngoài phạm vi hợp lệ.'],
          PlannedAt: ['Thời gian bay không hợp lệ.'],
          'recurrence.frequency': ['Chu kỳ không được hỗ trợ.'],
        },
      },
    },
  }
  const mapped = sv.extractServerFieldErrors(err, {
    accessPoint: ['accessPoint', 'accessPoint.point.latitude', 'accessPoint.point.longitude'],
    plannedAt: ['plannedAt'],
    recurrence: ['recurrence', 'recurrence.frequency'],
  })
  assert.equal(mapped.accessPoint, 'Vĩ độ điểm tiếp cận ngoài phạm vi hợp lệ.')
  assert.equal(mapped.plannedAt, 'Thời gian bay không hợp lệ.')
  assert.equal(mapped.recurrence, 'Chu kỳ không được hỗ trợ.')
})

test('Vietnam datetime instant calculation is invariant across non-Vietnam system timezones (UTC & America/New_York)', async () => {
  const src = await readFile(new URL('../src/utils/surveyDateTimeValidation.ts', import.meta.url), 'utf8')
  const { code } = await transform(src, { loader: 'ts', format: 'esm' })
  const b64 = Buffer.from(code).toString('base64')
  const script = `import('data:text/javascript;base64,${b64}').then(m => {
    const r = m.parseVietnamDateTime('2026-12-08T01:30');
    console.log(JSON.stringify({ ok: r.ok, isoUtc: r.isoUtc, instantMs: r.instantMs }));
  })`
  for (const tz of ['UTC', 'America/New_York', 'Asia/Ho_Chi_Minh']) {
    const out = execFileSync(process.execPath, ['-e', script], {
      env: { ...process.env, TZ: tz },
      encoding: 'utf8',
    }).trim()
    assert.deepEqual(JSON.parse(out), {
      ok: true,
      isoUtc: '2026-12-07T18:30:00.000Z',
      instantMs: Date.parse('2026-12-07T18:30:00.000Z'),
    })
  }
})
