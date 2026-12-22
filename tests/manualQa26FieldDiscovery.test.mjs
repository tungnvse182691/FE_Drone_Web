import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

async function loadTsModule(relPath, mocks = {}) {
  const src = await readFile(new URL(relPath, import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const mod = { exports: {} }
  const req = (id) => {
    if (id in mocks) return mocks[id]
    throw new Error(`Unexpected import in test: ${id}`)
  }
  new Function('exports', 'require', 'module', outputText)(mod.exports, req, mod)
  return mod.exports
}

const fakeAxios = { isAxiosError: (e) => Boolean(e && e.isAxiosError) }
const fakeAuth = {
  useAuthStore: {
    getState: () => ({
      isAuthenticated: true,
      authEpoch: 1,
      token: null,
      user: { id: 'pm-1', role: 'PROJECT_MANAGER' },
      ensureCsrfToken: async () => 'csrf-tok',
    }),
  },
}
const fakeEnums = { RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER', SUPERVISOR: 'SUPERVISOR' } }

test('MANUAL-QA-26 behavior: computeGrantStatus and validateCreateGrantInput enforce real scope & time window', async () => {
  const lateSvc = await loadTsModule('../src/api/services/repairLateClaimService.ts', {
    axios: fakeAxios,
    '../client': { apiClient: {} },
    '../../store/authStore': fakeAuth,
    '../../types/enums': fakeEnums,
  })
  const grantSvc = await loadTsModule('../src/api/services/fieldObservationGrantService.ts', {
    axios: fakeAxios,
    '../client': { apiClient: {} },
    '../../store/authStore': fakeAuth,
    '../../types/enums': fakeEnums,
    './repairLateClaimService': lateSvc,
    './unifiedFieldService': { strongVersion: value => value },
  })

  const now = Date.parse('2026-12-07T10:00:00Z')
  assert.equal(grantSvc.computeGrantStatus({ startsAt: '2026-12-07T08:00:00Z', endsAt: '2026-12-07T12:00:00Z', revokedAt: null }, now), 'ACTIVE')
  assert.equal(grantSvc.computeGrantStatus({ startsAt: '2026-12-07T11:00:00Z', endsAt: '2026-12-07T12:00:00Z', revokedAt: null }, now), 'UPCOMING')
  assert.equal(grantSvc.computeGrantStatus({ startsAt: '2026-12-07T06:00:00Z', endsAt: '2026-12-07T09:00:00Z', revokedAt: null }, now), 'EXPIRED')
  assert.equal(grantSvc.computeGrantStatus({ startsAt: '2026-12-07T08:00:00Z', endsAt: '2026-12-07T12:00:00Z', revokedAt: '2026-12-07T09:30:00Z' }, now), 'REVOKED')

  assert.throws(() => grantSvc.validateCreateGrantInput({
    assignmentId: 'a1',
    policyRevisionId: 'pol1',
    segmentId: 'seg1',
    scope: { physicalRoadId: 'r1', routeVersionId: 'rv1', segmentSetId: 'ss1', fromMeters: 100, toMeters: 50, offsetFromMeters: 0, offsetToMeters: 3.5 },
    repairPlan: 'Vá ổ gà',
    startsAt: '2026-12-07T08:00:00Z',
    endsAt: '2026-12-07T12:00:00Z',
  }, { nowMs: now }), /Lý trình kết thúc phải lớn hơn lý trình bắt đầu/)

  // Out-of-segment bounds, invalid offset, and endsAt > taskDueAt
  assert.match(grantSvc.grantDistanceError(0, 250, { min: 10, max: 200 }), /nhỏ hơn mốc đầu phân đoạn/)
  assert.match(grantSvc.grantDistanceError(20, 250, { min: 10, max: 200 }), /vượt quá mốc cuối phân đoạn/)
  assert.equal(grantSvc.grantDistanceError(20, 180, { min: 10, max: 200 }), '')
  assert.match(grantSvc.grantOffsetError(3, 3), /Độ lệch ngang đến phải lớn hơn/)
  assert.equal(grantSvc.grantOffsetError(-2, 3.5), '')
  assert.match(
    grantSvc.grantPeriodError('2026-12-07T10:30:00Z', '2026-12-08T12:00:00Z', {
      assignedAt: '2026-12-07T09:00:00Z',
      dueAt: '2026-12-08T00:00:00Z',
      nowMs: now,
    }),
    /không được vượt quá hạn hoàn thành nhiệm vụ gốc/,
  )
  assert.match(
    grantSvc.grantPeriodError('2026-12-07T08:00:00Z', '2026-12-07T12:00:00Z', {
      assignedAt: '2026-12-07T09:00:00Z',
      dueAt: '2026-12-08T00:00:00Z',
      nowMs: now,
    }),
    /không được sớm hơn thời điểm phân công/,
  )

  // Policy eligibility & task status eligibility
  assert.equal(grantSvc.isPolicySupportedForFieldDiscovery({ state: 'PUBLISHED', revision: 1, measurements: [{ code: 'DepressionDepth' }] }), true)
  assert.equal(grantSvc.isPolicySupportedForFieldDiscovery({ state: 'DRAFT', revision: 1, measurements: [{ code: 'DepressionDepth' }] }), false)
  assert.equal(grantSvc.isPolicySupportedForFieldDiscovery({ state: 'PUBLISHED', revision: 1, measurements: [{ code: 'UnknownCode' }] }), false)
  assert.equal(grantSvc.isTaskStatusEligibleForGrant('NewAssigned'), true)
  assert.equal(grantSvc.isTaskStatusEligibleForGrant('InProgress'), true)
  assert.equal(grantSvc.isTaskStatusEligibleForGrant('Submitted'), false)
  assert.equal(grantSvc.isTaskStatusEligibleForGrant('Completed'), false)
})

test('MANUAL-QA-26 behavior: buildFieldObservationDecisionBody & formatObservationReasonCode', async () => {
  const lateSvc = await loadTsModule('../src/api/services/repairLateClaimService.ts', {
    axios: fakeAxios,
    '../client': { apiClient: {} },
    '../../store/authStore': fakeAuth,
    '../../types/enums': fakeEnums,
  })
  const obsSvc = await loadTsModule('../src/api/services/fieldObservationService.ts', {
    axios: fakeAxios,
    '../client': { apiClient: {} },
    '../../store/authStore': fakeAuth,
    '../../types/enums': fakeEnums,
    './repairLateClaimService': lateSvc,
  })

  assert.throws(
    () => obsSvc.buildFieldObservationDecisionBody({ decision: 'LINK_EXISTING', reason: 'Trùng lỗi' }, 'orig-1'),
    /khiếm khuyết hiện có/,
  )
  assert.deepEqual(
    obsSvc.buildFieldObservationDecisionBody({ decision: 'LINK_EXISTING', reason: 'Trùng lỗi', defectId: 'def-1' }, 'orig-1'),
    { originId: 'orig-1', decision: 'LINK_EXISTING', reason: 'Trùng lỗi', defectId: 'def-1' },
  )
  assert.deepEqual(
    obsSvc.buildFieldObservationDecisionBody({ decision: 'KEEP_NEW', reason: 'Tạo mới' }, 'orig-2'),
    { originId: 'orig-2', decision: 'KEEP_NEW', reason: 'Tạo mới' },
  )

  for (const code of [
    'FIELD_GRANT_REQUIRED',
    'FIELD_GRANT_NOT_ACTIVE',
    'FIELD_GRANT_SCOPE_MISMATCH',
    'FIELD_LOCATION_UNVERIFIED',
    'FIELD_COVERAGE_UNVERIFIED',
    'FIELD_BEFORE_EVIDENCE_REQUIRED',
    'FIELD_SCOPE_CONFLICT',
    'FIELD_CHECKLIST_VERSION_MISMATCH',
    'STOP_CONDITION_OBSERVATION_UNKNOWN',
    'POLICY_MAX_DEPTH_EXCEEDED',
    'CUSTOM_UNKNOWN_CODE',
  ]) {
    const label = obsSvc.formatObservationReasonCode(code)
    assert.ok(label.length > 5, `Reason code ${code} must produce readable Vietnamese text`)
  }
})

test('a received source decision reconciles with GET and protects the pending intent', async t => {
  const entries = new Map()
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key),
  } })
  t.after(() => oldStorage
    ? Object.defineProperty(globalThis, 'sessionStorage', oldStorage)
    : Reflect.deleteProperty(globalThis, 'sessionStorage'))

  let writes = 0
  let reads = 0
  const apiClient = {
    post: async () => { writes++; return { status: 201, headers: {} } },
    get: async () => {
      if (++reads === 1) throw new Error('Read unavailable after commit')
      return { data: { id: 'obs-1', state: 'KEEP_NEW', version: 'v2' }, headers: { etag: '"v2"' } }
    },
  }
  const deps = { axios: fakeAxios, '../client': { apiClient }, '../../store/authStore': fakeAuth, '../../types/enums': fakeEnums }
  const lateSvc = await loadTsModule('../src/api/services/repairLateClaimService.ts', deps)
  const { fieldObservationService } = await loadTsModule('../src/api/services/fieldObservationService.ts',
    { ...deps, './repairLateClaimService': lateSvc })
  const input = { decision: 'KEEP_NEW', reason: 'Xác minh lỗi hiện trường' }

  await assert.rejects(fieldObservationService.decide('p', 'obs-1', input, '"v1"'), /Read unavailable after commit/)
  await assert.rejects(fieldObservationService.decide('p', 'obs-1', input, '"v1"'), /đang chờ đối soát/)
  const result = await fieldObservationService.decide('p', 'obs-1', input, '"v1"', { replayPending: true })
  assert.equal(result.detail.version, 'v2')
  assert.equal(result.replayed, true)
  assert.equal(writes, 1)
  assert.equal(entries.size, 0)
})

test('MANUAL-QA-26 behavior: Notification FieldObservation deep link & DefectSources FIELD_OBSERVATION support', async () => {
  const notifLabels = await loadTsModule('../src/pages/(pm)/notifications/notificationLabels.ts', {})
  assert.equal(notifLabels.notificationTitle({ sourceKind: 'FieldObservation' }), 'Lỗi phát sinh cần xem xét')
  assert.equal(
    notifLabels.notificationLink({ notificationId: 'n1', sourceKind: 'FieldObservation', sourceId: 'obs-123', projectId: 'proj-9' }, '/pm'),
    '/pm/defect-stock?tab=pending&observationId=obs-123&projectId=proj-9',
  )

  const defectSources = await loadTsModule('../src/api/services/defectSourcesService.ts', {
    '../client': { apiClient: {} },
    './alignmentService': { utmNorthToWgs84: () => [0, 0] },
  })
  assert.equal(
    defectSources.defectEvidencePath(
      'proj-1',
      { kind: 'FIELD_OBSERVATION_BEFORE', fileId: 'file-42', contentPath: '/api/v1/files/file-42/content' },
      { sourceKind: 'FIELD_OBSERVATION', sourceId: 'obs-1' },
    ),
    '/files/file-42/content',
  )
})

test('MANUAL-QA-26 architecture: uses Kho loi for field observations and preserves the task detail entry point', async () => {
  const inboxSrc = await readFile(new URL('../src/pages/(pm)/AIReviewInbox.tsx', import.meta.url), 'utf8')
  const fieldSrc = await readFile(new URL('../src/pages/(pm)/field-tasks/FieldTaskReadDetails.tsx', import.meta.url), 'utf8')
  const obsDetailSrc = await readFile(new URL('../src/pages/(pm)/ai-review/FieldObservationDetail.tsx', import.meta.url), 'utf8')

  const stockSrc = await readFile(new URL('../src/pages/(pm)/DefectStock.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(inboxSrc, /<FieldObservationsTab/)
  assert.match(inboxSrc, /current\.get\('tab'\) === 'field-observations'/)
  assert.match(inboxSrc, /<Navigate replace to=\{'\/pm\/defect-stock\?'/)
  assert.match(stockSrc, /Lỗi phát sinh hiện trường/)
  assert.match(stockSrc, /stockStage="pending"/)
  assert.match(fieldSrc, /role === 'PROJECT_MANAGER' && !held && isTaskStatusEligibleForGrant\(current.task\.status\) && <FieldObservationGrantsPanel pointExecution/)
  assert.ok(fieldSrc.includes('field-discovery-backlink'))
  assert.ok(obsDetailSrc.includes('observation-fast-track-ready'))
  assert.ok(obsDetailSrc.includes('observation-open-child-task'))
  assert.ok(obsDetailSrc.includes('/pm/defect-stock/'))
  assert.ok(!obsDetailSrc.includes('/verify-a?project='))

  const grantPanelSrc = await readFile(new URL('../src/pages/(pm)/field-tasks/FieldObservationGrantsPanel.tsx', import.meta.url), 'utf8')
  assert.ok(grantPanelSrc.includes('Cấp quyền sửa nhanh theo chuyến'))
  assert.ok(grantPanelSrc.includes('Độ lệch ngang từ (m)'))
  assert.ok(grantPanelSrc.includes('Mở cấu hình chính sách'))
  assert.ok(!grantPanelSrc.includes('(assignmentId)'))
  assert.ok(!grantPanelSrc.includes('(segmentId UUID)'))
  assert.ok(!grantPanelSrc.includes('(startsAt)'))
  assert.ok(!grantPanelSrc.includes('(endsAt)'))
  assert.ok(!grantPanelSrc.includes('(repairPlan)'))
  assert.ok(!grantPanelSrc.includes('(PUBLISHED)'))
})
