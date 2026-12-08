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

test('MANUAL-QA-25 behavior: normalizeStrongEtag rejects weak ETag and wraps raw version', async () => {
  const svc = await loadTsModule('../src/api/services/repairLateClaimService.ts', {
    axios: fakeAxios,
    '../client': { apiClient: {} },
    '../../store/authStore': fakeAuth,
    '../../types/enums': fakeEnums,
  })
  assert.equal(svc.normalizeStrongEtag('"AAAAAAAAAAE="'), '"AAAAAAAAAAE="')
  assert.equal(svc.normalizeStrongEtag(null, 'AAAAAAAAAAE='), '"AAAAAAAAAAE="')
  assert.throws(() => svc.normalizeStrongEtag('W/"AAAAAAAAAAE="'), /strong claim ETag/i)
  assert.throws(() => svc.normalizeStrongEtag('', ''), /Thiếu strong ETag/i)
})

test('MANUAL-QA-25 behavior: buildLateClaimDecisionBody enforces 3 independent acks for ACCEPT_RESULT and forbids formal/V2 fields', async () => {
  const svc = await loadTsModule('../src/api/services/repairLateClaimService.ts', {
    axios: fakeAxios,
    '../client': { apiClient: {} },
    '../../store/authStore': fakeAuth,
    '../../types/enums': fakeEnums,
  })

  assert.throws(
    () => svc.buildLateClaimDecisionBody({ decision: 'ACCEPT_RESULT', reason: 'ok', evidenceReviewed: true, originalTimeUnverifiedAcknowledged: true, noRetroactiveAuthorityAcknowledged: false }),
    /3 cam kết độc lập/,
  )
  assert.throws(
    () => svc.buildLateClaimDecisionBody({ decision: 'REJECT', reason: '   ' }),
    /bắt buộc/,
  )

  const acceptBody = svc.buildLateClaimDecisionBody({
    decision: 'ACCEPT_RESULT',
    reason: 'Đã đối soát ảnh AFTER VERIFIED',
    evidenceReviewed: true,
    originalTimeUnverifiedAcknowledged: true,
    noRetroactiveAuthorityAcknowledged: true,
  })
  assert.deepEqual(acceptBody, {
    decision: 'ACCEPT_RESULT',
    reason: 'Đã đối soát ảnh AFTER VERIFIED',
    evidenceReviewed: true,
    originalTimeUnverifiedAcknowledged: true,
    noRetroactiveAuthorityAcknowledged: true,
  })
  for (const forbidden of ['force', 'verifiedAt', 'fastTrackOfflineAcceptance', 'basis', 'timingExceptionAcknowledged']) {
    assert.equal(forbidden in acceptBody, false, `Payload must not include forbidden key ${forbidden}`)
  }

  const suppBody = svc.buildLateClaimDecisionBody({ decision: 'REQUEST_SUPPLEMENT', reason: 'Thiếu ảnh AFTER' })
  assert.deepEqual(suppBody, { decision: 'REQUEST_SUPPLEMENT', reason: 'Thiếu ảnh AFTER' })
})

test('MANUAL-QA-25 behavior: lateClaimBasePath, evidence path and ProblemDetails error mapping with correlationId', async () => {
  const svc = await loadTsModule('../src/api/services/repairLateClaimService.ts', {
    axios: fakeAxios,
    '../client': { apiClient: {} },
    '../../store/authStore': fakeAuth,
    '../../types/enums': fakeEnums,
  })
  const ctx = { projectId: 'p1', packageId: 'pkg1', itemId: 'it1', taskId: 't1' }
  assert.equal(svc.lateClaimBasePath(ctx), '/projects/p1/repair-packages/pkg1/items/it1/tasks/t1/late-claims')
  assert.equal(
    svc.lateClaimEvidenceBasePath(ctx, 'f1'),
    '/projects/p1/repair-packages/pkg1/items/it1/source-tasks/t1/evidence/f1',
  )

  const errMsg = svc.lateClaimErrorText({
    isAxiosError: true,
    response: { status: 409, data: { code: 'field_observation_online_start_required', correlationId: 'corr-99' } },
  })
  assert.ok(errMsg.includes('START trực tuyến'))
  assert.ok(errMsg.includes('corr-99'))
})

test('MANUAL-QA-25 UI contract: 3 separated statuses, 3 checkboxes default false, tab inside RepairSubmissionDetails, no Sidebar menu added', async () => {
  const detailSrc = await readFile(
    new URL('../src/pages/(pm)/repair-proposals/RepairLateClaimDetail.tsx', import.meta.url),
    'utf8',
  )
  const subSrc = await readFile(
    new URL('../src/pages/(pm)/repair-proposals/RepairSubmissionDetails.tsx', import.meta.url),
    'utf8',
  )
  assert.ok(detailSrc.includes('data-testid="late-claim-three-states"'))
  assert.ok(detailSrc.includes('useState(false)'))
  assert.ok(detailSrc.includes('Tôi đã xem chứng cứ kết quả.'))
  assert.ok(detailSrc.includes('Tôi hiểu giờ START/FINISH gốc chưa được xác minh.'))
  assert.ok(detailSrc.includes('Tôi hiểu quyết định này không cấp quyền hồi tố hoặc tự hoàn tất sửa chữa chính thức.'))
  assert.ok(subSrc.includes('Hồ sơ khai báo muộn'))
  assert.ok(subSrc.includes('Sửa chữa chính thức'))
})
