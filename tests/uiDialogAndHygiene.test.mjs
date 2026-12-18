import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('BUG-06 & BUG-09 regression: ProposalApproval, SidebarSegmentsTab, and DroneMissionAIReview replace native prompt/confirm with UIArc dialogs', async () => {
  const approvalStateSrc = await readFile(new URL('../src/pages/(sup)/proposal-approval/useProposalApprovalState.ts', import.meta.url), 'utf8')
  const approvalModalsSrc = await readFile(new URL('../src/pages/(sup)/proposal-approval/ApprovalModals.tsx', import.meta.url), 'utf8')
  const batchModalSrc = await readFile(new URL('../src/pages/(sup)/proposal-approval/BatchApproveModal.tsx', import.meta.url), 'utf8')
  const segmentsTabSrc = await readFile(new URL('../src/pages/(pm)/alignment/SidebarSegmentsTab.tsx', import.meta.url), 'utf8')
  const aiReviewSrc = await readFile(new URL('../src/pages/(pm)/drone-review/FlightCandidateWorkspace.tsx', import.meta.url), 'utf8')

  assert.equal(/window\.prompt\(/.test(approvalStateSrc), false, 'useProposalApprovalState must not use native window.prompt')
  assert.ok(approvalModalsSrc.includes('AppDialog'), 'ApprovalModals must use UIArc AppDialog for single-item approval reason')
  assert.ok(batchModalSrc.includes('RgTextarea'), 'BatchApproveModal must collect approval reason via UIArc RgTextarea')

  assert.equal(/\bconfirm\(/.test(segmentsTabSrc), false, 'SidebarSegmentsTab must not use native confirm()')
  assert.ok(segmentsTabSrc.includes('AppDialog'), 'SidebarSegmentsTab must use UIArc AppDialog for delete confirmations')

  assert.equal(/window\.confirm\(/.test(aiReviewSrc), false, 'DroneMissionAIReview must not use native window.confirm()')
  assert.ok(aiReviewSrc.includes('AppDialog') && aiReviewSrc.includes('draft.current.dirty') && aiReviewSrc.includes('draft.current.busy'), 'DroneMissionAIReview must use UIArc AppDialog for unsaved draft confirmation')
})

test('BUG-09 regression: RequestSurveyModal removes hardcoded fake crew/drone options while preserving component', async () => {
  const modalSrc = await readFile(new URL('../src/pages/(pm)/ai-review/RequestSurveyModal.tsx', import.meta.url), 'utf8')
  assert.ok(modalSrc.includes('export const RequestSurveyModal'), 'RequestSurveyModal must remain preserved')
  for (const fake of ['DJI Matrice 350 RTK', 'DJI Mavic 3 Enterprise', 'Nguyễn Văn Thành', 'Lê Minh Khôi', 'Tổ đo đạc hiện trường 01']) {
    assert.equal(modalSrc.includes(fake), false, `RequestSurveyModal must not contain fake option "${fake}"`)
  }
})

test('BUG-10 regression: removes 3 [CANDIDATE3 BE] debug console.logs without removing routes or features', async () => {
  for (const rel of ['../src/api/services/personnelService.ts', '../src/api/services/profileService.ts', '../src/api/services/projectService.ts']) {
    const src = await readFile(new URL(rel, import.meta.url), 'utf8')
    assert.equal(/console\.log\([^\n]*\[CANDIDATE3 BE\]/.test(src), false, `${rel} must not contain debug [CANDIDATE3 BE] console.log`)
  }
})

test('FIX-06 regression: branch preview disclaimer is visibly rendered (not hidden) in SidebarSegmentsTab and BranchPreviewForm', async () => {
  const segmentsTabSrc = await readFile(new URL('../src/pages/(pm)/alignment/SidebarSegmentsTab.tsx', import.meta.url), 'utf8')
  const addBranchSrc = await readFile(new URL('../src/pages/(pm)/alignment/BranchPreviewForm.tsx', import.meta.url), 'utf8')
  assert.equal(/<p\s+hidden[^>]*role="note"/.test(segmentsTabSrc), false, 'Branch preview disclaimer must not be hidden')
  assert.ok(segmentsTabSrc.includes('Nhánh hiện chỉ xem trước cục bộ, chưa lưu máy chủ.'))
  assert.ok(addBranchSrc.includes('Chỉ xem trước cục bộ (chưa lưu máy chủ)'))
})
