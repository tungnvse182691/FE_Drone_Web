import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('FIX-UX-01: select.module.css prevents multi-line option flex shrinking and overlap', async () => {
  const css = await readFile(new URL('../src/components/arc/select/select.module.css', import.meta.url), 'utf8')
  assert.match(css, /\.viewport\s*\{[^}]*display:\s*block/, '.viewport must use block flow so items never flex-shrink')
  assert.match(css, /\.item\s*\{[^}]*flex-shrink:\s*0/, '.item must set flex-shrink: 0')
  assert.match(css, /\.item\s*\{[^}]*height:\s*auto/, '.item must allow height: auto for multi-line labels')
  assert.match(css, /\.scrollButton\s*\{[^}]*flex:\s*0 0 auto/, '.scrollButton must not overlap option rows')
})

test('FIX-UX-02: OfficeLayout hides main content via ref-counted data-subview-active instead of :has(:not(:empty))', async () => {
  const css = await readFile(new URL('../src/components/layout/officeLayout.css', import.meta.url), 'utf8')
  const subview = await readFile(new URL('../src/components/ui/PageSubView.tsx', import.meta.url), 'utf8')
  assert.ok(!css.includes(':has(#rg-main-subview:not(:empty))'), 'must not use :has(:not(:empty)) which breaks on Suspense offscreen portals')
  assert.ok(css.includes('#rg-main-stage[data-subview-active="true"] #rg-main-content'), 'must gate main content visibility on data-subview-active')
  assert.ok(subview.includes('PortalSubviewPresence') && subview.includes('useLayoutEffect'), 'PageModalSlot must sync data-subview-active via useLayoutEffect')
})

test('FIX-PERF-03: DetectionFrame provides bounded background prefetcher and AI review bounds its versioned thumbnail strip', async () => {
  const frameSrc = await readFile(new URL('../src/pages/(pm)/drone-review/DetectionFrame.tsx', import.meta.url), 'utf8')
  const triageSrc = await readFile(new URL('../src/pages/(pm)/drone-review/FlightCandidateEvidence.tsx', import.meta.url), 'utf8')
  assert.ok(frameSrc.includes('export function useBackgroundFramePrefetch'), 'DetectionFrame must export useBackgroundFramePrefetch')
  assert.ok(frameSrc.includes('MAX_BG_FRAME_PREFETCH = 40'), 'background frame prefetch must be bounded')
  assert.ok(frameSrc.includes('BG_FRAME_CONCURRENCY = 2'), 'background frame concurrency must be bounded to 2')
  assert.ok(triageSrc.includes('clipFrames.slice(start, start + 3)') && triageSrc.includes('readFlightFrame(trace.frameFileId!, trace.frameFileVersion!, signal)'))
})

test('FIX-PERF-04: PossibleReportMatches prefetches candidate reports & comparison photos and ComparisonPhoto uses stable height', async () => {
  const matchesSrc = await readFile(new URL('../src/pages/(pm)/ai-review/PossibleReportMatches.tsx', import.meta.url), 'utf8')
  const photoSrc = await readFile(new URL('../src/pages/(pm)/ai-review/ComparisonPhoto.tsx', import.meta.url), 'utf8')
  assert.ok(matchesSrc.includes('prefetchCandidate') && matchesSrc.includes('caseReportPhotoQuery'), 'PossibleReportMatches must prefetch candidate detail + photo')
  assert.ok(matchesSrc.includes('key={`master:${report.reportId}:${evidenceId}`}'), 'master comparison card must have stable key')
  assert.ok(photoSrc.includes('h-36') && photoSrc.includes('Thử lại ảnh'), 'ComparisonPhoto must have fixed height skeleton and retry button')
})

test('FIX-UX-06: fieldTaskService maps real assignedAt & dueAt and CrewFieldTasks renders the task deadline', async () => {
  const svcSrc = await readFile(new URL('../src/api/services/fieldTaskService.ts', import.meta.url), 'utf8')
  const tabSrc = await readFile(new URL('../src/pages/(pm)/field-tasks/CrewFieldTasks.tsx', import.meta.url), 'utf8')
  assert.ok(svcSrc.includes('assigned_at:') && svcSrc.includes('due_at:'), 'fieldTaskService must map real assigned_at and due_at fields')
  assert.match(tabSrc, /Hạn hoàn thành/)
  assert.match(tabSrc, /<time dateTime=\{row.dueAt\}>\{crewDeadline\(row.dueAt\)\}/)
})
