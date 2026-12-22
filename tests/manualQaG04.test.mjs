import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('MANUAL-QA-10: ReviewCasesTable removes Gộp báo cáo trùng theo cây checkbox while preserving real merge flow', async () => {
  const src = await readFile(
    new URL('../src/pages/(pm)/ai-review/ReviewCasesTable.tsx', import.meta.url),
    'utf8',
  )
  assert.equal(src.includes('Gộp báo cáo trùng theo cây'), false, 'Tree-collapse checkbox must be removed')
  assert.ok(src.includes('<BatchActionBar'), 'BatchActionBar for real multi-select merge must remain')
})

test('MANUAL-QA-11: ReviewFilterBar delegates project scoping to unified OfficeProject selector using project.id', async () => {
  const src = await readFile(
    new URL('../src/pages/(pm)/ai-review/ReviewFilterBar.tsx', import.meta.url),
    'utf8',
  )
  const officeProjectSrc = await readFile(
    new URL('../src/components/layout/OfficeProject.tsx', import.meta.url),
    'utf8',
  )
  assert.equal(src.includes('${p.name} (${p.code})'), false, 'ReviewFilterBar must not append (CODE) to project name')
  assert.ok(src.includes('<RgSelect'), 'ReviewFilterBar must keep UIArc RgSelect for route scope and severity filters')
  assert.ok(officeProjectSrc.includes('value: project.id'), 'Unified OfficeProject selector must use internal project ID as option value')
  assert.ok(officeProjectSrc.includes('chooseInboxScope'), 'Unified OfficeProject selector must preserve inbox ALL/UNASSIGNED scope controls')
})

test('MANUAL-QA-12: ReviewHeader removes pending badge, Trực tuyến badge, and Điều phối xử lý nhanh button for PM', async () => {
  const src = await readFile(
    new URL('../src/pages/(pm)/ai-review/ReviewHeader.tsx', import.meta.url),
    'utf8',
  )
  assert.equal(src.includes('Điều phối xử lý nhanh'), false, 'PM inbox header must not show Điều phối xử lý nhanh CTA')
  assert.ok(src.includes('isSupervisor ? ('), 'Header badges/actions must only render for Supervisor, not PM')
})

test('MANUAL-QA-20 & MANUAL-QA-22: TriageCard shows description excerpt, keeps CTA nowrap, and fixes checkbox selection crash', async () => {
  const cardSrc = await readFile(
    new URL('../src/pages/(pm)/ai-review/TriageCard.tsx', import.meta.url),
    'utf8',
  )
  const linkSrc = await readFile(
    new URL('../src/pages/(pm)/ai-review/useAIReviewLinkActions.ts', import.meta.url),
    'utf8',
  )
  assert.ok(cardSrc.includes('data-testid="triage-card-description"'), 'TriageCard must render description excerpt slot')
  assert.ok(cardSrc.includes('shrink-0 whitespace-nowrap'), 'TriageCard CTA button must not wrap awkwardly')
  assert.equal(cardSrc.includes('{} as React.MouseEvent'), false, 'TriageCard must not pass dummy {} as MouseEvent to onToggleSelectReport')
  assert.ok(linkSrc.includes("typeof e.stopPropagation === 'function'"), 'handleToggleSelectReport must guard e.stopPropagation')
})
