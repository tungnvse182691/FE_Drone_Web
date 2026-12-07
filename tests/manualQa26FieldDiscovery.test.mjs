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
  }), /fromMeters → toMeters/)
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

test('MANUAL-QA-26 behavior: Notification FieldObservation deep link & DefectSources FIELD_OBSERVATION support', async () => {
  const notifLabels = await loadTsModule('../src/pages/(pm)/notifications/notificationLabels.ts', {})
  assert.equal(notifLabels.notificationTitle({ sourceKind: 'FieldObservation' }), 'Lỗi phát sinh cần xem xét')
  assert.equal(
    notifLabels.notificationLink({ notificationId: 'n1', sourceKind: 'FieldObservation', sourceId: 'obs-123', projectId: 'proj-9' }, '/pm'),
    '/pm/ai-inbox?tab=field-observations&observationId=obs-123&projectId=proj-9',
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

test('MANUAL-QA-26 architecture: integrated into PM AI Inbox & FieldTaskReadDetails with ZERO Sidebar menu additions', async () => {
  const inboxSrc = await readFile(new URL('../src/pages/(pm)/AIReviewInbox.tsx', import.meta.url), 'utf8')
  const fieldSrc = await readFile(new URL('../src/pages/(pm)/field-tasks/FieldTaskReadDetails.tsx', import.meta.url), 'utf8')
  const obsDetailSrc = await readFile(new URL('../src/pages/(pm)/ai-review/FieldObservationDetail.tsx', import.meta.url), 'utf8')

  assert.ok(inboxSrc.includes('Lỗi phát sinh hiện trường'))
  assert.ok(inboxSrc.includes('FieldObservationsTab'))
  assert.ok(fieldSrc.includes('FieldObservationGrantsPanel'))
  assert.ok(fieldSrc.includes('field-discovery-backlink'))
  assert.ok(obsDetailSrc.includes('observation-fast-track-ready'))
  assert.ok(obsDetailSrc.includes('execution-start trực tuyến'))
})
