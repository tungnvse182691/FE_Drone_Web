import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

test('evaluateDefectForNewPackage covers all eligibility scenarios across Normal and Fast Track', async () => {
  const src = await readFile(new URL('../src/api/services/defectProposalEligibility.ts', import.meta.url), 'utf8')
  const { code } = await transform(src.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
  const { evaluateDefectForNewPackage } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

  // 1. OPEN and VERIFIED defects with no packages (or only MEASURE_ONLY field tasks) -> eligible (per BE FreshAnchor)
  assert.deepEqual(evaluateDefectForNewPackage('OPEN', [], 'ready'), { eligible: true, reason: 'NO_PACKAGE' })
  assert.deepEqual(evaluateDefectForNewPackage('VERIFIED', [], 'ready'), { eligible: true, reason: 'NO_PACKAGE' })

  // 2. Defect with Normal package AwaitingApproval -> blocked
  const normalPending = evaluateDefectForNewPackage(
    'OPEN',
    [{ packageId: 'p1', allMandatoryResolved: false, items: [{ id: 'i1', mode: 'Normal', state: 'AwaitingApproval' }] }],
    'ready',
  )
  assert.equal(normalPending.eligible, false)
  assert.equal(normalPending.reason, 'ACTIVE_OR_CONFIRMED_REPAIR')

  // 3. Defect with Normal package InProgress -> blocked
  const normalInProgress = evaluateDefectForNewPackage(
    'OPEN',
    [{ packageId: 'p2', allMandatoryResolved: false, items: [{ id: 'i2', mode: 'Normal', state: 'InProgress' }] }],
    'ready',
  )
  assert.equal(normalInProgress.eligible, false)

  // 4. Defect with FastTrack package -> blocked even from Normal creation
  const ftActive = evaluateDefectForNewPackage(
    'OPEN',
    [{ packageId: 'p3', allMandatoryResolved: false, items: [{ id: 'i3', mode: 'FastTrack', state: 'ReadyToAssign' }] }],
    'ready',
  )
  assert.equal(ftActive.eligible, false)

  // 5. Defect with CorrectionRequired / supplement -> blocked (continue existing dossier)
  const rework = evaluateDefectForNewPackage(
    'OPEN',
    [{ packageId: 'p4', allMandatoryResolved: false, items: [{ id: 'i4', mode: 'Normal', state: 'CorrectionRequired' }] }],
    'ready',
  )
  assert.equal(rework.eligible, false)

  // 6. Defect with ONLY Cancelled historical package -> eligible again!
  const cancelledOnly = evaluateDefectForNewPackage(
    'OPEN',
    [{ packageId: 'p5', allMandatoryResolved: false, items: [{ id: 'i5', mode: 'Normal', state: 'Cancelled' }] }],
    'ready',
  )
  assert.deepEqual(cancelledOnly, { eligible: true, reason: 'ONLY_CANCELLED_HISTORY' })

  // 7. Closed/Resolved defect -> not eligible
  assert.equal(evaluateDefectForNewPackage('RESOLVED', [], 'ready').eligible, false)
  assert.equal(evaluateDefectForNewPackage('CLOSED', [], 'ready').eligible, false)

  // 8. Fail-safe: loading or error profiles -> NEVER assume no package
  assert.equal(evaluateDefectForNewPackage('OPEN', undefined, 'loading').eligible, false)
  assert.equal(evaluateDefectForNewPackage('OPEN', undefined, 'error').eligible, false)
})

test('classifyDefectForFastTrackList excludes Normal-only & closed defects while preserving active Fast Track & eligible defects', async () => {
  const src = await readFile(new URL('../src/api/services/defectProposalEligibility.ts', import.meta.url), 'utf8')
  const { code } = await transform(src.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
  const { classifyDefectForFastTrackList, isFastTrackListIncluded } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

  // 1. Unplanned OPEN/VERIFIED defect (or only MEASURE_ONLY) -> included
  const unplanned = classifyDefectForFastTrackList({ status: 'OPEN', defectStatus: 'OPEN', repairProfiles: [] })
  assert.equal(unplanned, 'ELIGIBLE_FOR_NEW_PLAN')
  assert.equal(isFastTrackListIncluded(unplanned), true)

  const verifiedUnplanned = classifyDefectForFastTrackList({ status: 'VERIFIED', defectStatus: 'VERIFIED', repairProfiles: [] })
  assert.equal(verifiedUnplanned, 'ELIGIBLE_FOR_NEW_PLAN')
  assert.equal(isFastTrackListIncluded(verifiedUnplanned), true)

  // 2. Defect with active Normal repair package ONLY -> EXCLUDED from Fast Track (both PM and SUP)
  const normalOnlyPm = classifyDefectForFastTrackList({
    status: 'OPEN',
    defectStatus: 'OPEN',
    repairProfiles: [{ packageId: 'p1', allMandatoryResolved: false, items: [{ id: 'i1', mode: 'Normal', state: 'Assigned' }] }],
  })
  assert.equal(normalOnlyPm, 'EXCLUDE_NORMAL_ONLY')
  assert.equal(isFastTrackListIncluded(normalOnlyPm), false)

  const normalOnlySup = classifyDefectForFastTrackList({
    status: '',
    defectStatus: '',
    repairProfiles: [{ packageId: 'p1', allMandatoryResolved: false, items: [{ id: 'i1', mode: 'Normal', state: 'AwaitingApproval' }] }],
  })
  assert.equal(normalOnlySup, 'EXCLUDE_NORMAL_ONLY')
  assert.equal(isFastTrackListIncluded(normalOnlySup), false)

  // 3. Active Fast Track item (e.g. ReadyToAssign waiting for assignment) -> KEPT
  const activeFt = classifyDefectForFastTrackList({
    itemId: 'ft-1',
    status: 'ReadyToAssign',
    defectStatus: 'OPEN',
    repairProfiles: [{ packageId: 'p2', allMandatoryResolved: false, items: [{ id: 'ft-1', mode: 'FastTrack', state: 'ReadyToAssign' }] }],
  })
  assert.equal(activeFt, 'ACTIVE_FAST_TRACK')
  assert.equal(isFastTrackListIncluded(activeFt), true)

  // 4. Active Fast Track item WITH historical Normal package -> KEPT (never wrongly excluded)
  const ftWithNormalHistory = classifyDefectForFastTrackList({
    itemId: 'ft-2',
    status: 'Assigned',
    defectStatus: 'OPEN',
    repairProfiles: [
      { packageId: 'p-old', allMandatoryResolved: true, items: [{ id: 'n-1', mode: 'Normal', state: 'Cancelled' }] },
      { packageId: 'p-ft', allMandatoryResolved: false, items: [{ id: 'ft-2', mode: 'FastTrack', state: 'Assigned' }] },
    ],
  })
  assert.equal(ftWithNormalHistory, 'ACTIVE_FAST_TRACK')
  assert.equal(isFastTrackListIncluded(ftWithNormalHistory), true)

  // 5. Defect with ONLY Cancelled historical package -> eligible again
  const cancelledOnly = classifyDefectForFastTrackList({
    status: 'OPEN',
    defectStatus: 'OPEN',
    repairProfiles: [{ packageId: 'p-can', allMandatoryResolved: false, items: [{ id: 'n-can', mode: 'Normal', state: 'Cancelled' }] }],
  })
  assert.equal(cancelledOnly, 'ELIGIBLE_FOR_NEW_PLAN')
  assert.equal(isFastTrackListIncluded(cancelledOnly), true)

  // 6. Closed defect -> EXCLUDED
  const closedDefect = classifyDefectForFastTrackList({ status: 'CLOSED', defectStatus: 'CLOSED', repairProfiles: [] })
  assert.equal(closedDefect, 'EXCLUDE_CLOSED')
  assert.equal(isFastTrackListIncluded(closedDefect), false)
})

test('Fast Track wiring, card decluttering, and prepare modal Vietnamese copy & truncation', async () => {
  const [prepSrc, hookSrc, tableSrc, modalSrc, profilesSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/fast-track/dispatchPreparation.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/fast-track/useFastTrackDispatch.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/fast-track/DispatchTable.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/fast-track/DefectDetailModal.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/repair-proposals/DefectRepairProfiles.tsx', import.meta.url), 'utf8'),
  ])

  // Fast Track uses evaluateDefectForNewPackage & classifyDefectForFastTrackList
  assert.match(prepSrc, /evaluateDefectForNewPackage/)
  assert.match(prepSrc, /Lập phương án sửa nhanh/)
  assert.doesNotMatch(prepSrc, /Đã có hồ sơ sửa chữa\. Kiểm tra gói và phạm vi hiện có/)
  assert.match(hookSrc, /classifyDefectForFastTrackList/)

  // DispatchTable shows neutral status for unplanned defects & short code
  assert.match(tableSrc, /Chưa lập phương án/)
  assert.match(tableSrc, /shortDefectCode/)

  // Prepare modal uses clean Vietnamese labels & 2-decimal truncation
  assert.match(modalSrc, /Lập phương án sửa chữa nhanh/)
  assert.doesNotMatch(modalSrc, /Lập nghĩa vụ và hạng mục xử lý nhanh/)
  assert.match(modalSrc, /Danh sách kiểm tra áp dụng/)
  assert.doesNotMatch(modalSrc, /'Checklist áp dụng'/)
  assert.match(modalSrc, /Căn cứ đề xuất sửa chữa/)
  assert.doesNotMatch(modalSrc, /'Căn cứ lập nghĩa vụ'/)
  assert.match(modalSrc, /truncateKmDisplay/)

  // DefectRepairProfiles renders taskCode, assignedCrewName, taskStatus
  assert.match(profilesSrc, /taskCode/)
  assert.match(profilesSrc, /assignedCrewName/)
  assert.match(profilesSrc, /taskStatus/)
})

test('CreateProposalModal removes segmentSetId dev note, ProposalBOQCard uses radio & auto-loads profiles, invalidation covers defect-repair-profiles', async () => {
  const [modalSrc, boqSrc, profilesSrc, invSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/repair-proposals/CreateProposalModal.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/repair-proposals/ProposalBOQCard.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/repair-proposals/DefectRepairProfiles.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/api/services/repairQueryInvalidation.ts', import.meta.url), 'utf8'),
  ])

  assert.doesNotMatch(modalSrc, /ghim segmentSetId cho gói tải ngoại tuyến Mobile/)
  assert.doesNotMatch(boqSrc, /Xem hồ sơ sửa chữa/)
  assert.doesNotMatch(boqSrc, /Ẩn hồ sơ sửa chữa/)
  assert.match(boqSrc, /type="radio"/)
  assert.match(boqSrc, /formatDefectTypeLabel/)
  assert.match(boqSrc, /data-testid="eligible-defects-list"/)
  assert.match(boqSrc, /data-testid="existing-repair-defects-list"/)
  assert.doesNotMatch(profilesSrc, /<details/)
  assert.match(invSrc, /'defect-repair-profiles'/)
})
