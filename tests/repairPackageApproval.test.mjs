
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const root = new URL('../src/pages/(sup)/proposal-approval/', import.meta.url)

test('approval table exposes approval only for actionable Normal items and uses the item-scoped source', async () => {
  const state = await readFile(new URL('useProposalApprovalState.ts', root), 'utf8')
  const row = await readFile(new URL('ItemsTableRow.tsx', root), 'utf8')
  const photo = await readFile(new URL('DefectPhotoModal.tsx', root), 'utf8')
  assert.match(state, /mode === 'Normal' && .*state === 'AwaitingApproval'/)
  assert.match(state, /return 'NOT_APPLICABLE'/)
  assert.match(row, /isSupervisor && \(item\.status === 'PENDING'/)
  assert.match(photo, /<SourceDefectPanel/)
  assert.doesNotMatch(photo, /left-1\/3/)
})


test('direct approval keeps receipt readback actionable after the item leaves AwaitingApproval', async () => {
  const state = await readFile(new URL('useProposalApprovalState.ts', root), 'utf8')
  const row = await readFile(new URL('ItemsTableRow.tsx', root), 'utf8')
  assert.match(state, /approvalReadback:.*pending\?\.received/)
  assert.match(row, /item\.status === 'PENDING' \|\| item\.approvalReadback/)
  assert.match(row, /Đối chiếu quyết định đã gửi/)
})
