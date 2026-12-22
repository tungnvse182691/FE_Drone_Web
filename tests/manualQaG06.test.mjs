import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('MANUAL-QA-17: DrawerReporterInfo Điều phối CTA uses UIArc ArcButton primary (fixes broken gradient bg-[var(--cta-bg)])', async () => {
  const src = await readFile(
    new URL('../src/pages/(pm)/ai-review/DrawerReporterInfo.tsx', import.meta.url),
    'utf8',
  )
  assert.equal(src.includes('bg-[var(--cta-bg)]'), false, 'Must not use invalid Tailwind bg-[var(--cta-bg)] for CSS gradient token')
  assert.ok(src.includes('data-testid="case-triage-cta-btn"'), 'Điều phối CTA must render with UIArc ArcButton primary')
  assert.ok(src.includes('variant="primary"'), 'Điều phối CTA must use primary variant for high contrast in Light & Dark')
})

test('MANUAL-QA-16: ReportRoutingPanel groups coverage sources by route with distinct IDs and clarifies disabled submit state', async () => {
  const src = await readFile(
    new URL('../src/pages/(pm)/ai-review/ReportRoutingPanel.tsx', import.meta.url),
    'utf8',
  )
  assert.ok(src.includes('groupedSourcesFor'), 'Attestation sources must be grouped by project/route')
  assert.ok(src.includes('data-testid="attest-source-groups"'), 'Grouped source container must be rendered')
  assert.ok(src.includes('data-testid="routing-submit-hint"'), 'Disabled submit button must display actionable hint')
  assert.ok(src.includes('Độ phủ #'), 'Distinct coverage pins must be numbered and display ID/version without deduplicating by project name')
})

test('MANUAL-QA-18: TriageProjectModal attaches routing evidence without displaying candidate counts', async () => {
  const src = await readFile(
    new URL('../src/pages/(pm)/ai-review/TriageProjectModal.tsx', import.meta.url),
    'utf8',
  )
  assert.doesNotMatch(src, /triage-eval-status|tuyến ứng viên/)
  assert.match(src, /routingMapService\.readCandidates/)
  assert.doesNotMatch(src, /RgCheckbox|setUseEval|setUseGrounds/)
  assert.match(src, /groundsMedia && gps\.located && geometryPins && !held/)
  assert.match(src, /evalState\.key === evalKey && !!evalState\.version/)
  assert.match(src, /evalKey && evalReady \? \{routingEvaluationVersion: evalState\.version\}/)
  assert.match(src, /groundsMedia \? \{reportId: groundsMedia\.reportId, evidenceId: groundsMedia\.evidence\.evidenceId/)
})

test('MANUAL-QA-19: TriageGeometryScope and ReportDefectIntake prefill valid saved Supervisor routingSource without auto-submitting', async () => {
  const scopeSrc = await readFile(
    new URL('../src/pages/(pm)/ai-review/TriageGeometryScope.tsx', import.meta.url),
    'utf8',
  )
  const intakeSrc = await readFile(
    new URL('../src/pages/(pm)/ai-review/ReportDefectIntake.tsx', import.meta.url),
    'utf8',
  )
  assert.ok(scopeSrc.includes('initialSource?: InitialGeometrySource | null'), 'TriageGeometryScope must accept saved initialSource')
  assert.ok(intakeSrc.includes('const savedRoutingSource = selectedCase.routingSource?.source'), 'ReportDefectIntake must hydrate valid saved routingSource into route/segment selects')
})
