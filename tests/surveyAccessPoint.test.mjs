import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

async function importTsModule(relPath) {
  const source = await readFile(new URL(relPath, import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'ts', format: 'esm' })
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
}

const ap = await importTsModule('../src/utils/accessPoint.ts')

test('buildManualAccessPoint creates clean MANUAL PositionDto without optional noise fields', () => {
  const result = ap.buildManualAccessPoint(106.660172, 10.762622)
  assert.deepEqual(result, {
    point: { longitude: 106.660172, latitude: 10.762622 },
    source: 'MANUAL',
  })
  assert.equal('accuracyMeters' in result, false)
  assert.equal('capturedAt' in result, false)
  assert.equal(ap.validateAccessPoint(result), null)
})

test('validateAccessPoint rejects NaN, Infinity, out-of-range, swapped coords, and bad source', () => {
  assert.ok(ap.validateAccessPoint({ point: { longitude: Number.NaN, latitude: 10.7 }, source: 'MANUAL' }))
  assert.ok(ap.validateAccessPoint({ point: { longitude: Number.POSITIVE_INFINITY, latitude: 10.7 }, source: 'MANUAL' }))
  assert.ok(ap.validateAccessPoint({ point: { longitude: 106.6, latitude: Number.NEGATIVE_INFINITY }, source: 'MANUAL' }))
  assert.ok(ap.validateAccessPoint({ point: { longitude: 180.001, latitude: 10.7 }, source: 'MANUAL' }))
  assert.ok(ap.validateAccessPoint({ point: { longitude: -180.001, latitude: 10.7 }, source: 'MANUAL' }))
  // Swapped lat/lon for Vietnam: latitude = 106.66 > 90 must fail
  assert.ok(ap.validateAccessPoint({ point: { longitude: 10.762622, latitude: 106.660172 }, source: 'MANUAL' }))
  assert.ok(ap.validateAccessPoint({ point: { longitude: 106.6, latitude: -90.001 }, source: 'MANUAL' }))
  assert.ok(ap.validateAccessPoint({ point: { longitude: 106.6, latitude: 10.7 }, source: 'GPS_FAKE' }))
  assert.ok(ap.validateAccessPoint({ point: { longitude: 106.6, latitude: 10.7 }, source: 'MANUAL', accuracyMeters: -1 }))
  assert.ok(ap.validateAccessPoint({ point: { longitude: 106.6, latitude: 10.7 }, source: 'MANUAL', capturedAt: 'not-a-date' }))
  assert.throws(() => ap.buildManualAccessPoint(10.76, 106.66))
})

test('formatAccessPointDisplay never fabricates (0, 0) when missing and formats valid points', () => {
  const missing = ap.formatAccessPointDisplay(null)
  assert.equal(missing.status, 'missing')
  assert.equal(missing.text, 'Chưa được cung cấp')
  assert.doesNotMatch(missing.text, /0\.000000/)

  const undef = ap.formatAccessPointDisplay(undefined)
  assert.equal(undef.status, 'missing')

  const valid = ap.formatAccessPointDisplay({
    point: { longitude: 106.660172, latitude: 10.762622 },
    source: 'MANUAL',
  })
  assert.equal(valid.status, 'present')
  assert.equal(valid.lonText, '106.660172')
  assert.equal(valid.latText, '10.762622')
  assert.equal(valid.sourceText, 'Chọn thủ công trên bản đồ')

  const invalid = ap.formatAccessPointDisplay({
    point: { longitude: 999, latitude: 10.762622 },
    source: 'MANUAL',
  })
  assert.equal(invalid.status, 'invalid')
})

test('accessPointsMatch detects exact match, missing readback, and coordinate mismatch', () => {
  const sent = ap.buildManualAccessPoint(106.660172, 10.762622)
  assert.equal(ap.accessPointsMatch(sent, { point: { longitude: 106.660172, latitude: 10.762622 }, source: 'MANUAL' }), true)
  assert.equal(ap.accessPointsMatch(sent, null), false)
  assert.equal(ap.accessPointsMatch(sent, { point: { longitude: 106.67, latitude: 10.762622 }, source: 'MANUAL' }), false)
  assert.equal(ap.accessPointsMatch(sent, { point: { longitude: 106.660172, latitude: 10.762622 }, source: 'EXIF' }), false)
  assert.equal(ap.accessPointsMatch(null, null), true)
})

test('formatKm2 rounds displayed chainage and distance to 2 decimal places', () => {
  assert.equal(ap.formatKm2(0.001), '0.00')
  assert.equal(ap.formatKm2(1.2712123655391705), '1.27')
  assert.equal(ap.formatKm2(1.2702123655391706), '1.27')
  assert.equal(ap.formatKm2(Number.NaN), '—')
})

// Bundle surveyCreateCommands in-memory to verify payload, idempotency, journal & recovery
const cmdSources = await Promise.all([
  '../src/api/versionEtag.ts',
  '../src/api/services/surveyActions.ts',
  '../src/utils/surveyScope.ts',
  '../src/api/services/surveyCreateCommands.ts',
].map(p => readFile(new URL(p, import.meta.url), 'utf8')))

const { code: cmdCode } = await transform(
  cmdSources.map(s => s.replace(/^import .+$/gm, '')).join('\n'),
  { loader: 'ts', format: 'esm' },
)

const storage = new Map()
const posts = []
let failTaskOnce = false
let planStatus = 'PLANNED'

const scope = [{ routeVersionId: 'rv-1', segmentSetId: 'ss-1', segmentIds: ['seg-1'], targetBand: 'SURFACE' }]
// Keep payload/recovery fixtures in the future; production rejects past schedules.
const plannedAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()

globalThis.surveyAccessPointCommandFixture = {
  RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER' },
  useAuthStore: { getState: () => ({ authEpoch: 1, user: { id: 'pm-1', role: 'PROJECT_MANAGER' } }) },
  sessionStorage: {
    getItem: k => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: k => storage.delete(k),
  },
  apiClient: {
    async post(url, body, config) {
      posts.push({ url, body: JSON.parse(JSON.stringify(body)), idempotencyKey: config?.headers?.['Idempotency-Key'] })
      if (url.endsWith('/survey-plans')) {
        planStatus = 'PLANNED'
        return { data: { id: 'plan-1', projectId: 'proj-1', status: 'PLANNED' } }
      }
      if (url.endsWith('/survey-tasks')) {
        if (failTaskOnce) {
          failTaskOnce = false
          throw new Error('Network timeout')
        }
        planStatus = 'IN_PROGRESS'
        return { data: { id: 'task-1', projectId: 'proj-1', status: 'ASSIGNED' } }
      }
      throw new Error('Unexpected POST ' + url)
    },
  },
  surveyPlanningService: {
    async operators() { return [{ id: 'op-1', name: 'Operator 1' }] },
    async projects() { return [{ projectId: 'proj-1', projectCode: 'PRJ1', name: 'Test Project' }] },
    async routes() {
      return [{
        id: 'route-1',
        routeVersionId: 'rv-1',
        serverSet: { id: 'ss-1', routeVersionId: 'rv-1', segments: [{ id: 'seg-1', fromOffsetMeters: 0, toOffsetMeters: 100 }] },
      }]
    },
    async detail(projectId, id, kind) {
      if (kind === 'PLAN') {
        return { id, projectId, status: planStatus, plannedAt, scope }
      }
      return { id, projectId, status: 'ASSIGNED', scope, operatorId: 'op-1', planId: 'plan-1' }
    },
    async records() { return [] },
  },
}

const cmdHeader = 'const { apiClient, surveyPlanningService, RoleCode, useAuthStore, sessionStorage } = globalThis.surveyAccessPointCommandFixture\n'
const { surveyCreateCommands } = await import(
  'data:text/javascript;base64,' + Buffer.from(cmdHeader + cmdCode).toString('base64')
)

function resetHarness() {
  storage.clear()
  posts.length = 0
  failTaskOnce = false
  planStatus = 'PLANNED'
}

test('surveyCreateCommands sends accessPoint ONLY in POST /survey-tasks and NEVER in POST /survey-plans', async () => {
  resetHarness()
  const accessPoint = ap.buildManualAccessPoint(106.660172, 10.762622)
  await surveyCreateCommands.run('proj-1', {
    scope,
    plannedAt,
    surveyType: 'AD_HOC',
    operatorId: 'op-1',
    accessPoint,
  })
  assert.equal(posts.length, 2)
  assert.equal(posts[0].url, '/projects/proj-1/survey-plans')
  assert.equal('accessPoint' in posts[0].body, false)

  assert.equal(posts[1].url, '/projects/proj-1/survey-tasks')
  assert.deepEqual(posts[1].body.accessPoint, {
    point: { longitude: 106.660172, latitude: 10.762622 },
    source: 'MANUAL',
  })
})

test('surveyCreateCommands omits accessPoint cleanly when PM does not select one (optional)', async () => {
  resetHarness()
  await surveyCreateCommands.run('proj-1', {
    scope,
    plannedAt,
    surveyType: 'AD_HOC',
    operatorId: 'op-1',
  })
  assert.equal(posts.length, 2)
  assert.equal('accessPoint' in posts[0].body, false)
  assert.equal('accessPoint' in posts[1].body, false)
})

test('surveyCreateCommands rejects invalid accessPoint before persisting journal or sending POST', async () => {
  resetHarness()
  await assert.rejects(
    surveyCreateCommands.run('proj-1', {
      scope,
      plannedAt,
      surveyType: 'AD_HOC',
      operatorId: 'op-1',
      accessPoint: { point: { longitude: 10.76, latitude: 106.66 }, source: 'MANUAL' },
    }),
    /Vĩ độ điểm tiếp cận/,
  )
  assert.equal(posts.length, 0)
  assert.equal(surveyCreateCommands.pending('proj-1'), null)
})

test('surveyCreateCommands preserves accessPoint and Idempotency-Key across task timeout and reload retry', async () => {
  resetHarness()
  failTaskOnce = true
  const accessPoint = ap.buildManualAccessPoint(106.701234, 10.812345)

  await assert.rejects(
    surveyCreateCommands.run('proj-1', {
      scope,
      plannedAt,
      surveyType: 'AD_HOC',
      operatorId: 'op-1',
      accessPoint,
    }),
    /Network timeout/,
  )

  const saved = surveyCreateCommands.pending('proj-1')
  assert.ok(saved)
  assert.equal(saved.phase, 'TASK')
  assert.deepEqual(saved.input.accessPoint, accessPoint)
  const firstTaskKey = posts[1].idempotencyKey

  // Retry without input (simulating reload recovery)
  await surveyCreateCommands.run('proj-1')
  assert.equal(posts.length, 3)
  assert.equal(posts[2].url, '/projects/proj-1/survey-tasks')
  assert.equal(posts[2].idempotencyKey, firstTaskKey)
  assert.deepEqual(posts[2].body.accessPoint, accessPoint)
  assert.equal(surveyCreateCommands.pending('proj-1').phase, 'DONE')
})

test('surveyCreateCommands stays backward compatible with old journals without accessPoint', async () => {
  resetHarness()
  storage.set('rg_web_survey_create_pm-1_proj-1', JSON.stringify({
    actor: 'pm-1',
    projectId: 'proj-1',
    planId: 'plan-1',
    planReceived: true,
    phase: 'TASK',
    planKey: 'old-plan-key',
    taskKey: 'old-task-key',
    input: { scope, plannedAt, surveyType: 'AD_HOC', operatorId: 'op-1' },
  }))

  const pending = surveyCreateCommands.pending('proj-1')
  assert.equal(pending.input.accessPoint, undefined)

  await surveyCreateCommands.run('proj-1')
  assert.equal(posts.length, 1)
  assert.equal(posts[0].url, '/projects/proj-1/survey-tasks')
  assert.equal(posts[0].idempotencyKey, 'old-task-key')
  assert.equal('accessPoint' in posts[0].body, false)
})

test('reviseRejectedAssignment preserves accessPoint when changing operator/dueAt', () => {
  resetHarness()
  const accessPoint = ap.buildManualAccessPoint(106.65, 10.75)
  storage.set('rg_web_survey_create_pm-1_proj-1', JSON.stringify({
    actor: 'pm-1',
    projectId: 'proj-1',
    planId: 'plan-1',
    planReceived: true,
    taskRejected: true,
    taskAttempted: true,
    phase: 'TASK',
    planKey: 'pk-1',
    taskKey: 'tk-1',
    input: { scope, plannedAt, surveyType: 'AD_HOC', operatorId: 'op-1', accessPoint },
  }))

  surveyCreateCommands.reviseRejectedAssignment('proj-1', 'op-2', '2026-12-12T05:00:00.000Z')
  const updated = surveyCreateCommands.pending('proj-1')
  assert.equal(updated.input.operatorId, 'op-2')
  assert.deepEqual(updated.input.accessPoint, accessPoint)
})

test('operator access is the first point of the full route, with no fallback to a later coordinate', () => {
  const route = [[106.6601723, 10.7626221], [106.67, 10.77], [106.68, 10.78]]
  assert.deepEqual(ap.routeStartAccessPoint(route), {
    point: { longitude: 106.6601723, latitude: 10.7626221 }, source: 'DERIVED',
  })
  assert.equal(ap.routeStartAccessPoint([]), undefined)
  assert.equal(ap.routeStartAccessPoint([[106, 10]]), undefined)
  assert.equal(ap.routeStartAccessPoint([[10, 106], [106, 10]]), undefined)
})

test('UI & sub-flow contract audit: 2-decimal Km, fixed route start, Work Package display, no unsupported fields', async () => {
  const [mapSrc, formSrc, createSrc, panelSrc, actionsSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/create-survey/FlightCorridorMap.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/create-survey/CreateSurveyForm.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/CreateSurvey.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/surveys/SurveyDatasetPanel.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/api/services/surveyActions.ts', import.meta.url), 'utf8'),
  ])

  assert.match(mapSrc, /formatKm2\(sKm\)/)
  assert.match(mapSrc, /formatKm2\(eKm\)/)
  assert.match(mapSrc, /formatKm2\(flightDistanceKm\)/)
  assert.doesNotMatch(mapSrc, /access-point-pick-toggle|access-point-clear|buildManualAccessPoint/)
  assert.doesNotMatch(mapSrc, /flightDistanceKm\.toFixed\(3\)/)

  assert.match(formSrc, /formatKm2\(p\.startKm\)/)
  assert.match(formSrc, /formatKm2\(s\.startStationMeters \/ 1000\)/)
  assert.doesNotMatch(formSrc, /toFixed\(3\)/)

  assert.match(createSrc, /routeStartAccessPoint\(currentProject\?\.defaultCoords\)/)
  assert.match(createSrc, /accessPoint:routeStart/)
  assert.match(createSrc, /pendingCommand \? pendingCommand.input.accessPoint : routeStart/)

  assert.match(panelSrc, /work-package-access-point/)
  assert.match(panelSrc, /formatAccessPointDisplay\(workPackage\.accessPoint\)/)

  // Reassign & supplement must NOT send unsupported accessPoint field
  assert.doesNotMatch(actionsSrc, /accessPoint/)
})
