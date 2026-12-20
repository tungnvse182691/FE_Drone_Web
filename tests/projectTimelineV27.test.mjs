import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

async function loadTsModule(relativePath) {
  const filePath = fileURLToPath(new URL(relativePath, import.meta.url))
  const result = await build({
    entryPoints: [filePath],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    target: 'node20',
  })
  const mod = { exports: {} }
  new Function('module', 'exports', 'require', result.outputFiles[0].text)(mod, mod.exports, () => ({}))
  return mod.exports
}

const adapter = await loadTsModule('../src/pages/(pm)/project-timeline/timelineStatusAdapter.ts')
const routesMod = await loadTsModule('../src/pages/(pm)/project-timeline/timelineRouteMap.ts')

test('deriveTimelineStages supports parallel active workflows without single currentStep', () => {
  const stages = adapter.deriveTimelineStages({
    project: {
      id: 'p1',
      code: 'PRJ-01',
      name: 'Tuyến A',
      status: 'ACTIVE',
      server_facts: { geometryState: 'CONFIRMED' },
    },
    submission: { status: 'CONFIRMED' },
    plans: [
      { id: 'plan-1', projectId: 'p1', status: 'COMPLETED', version: 'v1', recordKind: 'PLAN' },
      { id: 'plan-2', projectId: 'p1', status: 'IN_PROGRESS', version: 'v1', recordKind: 'PLAN' },
    ],
    tasks: [
      { id: 'task-1', planId: 'plan-1', projectId: 'p1', status: 'COMPLETED', version: 'v1', recordKind: 'TASK' },
      { id: 'task-2', planId: 'plan-2', projectId: 'p1', status: 'IN_PROGRESS', version: 'v1', recordKind: 'TASK' },
    ],
    summary: {
      schemaVersion: 'anh02.reporting.v1',
      projectId: 'p1',
      readAt: '2026-12-14T00:00:00Z',
      definitionVersion: '1',
      filters: {},
      warnings: [],
      isolation: 'strict',
      metrics: [
        { code: 'casesByStatus', dimensions: { status: 'OPEN' }, value: 2, unit: 'count', numerator: null, denominator: null, periodApplicable: true, availability: 'AVAILABLE', reasonCodes: [], sourceRefs: [] },
        { code: 'repairItemsByStatus', dimensions: { status: 'InProgress' }, value: 1, unit: 'count', numerator: null, denominator: null, periodApplicable: true, availability: 'AVAILABLE', reasonCodes: [], sourceRefs: [] },
        { code: 'repairItemsByStatus', dimensions: { status: 'Submitted' }, value: 1, unit: 'count', numerator: null, denominator: null, periodApplicable: true, availability: 'AVAILABLE', reasonCodes: [], sourceRefs: [] },
      ],
    },
    closure: {
      operationalClosure: 'UNKNOWN',
      operationalClosureEligibility: 'NOT_ELIGIBLE',
      obligationInventory: 'INCOMPLETE',
      missingReasons: ['Chưa hoàn tất nghĩa vụ sửa chữa'],
      outstandingMandatoryObligationIds: ['ob-1'],
      warrantyRecorded: true,
      acceptsNewReports: true,
    },
  })

  assert.equal(stages.length, 6)
  assert.equal(stages[0].status, 'completed')
  assert.equal(stages[1].status, 'completed')
  assert.equal(stages[2].status, 'in_progress')
  assert.equal(stages[2].summaryLine, '1/2 đợt hoàn tất')
  assert.equal(stages[3].status, 'in_progress')
  assert.equal(stages[4].status, 'in_progress')
  assert.equal(stages[5].status, 'waiting')

  const closureStatus = adapter.deriveClosureStatus({
    project: { id: 'p1', status: 'ACTIVE' },
    closure: {
      operationalClosure: 'UNKNOWN',
      operationalClosureEligibility: 'NOT_ELIGIBLE',
      obligationInventory: 'INCOMPLETE',
      missingReasons: ['Chưa hoàn tất nghĩa vụ sửa chữa'],
      outstandingMandatoryObligationIds: ['ob-1'],
      warrantyRecorded: true,
      acceptsNewReports: true,
    },
  })
  assert.equal(closureStatus, 'not_started')
})

test('supplement task linked via parentTaskId completes plan only when supplement is COMPLETED', () => {
  const plan = { id: 'plan-1', projectId: 'p1', status: 'IN_PROGRESS', version: 'v1', recordKind: 'PLAN' }
  const orig = { id: 't1', planId: 'plan-1', projectId: 'p1', status: 'SUPPLEMENT_REQUIRED', version: 'v1', recordKind: 'TASK' }
  const supPending = { id: 't2', planId: 'plan-1', parentTaskId: 't1', projectId: 'p1', status: 'IN_PROGRESS', version: 'v1', recordKind: 'TASK' }
  const supDone = { id: 't2', planId: 'plan-1', parentTaskId: 't1', projectId: 'p1', status: 'COMPLETED', version: 'v1', recordKind: 'TASK' }

  assert.equal(adapter.isSurveyPlanComplete(plan, [orig, supPending]), false)
  assert.equal(adapter.isSurveyPlanComplete(plan, [orig, supDone]), true)
})

test('API failure yields unknown status, never not_started or completed', () => {
  const stages = adapter.deriveTimelineStages({
    project: { id: 'p1', code: 'P1', name: 'P1', status: 'ACTIVE' },
    surveysError: true,
    summaryError: true,
    closureError: true,
  })
  assert.equal(stages[2].status, 'unknown')
  assert.equal(stages[3].status, 'unknown')
  assert.equal(stages[4].status, 'unknown')
  assert.equal(stages[5].status, 'unknown')
})

test('timestamp formatting never invents dates and preserves date-only without timezone shift', () => {
  assert.equal(adapter.formatViDateTime(null), '—')
  assert.equal(adapter.formatViDateTime(undefined), '—')
  assert.equal(adapter.formatViDateTime('invalid'), '—')
  assert.equal(adapter.formatViDateOnly('2026-12-01'), '01/12/2026')
  assert.match(adapter.formatViDateTime('2026-12-01T18:20:00Z'), /02\/12\/2026 · 01:20/)
})

test('deriveConnectorState maps semantic statuses to 2px wire states', () => {
  assert.equal(adapter.deriveConnectorState('completed', 'completed'), 'filled')
  assert.equal(adapter.deriveConnectorState('completed', 'in_progress'), 'moving')
  assert.equal(adapter.deriveConnectorState('completed', 'supplement_required'), 'blocked')
  assert.equal(adapter.deriveConnectorState('not_started', 'not_started'), 'idle')
  assert.equal(adapter.deriveConnectorState('unknown', 'not_started'), 'idle')
})

test('timelineRoutes builds verified RBAC-safe URLs and refuses missing IDs or unauthorized roles', () => {
  const pmCtx = { role: 'PROJECT_MANAGER', projectId: 'proj-123' }
  const supCtx = { role: 'SUPERVISOR', projectId: 'proj-123' }
  const badCtx = { role: 'OPERATOR', projectId: 'proj-123' }

  assert.equal(
    routesMod.timelineRoutes.surveyPlan(pmCtx, 'plan-99'),
    '/pm/surveys?projectId=proj-123&surveyRecordId=plan-99&surveyRecordKind=PLAN',
  )
  assert.equal(
    routesMod.timelineRoutes.surveyTask(supCtx, 'task-88'),
    '/sup/surveys?projectId=proj-123&surveyRecordId=task-88&surveyRecordKind=TASK',
  )
  assert.equal(
    routesMod.timelineRoutes.surveyDataset(pmCtx, 'task-88', 'ds-77'),
    '/pm/surveys?projectId=proj-123&surveyRecordId=task-88&surveyRecordKind=TASK&datasetId=ds-77',
  )
  assert.equal(routesMod.timelineRoutes.caseDetail(supCtx, 'case-1'), '/sup/cases?projectId=proj-123&caseId=case-1')
  assert.equal(routesMod.timelineRoutes.caseDetail(pmCtx, 'case-1'), '/pm/ai-inbox?projectId=proj-123&caseId=case-1')
  assert.equal(routesMod.timelineRoutes.repairPackageDetail(pmCtx, 'pkg-1'), '/pm/proposals?projectId=proj-123&repairPackageId=pkg-1')
  assert.equal(routesMod.timelineRoutes.acceptanceBatch(supCtx, 'pkg-1'), '/sup/acceptance/pkg-1')

  assert.equal(routesMod.timelineRoutes.fieldObservationList(pmCtx), '/pm/defect-stock?projectId=proj-123&tab=pending')
  assert.equal(routesMod.timelineRoutes.fieldObservationList(supCtx), null)

  // Missing ID or unauthorized role must return null
  assert.equal(routesMod.timelineRoutes.surveyPlan(pmCtx, ''), null)
  assert.equal(routesMod.timelineRoutes.surveyPlan(badCtx, 'plan-99'), null)
  assert.equal(routesMod.timelineRoutes.projectDetail(badCtx), null)
})

test('Activity Log navigation and routes are fully replaced by Project Timeline V2.7', async () => {
  const navSrc = await readFile(new URL('../src/config/navigationCore.ts', import.meta.url), 'utf8')
  const appSrc = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
  const officeRouteSrc = await readFile(new URL('../src/components/layout/officeProjectRoute.ts', import.meta.url), 'utf8')

  assert.doesNotMatch(navSrc, /label:\s*'Nhật ký hoạt động'/)
  assert.match(navSrc, /label:\s*'Tiến trình dự án'/)
  assert.match(navSrc, /path:\s*'\/pm\/project-timeline'/)
  assert.match(navSrc, /path:\s*'\/sup\/project-timeline'/)

  assert.match(appSrc, /path="project-timeline" element=\{<ProjectTimelinePage \/>\}/)
  assert.match(appSrc, /path="audit-trail" element=\{<LegacyTimelineRedirect basePath="\/pm" \/>\}/)
  assert.match(appSrc, /path="audit-trail" element=\{<LegacyTimelineRedirect basePath="\/sup" \/>\}/)
  assert.doesNotMatch(appSrc, /import\('\.\/pages\/\(sup\)\/AuditTrail'\)/)

  assert.match(officeRouteSrc, /'project-timeline'/)
})
