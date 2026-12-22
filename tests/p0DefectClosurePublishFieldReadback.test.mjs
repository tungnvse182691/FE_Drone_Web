import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

async function loadTs(relPath, deps = {}) {
  const src = await readFile(new URL(`../src/${relPath}`, import.meta.url), 'utf8')
  const { code } = await transform(src, { loader: 'ts', format: 'cjs' })
  const mod = { exports: {} }
  new Function('module', 'require', code)(mod, (name) => deps[name])
  return mod.exports
}

test('P0.5 fieldTaskReadService joins evidenceReferences by captureOriginId, allows offline declaration fileId=null and nullable fileVersion, and blocks mismatches', async () => {
  const auth = { authEpoch: 1, user: { id: 'pm-1', role: 'PROJECT_MANAGER' } }
  let mockSubmission = null
  const svc = await loadTs('api/services/fieldTaskReadService.ts', {
    '../client': {
      apiClient: {
        get: async () => ({ data: mockSubmission }),
      },
    },
    '../versionEtag': { verifiedVersionEtag: () => true },
    '../../store/authStore': { useAuthStore: { getState: () => auth } },
    '../../types/enums': { RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER', SUPERVISOR: 'SUPERVISOR' } },
  })

  // 1. Live Ubuntu P0.5 shape: offline declaration fileId=null, reference has real fileId + matching checksum (case-insensitive)
  mockSubmission = {
    id: 'b272d668-ddac-4d15-a9ab-c03a37acb0ce',
    taskId: '76eb6d91-0e48-4bb8-bcab-6a2665be67a9',
    revision: 1,
    serverReceivedAt: '2026-12-09T18:45:00Z',
    evidence: [
      {
        captureOriginId: 'bdc321dc-1e6b-4d7f-9fbb-2195d04b64da',
        fileId: null,
        purpose: 'MEASUREMENT',
        checksumSha256: '08E89F29AFD487D350E94F7003945DE4969362EE6F7748A83AC6F6D8B8CD5FE1',
      },
    ],
    evidenceReferences: [
      {
        evidenceLinkId: '7147bde8-ea0a-49b6-9972-33a9e20610db',
        captureOriginId: 'bdc321dc-1e6b-4d7f-9fbb-2195d04b64da',
        fileId: '64dcf006-81e7-40dc-b637-c5d0a30ea8ca',
        fileVersion: 'AAAAAAAEe/Q=',
        checksumSha256: '08e89f29afd487d350e94f7003945de4969362ee6f7748a83ac6f6d8b8cd5fe1',
      },
    ],
  }
  const sub = await svc.fieldTaskReadService.submission('proj-1', '76eb6d91-0e48-4bb8-bcab-6a2665be67a9', 'b272d668-ddac-4d15-a9ab-c03a37acb0ce')
  assert.equal(sub.id, 'b272d668-ddac-4d15-a9ab-c03a37acb0ce')
  assert.equal(
    svc.fieldEvidenceFileId(sub, sub.evidence[0]),
    '64dcf006-81e7-40dc-b637-c5d0a30ea8ca',
  )

  // 2. Reference with nullable fileId / fileVersion (offline not yet uploaded) still opens task without crashing
  mockSubmission = {
    id: 'sub-2',
    taskId: 'task-2',
    revision: 1,
    serverReceivedAt: '2026-12-09T18:45:00Z',
    evidence: [{ captureOriginId: 'cap-2', fileId: null, checksumSha256: 'abc123' }],
    evidenceReferences: [{ evidenceLinkId: 'link-2', captureOriginId: 'cap-2', fileId: null, fileVersion: null, checksumSha256: 'abc123' }],
  }
  const sub2 = await svc.fieldTaskReadService.submission('proj-1', 'task-2', 'sub-2')
  assert.equal(svc.fieldEvidenceFileId(sub2, sub2.evidence[0]), null)

  // 3. Checksum mismatch MUST still fail closed
  mockSubmission = {
    id: 'sub-3',
    taskId: 'task-3',
    revision: 1,
    serverReceivedAt: '2026-12-09T18:45:00Z',
    evidence: [{ captureOriginId: 'cap-3', fileId: null, checksumSha256: 'aaaa' }],
    evidenceReferences: [{ evidenceLinkId: 'link-3', captureOriginId: 'cap-3', fileId: 'f3', fileVersion: 'v1', checksumSha256: 'bbbb' }],
  }
  await assert.rejects(() => svc.fieldTaskReadService.submission('proj-1', 'task-3', 'sub-3'), /không khớp/)

  // 4. Declared fileId mismatch with reference fileId MUST still fail closed
  mockSubmission = {
    id: 'sub-4',
    taskId: 'task-4',
    revision: 1,
    serverReceivedAt: '2026-12-09T18:45:00Z',
    evidence: [{ captureOriginId: 'cap-4', fileId: 'file-declared', checksumSha256: 'aaaa' }],
    evidenceReferences: [{ evidenceLinkId: 'link-4', captureOriginId: 'cap-4', fileId: 'file-other', fileVersion: 'v1', checksumSha256: 'aaaa' }],
  }
  await assert.rejects(() => svc.fieldTaskReadService.submission('proj-1', 'task-4', 'sub-4'), /không khớp/)

  // 5. Wrong captureOriginId MUST still fail closed
  mockSubmission = {
    id: 'sub-5',
    taskId: 'task-5',
    revision: 1,
    serverReceivedAt: '2026-12-09T18:45:00Z',
    evidence: [{ captureOriginId: 'cap-a', fileId: null, checksumSha256: 'aaaa' }],
    evidenceReferences: [{ evidenceLinkId: 'link-5', captureOriginId: 'cap-b', fileId: 'f5', fileVersion: 'v1', checksumSha256: 'aaaa' }],
  }
  await assert.rejects(() => svc.fieldTaskReadService.submission('proj-1', 'task-5', 'sub-5'), /không khớp/)
})

test('P0.1 DefectStatus.CLOSED is mapped in enums, DefectDetailVerify, StatusBadge, FieldTaskReadDetails, and DefectClosurePanel invalidates caches', async () => {
  const [enumsSrc, verifySrc, badgeSrc, fieldSrc, closureSrc] = await Promise.all([
    readFile(new URL('../src/types/enums.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/DefectDetailVerify.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/components/ui/StatusBadge.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/field-tasks/FieldTaskReadDetails.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/evidence-closeout/DefectClosurePanel.tsx', import.meta.url), 'utf8'),
  ])

  assert.match(enumsSrc, /CLOSED\s*=\s*'CLOSED'/)
  assert.match(verifySrc, /rawStatus === 'CLOSED'[\s\S]*?DefectStatus\.CLOSED/)
  assert.match(verifySrc, /rawStatus === 'RESOLVED'[\s\S]*?DefectStatus\.RESOLVED/)
  assert.match(badgeSrc, /case 'CLOSED': return 'Đã đóng'/)
  assert.match(fieldSrc, /CLOSED:'Đã đóng'/)
  assert.match(closureSrc, /invalidateRepairWorkflow\(queryClient/)
})

test('P0.2 & P0.3 ReportDefectIntake gates duplicate actions by real repair eligibility and PublishModal supports repairProgressStatus', async () => {
  const [intakeSrc, drawerSrc, triageSrc, pubSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/ai-review/ReportDefectIntake.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/DrawerDecisionForm.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/api/services/triageService.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/PublishModal.tsx', import.meta.url), 'utf8'),
  ])

  assert.match(intakeSrc, /evaluateDefectForNewPackage/)
  assert.match(intakeSrc, /intake-active-repairs/)
  assert.match(intakeSrc, /intake-defect-link/)
  assert.doesNotMatch(intakeSrc, />\s*Xem khiếm khuyết\s*</)
  assert.match(drawerSrc, /open-publish-progress-btn/)
  assert.match(drawerSrc, /!hasRecordedDefect/)

  assert.match(triageSrc, /repairProgressStatus\?:\s*RepairProgressStatus \| null/)
  assert.match(triageSrc, /repair_progress_scope_unverified/)
  assert.match(triageSrc, /repair_progress_not_ready/)
  assert.match(pubSrc, /publish-progress-section/)
  assert.match(pubSrc, /NOT_STARTED/)
  assert.match(pubSrc, /IN_PROGRESS/)
  assert.match(pubSrc, /ACCEPTED/)
  assert.match(pubSrc, /canPublishAccepted/)
})
