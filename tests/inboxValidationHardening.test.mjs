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
    readFile(new URL('../src/pages/(pm)/ai-review/useAIReviewSurveyActions.ts', import.meta.url), 'utf8'),
  ])
  assert.doesNotMatch(modalSrc, /Cam kết thời hạn hoàn thành \(SLA\)/)
  assert.doesNotMatch(modalSrc, /Khẩn cấp \(24h\)/)
  assert.doesNotMatch(modalSrc, /Chế độ DRONE_RESURVEY/)
  assert.match(modalSrc, /maxLength=\{1000\}/)
  assert.match(modalSrc, /Vui lòng nhập lý do kỹ thuật yêu cầu bổ sung bằng chứng/)
  assert.doesNotMatch(hookSrc, /P2-07/)
  assert.match(hookSrc, /finalReason\.length > 1000/)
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
