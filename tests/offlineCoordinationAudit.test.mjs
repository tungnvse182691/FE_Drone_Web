import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

async function loadTs(relPath, deps = {}) {
  const source = await readFile(new URL(relPath, import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'ts', format: 'cjs' })
  const mod = { exports: {} }
  new Function('module', 'exports', 'require', code)(mod, mod.exports, name => deps[name])
  return mod.exports
}

test('AcceptanceList builds project dropdown from authorized projectCatalogQuery, preserves duplicate names, distinguishes 403, and separates pending PM vs SUP KPIs', async () => {
  const src = await readFile(new URL('../src/pages/(sup)/AcceptanceList.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(src, /packages\.forEach\(\(p\)\s*=>\s*map\.set\(p\.project_id/)
  assert.match(src, /const items = catalog\.data \?\? \[\]/)
  assert.match(src, /data-testid="acceptance-project-filter"/)
  assert.match(src, /data-testid="acceptance-forbidden"/)
  assert.match(src, /data-testid="acceptance-kpi-scope"/)
  assert.match(src, /data-testid="acceptance-pending-breakdown"/)
  assert.match(src, /it\.step === 'PM_REVIEW' \|\| it\.step === 'PM_CONFIRM'/)
  assert.match(src, /it\.step === 'SUP_CONFIRM'/)
  assert.match(src, /isDup \? `\$\{baseName\} \(\$\{disambiguator\}\)` : baseName/)
})

test('offlineCoordinationService distinguishes grantEffect (ACTIVE/EXPIRED/REVOKED/MISSING), deviceState, and Vietnamese error/reason codes', async () => {
  const svc = await loadTs('../src/api/services/offlineCoordinationService.ts', {
    '../client': { apiClient: {} },
    '../../store/authStore': { useAuthStore: { getState: () => ({ authEpoch: 1, user: { id: 'u1', role: 'PROJECT_MANAGER' } }) } },
    '../../types/enums': { RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER', SUPERVISOR: 'SUPERVISOR' } },
  })

  const now = Date.parse('2026-12-09T10:00:00Z')
  assert.equal(svc.grantEffect({ revokedAt: '2026-12-09T09:00:00Z', expiresAt: '2026-12-10T10:00:00Z' }, now), 'REVOKED')
  assert.equal(svc.grantEffect({ revokedAt: null, expiresAt: '2026-12-10T10:00:00Z' }, now), 'ACTIVE')
  assert.equal(svc.grantEffect({ revokedAt: null, expiresAt: '2026-12-09T09:59:59Z' }, now), 'EXPIRED')
  assert.equal(svc.grantEffect({ expiresAt: '2026-12-10T10:00:00Z' }, now), 'MISSING')

  assert.equal(svc.deviceState({ revokedAt: '2026-12-09T08:00:00Z' }), 'REVOKED')
  assert.equal(svc.deviceState({ revokedAt: null }), 'NOT_REVOKED')
  assert.equal(svc.deviceState({}), 'MISSING')

  assert.match(svc.offlineResultReason('origin_content_conflict'), /không khớp/)
  assert.match(svc.offlineResultReason('evidence_upload_required'), /minh chứng/)
  assert.match(svc.offlineResultReason('not_processed'), /chưa xử lý/)
  assert.match(svc.offlineError({ response: { status: 403, data: { code: 'access_forbidden' } } }), /từ chối quyền/)
  assert.match(svc.offlineError({ response: { status: 409, data: { code: 'handover_grant_revoked' } } }), /đã được thu hồi/)
  assert.equal(svc.isUnknownOutcome(new Error('timeout')), true)
  assert.equal(svc.isUnknownOutcome({ response: { status: 503 } }), true)
  assert.equal(svc.isUnknownOutcome({ response: { status: 409 } }), false)
})

test('offlineCoordinationService.revoke blocks empty reason, sends Idempotency-Key without If-Match, and readOfflineArtifact enforces role & project integrity', async () => {
  const posts = []
  let role = 'CREW'
  let authEpoch = 1
  const PROJ_ID = '11111111-1111-4111-8111-111111111111'
  const ART_ID = '22222222-2222-4222-8222-222222222222'
  const DEV_ID = '33333333-3333-4333-8333-333333333333'

  const svc = await loadTs('../src/api/services/offlineCoordinationService.ts', {
    '../client': {
      apiClient: {
        async post(url, body, cfg) {
          posts.push({ url, body, headers: cfg?.headers })
          return { status: 201, data: { id: DEV_ID, revokedAt: '2026-12-09T10:00:00Z' } }
        },
        async get() {
          return {
            headers: {},
            data: {
              id: ART_ID,
              projectId: PROJ_ID,
              parentPackageId: '44444444-4444-4444-8444-444444444444',
              taskId: '55555555-5555-4555-8555-555555555555',
              captureOriginId: '66666666-6666-4666-8666-666666666666',
              chunkIndex: 0,
            },
          }
        },
      },
    },
    '../../store/authStore': {
      useAuthStore: { getState: () => ({ authEpoch, user: { id: 'u1', role } }) },
    },
    '../../types/enums': { RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER', SUPERVISOR: 'SUPERVISOR' } },
  })

  // Empty/whitespace reason blocked before POST
  await assert.rejects(
    svc.offlineCoordinationService.revoke(PROJ_ID, 'devices', DEV_ID, '   ', 'key-1'),
    /Cần nhập lý do thu hồi/,
  )
  assert.equal(posts.length, 0)

  // Valid revoke sends Idempotency-Key and NO If-Match (per H5 contract)
  const out = await svc.offlineCoordinationService.revoke(PROJ_ID, 'devices', DEV_ID, '  Mất thiết bị  ', 'key-2')
  assert.equal(posts.length, 1)
  assert.equal(posts[0].body.reason, 'Mất thiết bị')
  assert.equal(posts[0].headers['Idempotency-Key'], 'key-2')
  assert.equal(posts[0].headers['If-Match'], undefined)
  assert.equal(out.status, 201)

  // Unauthorized role blocked on readOfflineArtifact
  await assert.rejects(svc.readOfflineArtifact(PROJ_ID, ART_ID), /không có quyền/)
  role = 'PROJECT_MANAGER'
  const art = await svc.readOfflineArtifact(PROJ_ID, ART_ID)
  assert.equal(art.id, ART_ID)
  assert.equal(art.chunkIndex, 0)
})

test('OfflineCoordination, OfflineSyncResults, and OfflineSupervisorActions enforce Vietnam timezone, localized roles, search, copyable IDs, and inline validation', async () => {
  const [coordSrc, syncSrc, supSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/OfflineCoordination.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/OfflineSyncResults.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/OfflineSupervisorActions.tsx', import.meta.url), 'utf8'),
  ])

  assert.match(coordSrc, /timeZone: 'Asia\/Ho_Chi_Minh'/)
  assert.match(coordSrc, /Chỉ huy trưởng \(PM\)/)
  assert.match(coordSrc, /data-testid="offline-list-search"/)
  assert.match(coordSrc, /data-testid="offline-revoke-reason-err"/)
  assert.doesNotMatch(coordSrc, /text-orange-400/)

  assert.match(syncSrc, /data-testid="sync-id-error"/)
  assert.match(syncSrc, /Máy chủ tiếp nhận:/)
  assert.match(syncSrc, /CopyButton/)
  assert.match(syncSrc, /Thông tin đối soát/)

  assert.match(supSrc, /timeZone: 'Asia\/Ho_Chi_Minh'/)
  assert.match(supSrc, /data-testid="grant-reason-error"/)
})
