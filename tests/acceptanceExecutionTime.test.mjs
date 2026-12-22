import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

async function loadHelper() {
  const src = await readFile(new URL('../src/api/services/acceptanceExecutionTime.ts', import.meta.url), 'utf8')
  const { code } = await transform(src, { loader: 'ts', format: 'esm' })
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
}

test('resolveAttemptExecutionTime handles Normal Online, Normal Offline claimedAt, server-only, unperformed, and multi-attempt isolation', async () => {
  const { resolveAttemptExecutionTime, UNVERIFIED_CLAIM_LABEL } = await loadHelper()

  assert.equal(UNVERIFIED_CLAIM_LABEL, 'Thời gian do đội thi công khai báo, chưa được xác minh.')

  // 1. Normal Online: verified startedAt/finishedAt
  const online = resolveAttemptExecutionTime(
    {
      id: 'att-1',
      taskId: 'task-1',
      performed: true,
      startedAt: '2026-12-09T14:29:48Z',
      finishedAt: '2026-12-09T14:30:22Z',
      timeProvenance: 'VERIFIED_ONLINE',
    },
    {
      taskId: 'task-1',
      attempt: { attemptId: 'att-1', startedAt: '2026-12-09T14:29:48Z', finishedAt: '2026-12-09T14:30:22Z' },
      start: { claimedAt: '2026-12-09T14:29:44Z', serverReceivedAt: '2026-12-09T14:29:48Z', verifiedOriginalAt: '2026-12-09T14:29:48Z', timeProvenance: 'VERIFIED_ONLINE' },
      finish: { claimedAt: '2026-12-09T14:30:18Z', serverReceivedAt: '2026-12-09T14:30:22Z', verifiedOriginalAt: '2026-12-09T14:30:22Z', timeProvenance: 'VERIFIED_ONLINE' },
    },
    true,
  )
  assert.equal(online.start.status, 'VERIFIED')
  assert.equal(online.finish.status, 'VERIFIED')
  assert.equal(online.start.displayAt, '2026-12-09T14:29:48Z')
  assert.equal(online.finish.displayAt, '2026-12-09T14:30:22Z')
  assert.equal(online.hasUnverifiedClaim, false)

  // 2. Normal Offline (live Ubuntu case: attempt startedAt/finishedAt null, executionTime has claimedAt + serverReceivedAt, verifiedOriginalAt null)
  const offline = resolveAttemptExecutionTime(
    {
      id: '52661bc1-f5e3-48b2-b25d-294969ea0735',
      taskId: '7b56ef59-6bab-4b59-bd9a-667a27699a06',
      performed: true,
      startedAt: null,
      finishedAt: null,
      timeProvenance: 'UNCERTAIN',
    },
    {
      taskId: '7b56ef59-6bab-4b59-bd9a-667a27699a06',
      attempt: { attemptId: '52661bc1-f5e3-48b2-b25d-294969ea0735', startedAt: null, finishedAt: null, timeProvenance: 'UNCERTAIN' },
      start: {
        claimedAt: '2026-12-09T16:29:01.043+00:00',
        serverReceivedAt: '2026-12-09T17:18:35.6891214+00:00',
        verifiedOriginalAt: null,
        timeProvenance: 'UNCERTAIN',
        sync: { state: 'COMMITTED', durableAcknowledgment: true },
      },
      finish: {
        claimedAt: '2026-12-09T16:29:04.251+00:00',
        serverReceivedAt: '2026-12-09T17:18:36.0156613+00:00',
        verifiedOriginalAt: null,
        timeProvenance: 'UNCERTAIN',
        sync: { state: 'COMMITTED', durableAcknowledgment: true },
      },
    },
    true,
  )
  assert.equal(offline.start.status, 'CLAIMED_UNVERIFIED')
  assert.equal(offline.finish.status, 'CLAIMED_UNVERIFIED')
  assert.equal(offline.start.displayAt, '2026-12-09T16:29:01.043+00:00')
  assert.equal(offline.finish.displayAt, '2026-12-09T16:29:04.251+00:00')
  assert.equal(offline.start.verifiedAt, null)
  assert.equal(offline.finish.verifiedAt, null)
  assert.equal(offline.start.serverReceivedAt, '2026-12-09T17:18:35.6891214+00:00')
  assert.equal(offline.finish.serverReceivedAt, '2026-12-09T17:18:36.0156613+00:00')
  assert.equal(offline.hasUnverifiedClaim, true)

  // 3. Server-received only (never substitutes serverReceivedAt as displayAt!)
  const serverOnly = resolveAttemptExecutionTime(
    { id: 'att-srv', taskId: 'task-srv', performed: true, startedAt: null, finishedAt: null },
    {
      taskId: 'task-srv',
      attempt: { attemptId: 'att-srv' },
      start: { claimedAt: null, serverReceivedAt: '2026-12-09T18:00:00Z', verifiedOriginalAt: null },
      finish: { claimedAt: null, serverReceivedAt: '2026-12-09T18:05:00Z', verifiedOriginalAt: null },
    },
    true,
  )
  assert.equal(serverOnly.start.status, 'SERVER_ONLY')
  assert.equal(serverOnly.start.displayAt, null)
  assert.equal(serverOnly.start.serverReceivedAt, '2026-12-09T18:00:00Z')
  assert.equal(serverOnly.finish.status, 'SERVER_ONLY')
  assert.equal(serverOnly.finish.displayAt, null)

  // 4. Multi-attempt isolation: attempt #1 MUST NOT borrow attempt #2's executionTime!
  const oldAttempt = resolveAttemptExecutionTime(
    { id: 'att-1', taskId: 'task-1', performed: true, startedAt: null, finishedAt: null },
    {
      taskId: 'task-1',
      attempt: { attemptId: 'att-2' },
      start: { claimedAt: '2026-12-09T16:29:01Z', verifiedOriginalAt: null },
      finish: { claimedAt: '2026-12-09T16:29:04Z', verifiedOriginalAt: null },
    },
    false,
  )
  assert.equal(oldAttempt.start.status, 'MISSING')
  assert.equal(oldAttempt.finish.status, 'MISSING')
  assert.equal(oldAttempt.start.displayAt, null)
  assert.equal(oldAttempt.finish.displayAt, null)

  // 5. Unperformed attempt
  const unperformed = resolveAttemptExecutionTime(
    { id: 'att-unp', taskId: 'task-1', performed: false, unperformedReason: 'Mưa lớn', startedAt: null, finishedAt: null },
    null,
    true,
  )
  assert.equal(unperformed.performed, false)
  assert.equal(unperformed.unperformedReason, 'Mưa lớn')
})

test('classifyExecutionPattern distinguishes Normal Online/Offline and Fast Track Online/Hybrid/FULL_SIGNED/MIXED/INCOMPLETE without guessing', async () => {
  const { classifyExecutionPattern } = await loadHelper()

  // Normal Online
  const nOnline = classifyExecutionPattern('Normal', {
    start: { timeProvenance: 'VERIFIED_ONLINE' },
    finish: { timeProvenance: 'VERIFIED_ONLINE' },
    normalOfflineReview: { eligible: false },
  })
  assert.equal(nOnline.code, 'ONLINE')
  assert.equal(nOnline.determinable, true)

  // Normal Offline
  const nOffline = classifyExecutionPattern('Normal', {
    start: { timeProvenance: 'UNCERTAIN', sync: { state: 'COMMITTED', durableAcknowledgment: true } },
    finish: { timeProvenance: 'UNCERTAIN', sync: { state: 'COMMITTED', durableAcknowledgment: true } },
    normalOfflineReview: { eligible: true },
  })
  assert.equal(nOffline.code, 'NORMAL_OFFLINE')
  assert.equal(nOffline.determinable, true)

  // Fast Track ONLINE with supportedWorkflow='HYBRID' MUST NOT be guessed as HYBRID!
  const ftOnline = classifyExecutionPattern('FastTrack', {
    fastTrack: {
      supportedWorkflow: 'HYBRID',
      timeReconciliation: { eventPattern: 'ONLINE' },
    },
  })
  assert.equal(ftOnline.code, 'ONLINE')
  assert.equal(ftOnline.label, 'Trực tuyến (Online)')

  // Fast Track HYBRID when BE provides explicit signed assessment source
  const ftHybrid = classifyExecutionPattern('FastTrack', {
    fastTrack: {
      supportedWorkflow: 'HYBRID',
      assessmentSource: 'SIGNED_CLAIM',
      timeReconciliation: { eventPattern: 'ONLINE' },
    },
  })
  assert.equal(ftHybrid.code, 'HYBRID')
  assert.equal(ftHybrid.label, 'Kết hợp (Hybrid)')

  // Fast Track FULL_SIGNED
  const ftFullSigned = classifyExecutionPattern('FastTrack', {
    fastTrack: { timeReconciliation: { eventPattern: 'FULL_SIGNED' } },
  })
  assert.equal(ftFullSigned.code, 'FULL_SIGNED')
  assert.equal(ftFullSigned.label, 'Ký ngoại tuyến toàn phần (FULL_SIGNED)')

  // Fast Track MIXED
  const ftMixed = classifyExecutionPattern('FastTrack', {
    fastTrack: { timeReconciliation: { eventPattern: 'MIXED' } },
  })
  assert.equal(ftMixed.code, 'MIXED')
  assert.equal(ftMixed.label, 'Kết hợp nguồn thời gian (MIXED)')

  // Fast Track INCOMPLETE
  const ftIncomplete = classifyExecutionPattern('FastTrack', {
    fastTrack: { timeReconciliation: { eventPattern: 'INCOMPLETE' } },
  })
  assert.equal(ftIncomplete.code, 'INCOMPLETE')

  // Missing executionTime
  const unknown = classifyExecutionPattern('Normal', null)
  assert.equal(unknown.code, 'UNKNOWN')
  assert.equal(unknown.determinable, false)
})

test('Acceptance & Field UI removes redundant notes, hides execution pattern UI and limits point grants to PM, and preserves Late Claims & taskCode search', async () => {
  const [svcSrc, histSrc, listSrc, techSrc, afterSrc, blockSrc, taskSrc] = await Promise.all([
    readFile(new URL('../src/api/services/acceptanceService.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/evidence-closeout/SubmissionHistoryPanel.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/AcceptanceList.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/evidence-closeout/TechnicalCriteriaCard.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/evidence-closeout/AfterViewer.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/field-tasks/FieldSubmissionBlock.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/field-tasks/FieldTaskReadDetails.tsx', import.meta.url), 'utf8'),
  ])

  assert.doesNotMatch(svcSrc, /after_time:\s*last\?\.finishedAt/)
  assert.doesNotMatch(histSrc, /Mốc thi công \(theo lần thi công, tách khỏi thời điểm nộp bản\)/)
  assert.match(histSrc, /Thời gian thi công/)
  assert.doesNotMatch(histSrc, /UNVERIFIED_CLAIM_LABEL|Máy chủ tiếp nhận/)
  assert.doesNotMatch(afterSrc, /UNVERIFIED_CLAIM_LABEL|Máy chủ tiếp nhận/)
  assert.doesNotMatch(techSrc, /UNVERIFIED_CLAIM_LABEL|Máy chủ tiếp nhận|acceptance-execution-pattern/)
  assert.match(techSrc, /Bắt đầu thi công \(khai báo\)/)
  assert.match(techSrc, /Kết thúc thi công \(khai báo\)/)

  // Execution pattern filter & badges hidden; mode filter & Mobile taskCode search preserved
  assert.match(listSrc, /it\.task_code/)
  assert.match(listSrc, /acceptance-mode-filter/)
  assert.doesNotMatch(listSrc, /acceptance-pattern-filter|card-item-pattern/)
  assert.doesNotMatch(listSrc, /Thông thường \(Normal\)|Xử lý nhanh \(Fast Track\)/)

  // Redundant submission/task notes removed
  assert.doesNotMatch(blockSrc, /Tình trạng dữ liệu lúc tiếp nhận|Ảnh sau chưa được đối chiếu với lượt sửa chữa/)
  assert.doesNotMatch(taskSrc, /không thao tác ở đây/)
  assert.match(taskSrc, /role === 'PROJECT_MANAGER' && !held && isTaskStatusEligibleForGrant\(current.task\.status\) && <FieldObservationGrantsPanel pointExecution/)
  // Fast Track Late Claims preserved!
  assert.match(taskSrc, /RepairLateClaimsPanel/)
})
