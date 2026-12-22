import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

async function loadService(relPath, deps) {
  const source = await readFile(new URL(relPath, import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'ts', format: 'cjs' })
  const mod = { exports: {} }
  new Function('module', 'exports', 'require', code)(mod, mod.exports, name => deps[name])
  return mod.exports
}

const foSvc = await loadService('../src/api/services/fieldObservationService.ts', {
  axios: { isAxiosError: e => Boolean(e && e.isAxiosError) },
  '../client': { apiClient: {} },
  '../../store/authStore': { useAuthStore: { getState: () => ({ authEpoch: 1, user: { id: 'pm-1', role: 'PROJECT_MANAGER' } }) } },
  '../../types/enums': { RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER', SUPERVISOR: 'SUPERVISOR' } },
  './repairLateClaimService': { normalizeStrongEtag: v => v },
})

test('buildFieldObservationDecisionBody enforces required reason, maxLength 2000, and LINK_EXISTING defectId', () => {
  assert.throws(
    () => foSvc.buildFieldObservationDecisionBody({ decision: 'KEEP_NEW', reason: '   ' }, 'orig-1'),
    /Lý do quyết định bắt buộc/,
  )
  assert.throws(
    () => foSvc.buildFieldObservationDecisionBody({ decision: 'KEEP_NEW', reason: 'x'.repeat(2001) }, 'orig-1'),
    /tối đa 2\.000 ký tự/,
  )
  assert.throws(
    () => foSvc.buildFieldObservationDecisionBody({ decision: 'LINK_EXISTING', reason: 'Trùng lỗi hiện có' }, 'orig-1'),
    /khiếm khuyết|defectId/i,
  )

  const keepNew = foSvc.buildFieldObservationDecisionBody(
    { decision: 'KEEP_NEW', reason: '  Đủ ảnh hiện trạng  ' },
    'orig-1',
  )
  assert.deepEqual(keepNew, {
    originId: 'orig-1',
    decision: 'KEEP_NEW',
    reason: 'Đủ ảnh hiện trạng',
  })

  const linkExisting = foSvc.buildFieldObservationDecisionBody(
    { decision: 'LINK_EXISTING', reason: 'Trùng DEF-01', defectId: '11111111-1111-4111-8111-111111111111' },
    'orig-2',
  )
  assert.equal(linkExisting.defectId, '11111111-1111-4111-8111-111111111111')
})

test('fieldObservationErrorText maps 409 field_observation_before_photo_required and concurrency/security errors', () => {
  const beforePhotoErr = foSvc.fieldObservationErrorText({
    isAxiosError: true,
    response: { status: 409, data: { code: 'field_observation_before_photo_required', correlationId: 'corr-1' } },
  })
  assert.match(beforePhotoErr, /ảnh hiện trạng trước sửa chữa đã xác minh/)
  assert.match(beforePhotoErr, /Yêu cầu đội hiện trường bổ sung hồ sơ/)
  assert.match(beforePhotoErr, /corr-1/)

  const conflictErr = foSvc.fieldObservationErrorText({
    isAxiosError: true,
    response: { status: 409, data: { code: 'concurrency_conflict' } },
  })
  assert.match(conflictErr, /đã thay đổi trên máy chủ/)

  const csrfErr = foSvc.fieldObservationErrorText({
    isAxiosError: true,
    response: { status: 403, data: { code: 'csrf_failed' } },
  })
  assert.match(csrfErr, /CSRF/)

  const precondErr = foSvc.fieldObservationErrorText({
    isAxiosError: true,
    response: { status: 428, data: {} },
  })
  assert.match(precondErr, /If-Match/)
})

test('formatObservationReasonCode maps documented BE reason codes to Vietnamese labels', () => {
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
  ]) {
    const label = foSvc.formatObservationReasonCode(code)
    assert.notEqual(label, code)
    assert.ok(label.length > 10)
  }
})

test('RequestSurveyModal removes fake SLA buttons and disabled non-contract controls, adds inline reason validation', async () => {
  const [modalSrc, hookSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/ai-review/RequestSurveyModal.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/useCaseEvidenceRequest.ts', import.meta.url), 'utf8'),
  ])
  assert.doesNotMatch(modalSrc, /Cam kết thời hạn hoàn thành \(SLA\)/)
  assert.doesNotMatch(modalSrc, /Khẩn cấp \(24h\)/)
  assert.doesNotMatch(modalSrc, /Chế độ DRONE_RESURVEY/)
  assert.match(modalSrc, /maxLength=\{1000\}/)
  assert.match(modalSrc, /Vui lòng nhập lý do kỹ thuật yêu cầu bổ sung bằng chứng/)
  assert.doesNotMatch(hookSrc, /P2-07/)
  assert.match(hookSrc, /reason\.trim\(\)\.length <= 1000/)
})

test('FieldObservationsTab & FieldObservationDetail eliminate raw enums, raw reasonCodes.join, and enforce KEEP_NEW BEFORE-photo guard', async () => {
  const [tabSrc, detailSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/ai-review/FieldObservationsTab.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/FieldObservationDetail.tsx', import.meta.url), 'utf8'),
  ])
  assert.doesNotMatch(tabSrc, /reasonCodes\.join/)
  assert.match(tabSrc, /formatObservationReasonCode/)
  assert.doesNotMatch(tabSrc, /\(PENDING_PM\)/)

  assert.match(detailSrc, /missingBeforePhotoForKeepNew/)
  assert.match(detailSrc, /observation-before-photo-error/)
  assert.doesNotMatch(detailSrc, /\(KEEP_NEW\)/)
  assert.doesNotMatch(detailSrc, /\(LINK_EXISTING\)/)
  assert.doesNotMatch(detailSrc, /\(REJECT\)/)
  assert.doesNotMatch(detailSrc, /KNOWN:/)
  assert.doesNotMatch(detailSrc, /repair: null/)
})

test('TriageProjectModal, LinkReportsModal, NoDefectModal, PublishModal, ReviewFilterBar enforce inline errors and semantic tokens', async () => {
  const [triageSrc, linkSrc, noDefectSrc, publishSrc, filterSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/ai-review/TriageProjectModal.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/LinkReportsModal.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/NoDefectModal.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/PublishModal.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/ReviewFilterBar.tsx', import.meta.url), 'utf8'),
  ])
  assert.match(triageSrc, /triage-err-method/)
  assert.match(triageSrc, /triage-err-geometry/)
  assert.match(linkSrc, /link-err-reports/)
  assert.match(linkSrc, /link-err-notes/)
  assert.doesNotMatch(linkSrc, /text-rose-700|text-amber-800|border-slate-100/)
  assert.doesNotMatch(noDefectSrc, /text-rose-700/)
  assert.doesNotMatch(publishSrc, /BE không cho công bố/)
  assert.match(filterSrc, /Đã liên kết trùng/)
  assert.doesNotMatch(filterSrc, /Đã gộp trùng/)
})

test('FieldObservationDetail only pre-blocks KEEP_NEW when server explicitly returns empty evidence array, SpatialMergeModal is read-only advisory, and handleUnlinkReport enforces PM guard', async () => {
  const [detailSrc, mergeSrc, linkActionsSrc, actionsSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/ai-review/FieldObservationDetail.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/SpatialMergeModal.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/useAIReviewLinkActions.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/useAIReviewActions.ts', import.meta.url), 'utf8'),
  ])

  assert.match(detailSrc, /Array\.isArray\(detail\?\.evidence\) && detail\.evidence\.length === 0/)
  assert.doesNotMatch(mergeSrc, /Xác nhận gộp phản ánh/)
  assert.doesNotMatch(mergeSrc, /trạng thái <strong>MERGED<\/strong>/)
  assert.match(linkActionsSrc, /user\?\.role !== RoleCode\.PROJECT_MANAGER/)
  assert.doesNotMatch(actionsSrc, /Lỗi Backend/)
})

test('caseEvidenceRequestService enforces PM-only RBAC, input integrity, If-Match, Idempotency-Key, and readback for NEEDS_EVIDENCE', async () => {
  const storage = new Map()
  globalThis.sessionStorage = {
    getItem: k => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: k => storage.delete(k),
  }
  const posts = []
  let role = 'SUPERVISOR'
  let currentVersion = 'AAAAAAAAAAA='
  let currentStatus = 'OPEN'
  const CASE_ID = '11111111-1111-4111-8111-111111111111'
  const PROJ_ID = '22222222-2222-4222-8222-222222222222'

  const evSvc = await loadService('../src/api/services/caseEvidenceRequestService.ts', {
    '../client': {
      apiClient: {
        async post(url, body, cfg) {
          posts.push({ url, body, headers: cfg?.headers })
          currentVersion = 'BBBBBBBBBBB='
          currentStatus = 'AWAITING_EVIDENCE'
          return {
            headers: { etag: '"BBBBBBBBBBB="' },
            data: {
              id: CASE_ID,
              projectId: PROJ_ID,
              status: 'AWAITING_EVIDENCE',
              version: 'BBBBBBBBBBB=',
              conclusion: { outcome: 'NEEDS_EVIDENCE', reason: body.reason },
            },
          }
        },
      },
    },
    '../versionEtag': { verifiedVersionEtag: (h, v) => h === `"${v}"` },
    '../../store/authStore': {
      useAuthStore: { getState: () => ({ authEpoch: 1, user: { id: 'u1', role } }) },
    },
    '../../types/enums': { RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER', SUPERVISOR: 'SUPERVISOR' } },
    './triageService': {
      getCaseSessionKey: () => '1:u1:' + role,
      triageService: {
        async getCaseById(id) {
          return {
            id,
            project_id: PROJ_ID,
            case_status: currentStatus,
            version: currentVersion,
            etag: `"${currentVersion}"`,
            conclusion: currentStatus === 'AWAITING_EVIDENCE' ? 'NEEDS_EVIDENCE' : undefined,
            conclusion_reason: currentStatus === 'AWAITING_EVIDENCE' ? 'Cần ảnh cận cảnh' : undefined,
          }
        },
      },
    },
  })

  // 1. Supervisor MUST be blocked by command guard
  await assert.rejects(
    evSvc.caseEvidenceRequestService.request(CASE_ID, PROJ_ID, 'Cần ảnh cận cảnh', '"AAAAAAAAAAA="'),
    /Chỉ PM/,
  )
  assert.equal(posts.length, 0)

  // 2. PM with empty reason MUST be blocked before POST
  role = 'PROJECT_MANAGER'
  await assert.rejects(
    evSvc.caseEvidenceRequestService.request(CASE_ID, PROJ_ID, '   ', '"AAAAAAAAAAA="'),
    /Thiếu Case\/dự án, lý do/,
  )
  assert.equal(posts.length, 0)

  // 3. Valid PM NEEDS_EVIDENCE request sends If-Match & Idempotency-Key and confirms readback
  const res = await evSvc.caseEvidenceRequestService.request(CASE_ID, PROJ_ID, 'Cần ảnh cận cảnh', '"AAAAAAAAAAA="')
  assert.equal(posts.length, 1)
  assert.equal(posts[0].url, `/cases/${CASE_ID}/conclusions`)
  assert.equal(posts[0].body.outcome, 'NEEDS_EVIDENCE')
  assert.equal(posts[0].body.reason, 'Cần ảnh cận cảnh')
  assert.equal(posts[0].headers['If-Match'], '"AAAAAAAAAAA="')
  assert.ok(posts[0].headers['Idempotency-Key'])
  assert.equal(res.requestVerified, true)
  assert.equal(evSvc.caseEvidenceRequestService.pending(CASE_ID), null)
})


test('formatKmTrunc2 truncates Km to exactly 2 decimal places without rounding and preserves data quality helpers', async () => {
  const dp = await loadService('../src/pages/(pm)/ai-review/drawerPresentation.ts', {})
  assert.equal(dp.formatKmTrunc2(1.27999), '1.27')
  assert.equal(dp.formatKmTrunc2(1.2712123655391705), '1.27')
  assert.equal(dp.formatKmTrunc2(0.001), '0.00')
  assert.equal(dp.formatKmTrunc2(0.009), '0.00')
  assert.equal(dp.formatKmTrunc2(1.15), '1.15')
  assert.equal(dp.formatKmTrunc2(1.2), '1.20')
  assert.equal(dp.formatKmTrunc2(0), '0.00')
  assert.equal(dp.formatKmTrunc2(-0), '0.00')
  assert.equal(dp.formatKmTrunc2(12.9999), '12.99')
  assert.equal(dp.formatKmTrunc2(Number.NaN), '—')
  assert.equal(dp.formatKmTrunc2(null), '—')
  assert.equal(dp.formatKmTrunc2(undefined), '—')

  assert.notEqual(dp.formatRoutingMissingReason('MISSING_GPS'), 'MISSING_GPS')
  assert.notEqual(dp.formatObservationHistoryEvent('SUBMITTED', null), 'SUBMITTED')
  assert.notEqual(dp.formatObservationHistoryEvent(null, 'KEEP_NEW'), 'KEEP_NEW')
  assert.notEqual(dp.formatStopConditionLabel('TRAFFIC_HAZARD'), 'TRAFFIC_HAZARD')
})

test('fieldObservationService.decide verifies all 4 decisions (KEEP_NEW, LINK_EXISTING, REQUEST_SUPPLEMENT, REJECT), 409 before-photo, timeout replay, and Supervisor RBAC block', async () => {
  const storage = new Map()
  globalThis.sessionStorage = {
    getItem: k => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: k => storage.delete(k),
  }
  const posts = []
  let role = 'SUPERVISOR'
  let postHandler = async () => ({ data: {}, headers: {} })
  const PROJ_ID = '11111111-1111-4111-8111-111111111111'
  const OBS_ID = '22222222-2222-4222-8222-222222222222'
  const DEF_ID = '33333333-3333-4333-8333-333333333333'

  let currentDetail = { id: OBS_ID, projectId: PROJ_ID, state: 'PENDING_PM', reasonCodes: [], history: [], evidence: [{ fileId: 'f1', checksumSha256: 'abc' }] }
  const svc = await loadService('../src/api/services/fieldObservationService.ts', {
    axios: { isAxiosError: e => Boolean(e && e.isAxiosError) },
    '../client': {
      apiClient: {
        async post(url, body, cfg) {
          const parsedBody = typeof body === 'string' ? JSON.parse(body) : body
          posts.push({ url, body: parsedBody, headers: cfg?.headers })
          return postHandler(url, parsedBody, cfg)
        },
        async get() {
          return {
            headers: { etag: '"CCCCCCCCCCC="' },
            data: currentDetail,
          }
        },
      },
    },
    '../../store/authStore': {
      useAuthStore: { getState: () => ({ authEpoch: 1, isAuthenticated: true, token: null, ensureCsrfToken: async () => 'csrf-token', user: { id: 'actor-1', role } }) },
    },
    '../../types/enums': { RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER', SUPERVISOR: 'SUPERVISOR' } },
    './repairLateClaimService': { normalizeStrongEtag: v => (v?.startsWith('"') ? v : `"${v}"`) },
  })

  // 1. Supervisor MUST be blocked before POST
  await assert.rejects(
    svc.fieldObservationService.decide(PROJ_ID, OBS_ID, { decision: 'KEEP_NEW', reason: 'Test' }, '"AAAAAAAAAAA="'),
    /Chỉ huy trưởng|PM/i,
  )
  assert.equal(posts.length, 0)

  // 2a. PM KEEP_NEW hitting 409 field_observation_before_photo_required clears journal so PM can switch to REQUEST_SUPPLEMENT
  role = 'PROJECT_MANAGER'
  postHandler = async () => {
    const err = new Error('conflict')
    err.isAxiosError = true
    err.response = { status: 409, data: { code: 'field_observation_before_photo_required' } }
    throw err
  }
  await assert.rejects(
    svc.fieldObservationService.decide(PROJ_ID, OBS_ID, { decision: 'KEEP_NEW', reason: 'Tạo mới' }, '"AAAAAAAAAAA="'),
  )
  assert.equal(posts.length, 1)
  assert.equal(posts[0].body.decision, 'KEEP_NEW')
  assert.equal(svc.fieldObservationService.pendingDecision(PROJ_ID, OBS_ID), null)

  // 2b. PM hitting 409 concurrency_conflict marks journal conflict = true
  postHandler = async () => {
    const err = new Error('concurrency')
    err.isAxiosError = true
    err.response = { status: 409, data: { code: 'concurrency_conflict' } }
    throw err
  }
  await assert.rejects(
    svc.fieldObservationService.decide(PROJ_ID, OBS_ID, { decision: 'KEEP_NEW', reason: 'Tạo mới' }, '"AAAAAAAAAAA="'),
  )
  assert.equal(svc.fieldObservationService.pendingDecision(PROJ_ID, OBS_ID)?.conflict, true)
  svc.fieldObservationService.discardPendingDecision(PROJ_ID, OBS_ID)

  // 3. PM KEEP_NEW after Crew supplement succeeds with exact payload & readback
  postHandler = async (_url, body) => {
    currentDetail = { id: OBS_ID, projectId: PROJ_ID, state: 'KEEP_NEW', defectId: DEF_ID, reasonCodes: [], history: [{ id: 'h1', decision: 'KEEP_NEW', reason: body.reason }], evidence: [{ fileId: 'f1', checksumSha256: 'abc' }] }
    return { status: 201, headers: { etag: '"BBBBBBBBBBB="' }, data: currentDetail }
  }
  const keepRes = await svc.fieldObservationService.decide(PROJ_ID, OBS_ID, { decision: 'KEEP_NEW', reason: 'Đã đủ ảnh hiện trạng' }, '"BBBBBBBBBBB="')
  assert.equal(keepRes.detail.state, 'KEEP_NEW')
  assert.equal(keepRes.detail.defectId, DEF_ID)
  assert.equal(svc.fieldObservationService.pendingDecision(PROJ_ID, OBS_ID), null)

  // 4. PM LINK_EXISTING: missing defectId blocked before POST, valid sends exact defectId
  const beforeLinkCount = posts.length
  await assert.rejects(
    svc.fieldObservationService.decide(PROJ_ID, OBS_ID, { decision: 'LINK_EXISTING', reason: 'Trùng lỗi' }, '"BBBBBBBBBBB="'),
    /khiếm khuyết|defectId/i,
  )
  assert.equal(posts.length, beforeLinkCount)
  postHandler = async (_url, body) => {
    currentDetail = { id: OBS_ID, projectId: PROJ_ID, state: 'LINK_EXISTING', defectId: body.defectId, reasonCodes: [], history: [] }
    return { status: 201, headers: { etag: '"CCCCCCCCCCC="' }, data: currentDetail }
  }
  const linkRes = await svc.fieldObservationService.decide(PROJ_ID, OBS_ID, { decision: 'LINK_EXISTING', reason: 'Trùng DEF-3333', defectId: DEF_ID }, '"BBBBBBBBBBB="')
  assert.equal(posts[posts.length - 1].body.defectId, DEF_ID)
  assert.equal(linkRes.detail.state, 'LINK_EXISTING')

  // 5. PM REQUEST_SUPPLEMENT + timeout replay keeps identical originId & Idempotency-Key
  let attempt = 0
  postHandler = async (_url, body) => {
    attempt++
    if (attempt === 1) throw new Error('ECONNABORTED timeout')
    currentDetail = { id: OBS_ID, projectId: PROJ_ID, state: 'SUPPLEMENT_REQUIRED', reasonCodes: [], history: [{ id: 'h2', decision: 'REQUEST_SUPPLEMENT', reason: body.reason }] }
    return { status: 201, headers: { etag: '"DDDDDDDDDDD="' }, data: currentDetail }
  }
  await assert.rejects(
    svc.fieldObservationService.decide(PROJ_ID, OBS_ID, { decision: 'REQUEST_SUPPLEMENT', reason: 'Bổ sung ảnh toàn cảnh' }, '"CCCCCCCCCCC="'),
    /timeout/,
  )
  const held = svc.fieldObservationService.pendingDecision(PROJ_ID, OBS_ID)
  assert.ok(held?.originId)
  assert.ok(held?.key)
  const suppRes = await svc.fieldObservationService.decide(
    PROJ_ID,
    OBS_ID,
    { decision: 'REQUEST_SUPPLEMENT', reason: 'Bổ sung ảnh toàn cảnh' },
    '"CCCCCCCCCCC="',
    { replayPending: true },
  )
  assert.equal(suppRes.detail.state, 'SUPPLEMENT_REQUIRED')
  assert.equal(posts[posts.length - 1].body.originId, held.originId)
  assert.equal(posts[posts.length - 1].headers['Idempotency-Key'], held.key)
  assert.equal(svc.fieldObservationService.pendingDecision(PROJ_ID, OBS_ID), null)

  // 6. PM REJECT valid submit
  postHandler = async (_url, body) => {
    currentDetail = { id: OBS_ID, projectId: PROJ_ID, state: 'REJECTED', reasonCodes: [], history: [{ id: 'h3', decision: 'REJECT', reason: body.reason }] }
    return { status: 201, headers: { etag: '"EEEEEEEEEEE="' }, data: currentDetail }
  }
  const rejRes = await svc.fieldObservationService.decide(PROJ_ID, OBS_ID, { decision: 'REJECT', reason: 'Báo nhầm ngoài tuyến' }, '"DDDDDDDDDDD="')
  assert.equal(posts[posts.length - 1].body.decision, 'REJECT')
  assert.equal(rejRes.detail.state, 'REJECTED')
})

test('routingMapService.decide enforces Supervisor-only RBAC, reason/attestation validation, If-Match, Idempotency-Key, timeout replay, and readback', async () => {
  const storage = new Map()
  globalThis.sessionStorage = {
    getItem: k => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: k => storage.delete(k),
  }
  const posts = []
  let role = 'PROJECT_MANAGER'
  let postAttempt = 0
  const CASE_ID = '11111111-1111-4111-8111-111111111111'
  const REP_ID = '22222222-2222-4222-8222-222222222222'
  const DEC_ID = '33333333-3333-4333-8333-333333333333'

  const rSvc = await loadService('../src/api/services/routingMapService.ts', {
    axios: { isAxiosError: e => Boolean(e && e.isAxiosError) },
    '../client': {
      apiClient: {
        async post(url, body, cfg) {
          posts.push({ url, body, headers: cfg?.headers })
          postAttempt++
          if (postAttempt === 1) throw new Error('Network timeout')
          return {
            data: {
              caseVersion: 'BBBBBBBBBBB=',
              decision: {
                decisionId: DEC_ID,
                outcome: body.outcome,
                reason: body.reason,
                reportId: body.reportId,
                evidenceId: body.evidenceId ?? null,
                state: 'EFFECTIVE',
                decidedAt: '2026-12-08T10:00:00Z',
              },
            },
          }
        },
        async get(url) {
          if (url === `/cases/${CASE_ID}`) return { data: { id: CASE_ID, version: 'BBBBBBBBBBB=' } }
          if (url === `/cases/${CASE_ID}/routing-decisions`) {
            return {
              data: {
                items: [{ decisionId: DEC_ID, outcome: 'NEEDS_LOCATION_EVIDENCE', reportId: REP_ID, evidenceId: null, state: 'EFFECTIVE' }],
                nextCursor: null,
              },
            }
          }
          throw new Error('Unexpected GET ' + url)
        },
      },
    },
    '../../store/authStore': {
      useAuthStore: { getState: () => ({ authEpoch: 1, user: { id: 'sup-1', role }, isAuthenticated: true }) },
    },
  })

  // 1. PM blocked
  await assert.rejects(
    rSvc.routingMapService.decide(CASE_ID, { outcome: 'NEEDS_LOCATION_EVIDENCE', reason: 'Thiếu GPS', reportId: REP_ID }, '"AAAAAAAAAAA="'),
    /Chỉ Giám sát/,
  )
  assert.equal(posts.length, 0)

  // 2. Supervisor with empty reason or missing attestation for OUTSIDE_COMPANY_SCOPE blocked
  role = 'SUPERVISOR'
  await assert.rejects(
    rSvc.routingMapService.decide(CASE_ID, { outcome: 'NEEDS_LOCATION_EVIDENCE', reason: '  ', reportId: REP_ID }, '"AAAAAAAAAAA="'),
    /Lý do bắt buộc/,
  )
  await assert.rejects(
    rSvc.routingMapService.decide(CASE_ID, { outcome: 'OUTSIDE_COMPANY_SCOPE', reason: 'Ngoài tuyến', reportId: REP_ID }, '"AAAAAAAAAAA="'),
    /cam kết có căn cứ/,
  )
  assert.equal(posts.length, 0)

  // 3. Valid Supervisor submit hits timeout -> preserves journal -> replay sends identical Idempotency-Key & passes readback
  await assert.rejects(
    rSvc.routingMapService.decide(CASE_ID, { outcome: 'NEEDS_LOCATION_EVIDENCE', reason: 'Ảnh thiếu GPS', reportId: REP_ID }, '"AAAAAAAAAAA="'),
    /Network timeout/,
  )
  const pending = rSvc.routingMapService.pending(CASE_ID)
  assert.ok(pending?.key)
  const receipt = await rSvc.routingMapService.decide(
    CASE_ID,
    { outcome: 'NEEDS_LOCATION_EVIDENCE', reason: 'Ảnh thiếu GPS', reportId: REP_ID },
    '"AAAAAAAAAAA="',
  )
  assert.equal(posts.length, 2)
  assert.equal(posts[1].headers['Idempotency-Key'], pending.key)
  assert.equal(posts[1].headers['If-Match'], '"AAAAAAAAAAA="')
  assert.equal(receipt.decision.decisionId, DEC_ID)
  assert.equal(rSvc.routingMapService.pending(CASE_ID), null)
})

test('Inbox UI/UX Information Simplification removes fake pagination, internal jargon, raw UUID leaks, and adds FieldObservation search & linkDefectId cleanup', async () => {
  const [tableSrc, decisionSrc, headerSrc, obsDetailSrc, obsTabSrc, triageSrc, routingSrc, mergeSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/ai-review/ReviewCasesTable.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/DrawerDecisionForm.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/DrawerHeader.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/FieldObservationDetail.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/FieldObservationsTab.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/TriageProjectModal.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/ReportRoutingPanel.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/SpatialMergeModal.tsx', import.meta.url), 'utf8'),
  ])

  assert.doesNotMatch(tableSrc, /chevron_left|chevron_right/)
  assert.doesNotMatch(decisionSrc, /Spec 17_10|Đã ghi nhận CSDL|'Hôm nay'/)
  assert.doesNotMatch(headerSrc, /bg-white|text-brand-dark/)
  assert.doesNotMatch(obsDetailSrc, /observation-technical-details|checksumSha256|OBS-|GRANT-/)
  assert.match(obsDetailSrc, /Xử lý ghi nhận/)
  assert.match(obsDetailSrc, /if \(nextDecision !== 'LINK_EXISTING'\) setLinkDefectId\(''\)/)
  assert.doesNotMatch(obsDetailSrc, /execution-start trực tuyến/)
  assert.match(obsTabSrc, /field-observation-search/)
  assert.match(triageSrc, /formatKmTrunc2/)
  assert.doesNotMatch(triageSrc, /Dữ liệu chưa đầy đủ|tuyến ứng viên/)
  assert.match(triageSrc, /routingEvaluationVersion: evalState\.version/)
  assert.match(routingSrc, /formatCaseDate\(d\.decidedAt\)/)
  assert.match(routingSrc, /formatRoutingMissingReason/)
  assert.doesNotMatch(mergeSrc, /Sẽ gộp ảnh/)
})
