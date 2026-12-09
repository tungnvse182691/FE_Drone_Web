import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

test('evaluateDefectForNewPackage covers all eligibility scenarios across Normal and Fast Track', async () => {
  const src = await readFile(new URL('../src/api/services/defectProposalEligibility.ts', import.meta.url), 'utf8')
  const { code } = await transform(src.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
  const { evaluateDefectForNewPackage } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

  // 1. OPEN defect with no packages (or only MEASURE_ONLY field tasks) -> eligible
  assert.deepEqual(evaluateDefectForNewPackage('OPEN', [], 'ready'), { eligible: true, reason: 'NO_PACKAGE' })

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

  // 8. Fail-safe: loading or error profiles -> NEVER assume no package
  assert.equal(evaluateDefectForNewPackage('OPEN', undefined, 'loading').eligible, false)
  assert.equal(evaluateDefectForNewPackage('OPEN', undefined, 'error').eligible, false)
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
