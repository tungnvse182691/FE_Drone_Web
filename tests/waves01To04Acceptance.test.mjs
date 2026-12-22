import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

const read = (rel) => readFileSync(new URL('../' + rel, import.meta.url), 'utf8')

function loadTs(rel, deps = {}) {
  const js = ts.transpileModule(read(rel), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  const exports = {}
  new Function('exports', 'require', js)(exports, (spec) => {
    if (spec in deps) return deps[spec]
    throw new Error(`Unexpected require(${spec}) in ${rel}`)
  })
  return exports
}

test('Absolute exception: DroneMissionAIReview and drone-review remain isolated from stock/list variants', () => {
  const droneReview = read('src/pages/(pm)/DroneMissionAIReview.tsx')
  assert.doesNotMatch(droneReview, /rg-table|TableCellTitle|TruncatedText|stockLayout/)
  const defectVerify = read('src/pages/(pm)/DefectDetailVerify.tsx')
  assert.match(defectVerify, /isStockDetail \? \(/)
  assert.match(defectVerify, /<DefectSourcesPanel projectId=\{defect\.project_id\} defectId=\{defect\.id\} inlinePhotos stockLayout showReportLink \/>/)
})

test('Global list rules: semantic orange divider tokens, 75% name truncation, and portal tooltip', () => {
  const css = read('src/index.css')
  assert.match(css, /--rg-list-divider:\s*rgba\(249,\s*115,\s*22,\s*0\.29\)/)
  assert.match(css, /--rg-list-divider:\s*rgba\(249,\s*115,\s*22,\s*0\.35\)/)
  assert.match(css, /\.rg-name-clip[\s\S]*max-width:\s*75%/)
  assert.match(css, /\.rg-row-title[\s\S]*max-width:\s*75%/)
  assert.match(css, /\.rg-list-divide > \* \+ \*/)

  const dataTable = read('src/components/ui/DataTable.tsx')
  assert.match(dataTable, /<Tooltip content=\{fullTitle\}/)
  assert.match(dataTable, /aria-label=\{fullTitle\}/)

  const truncated = read('src/components/ui/TruncatedText.tsx')
  assert.match(truncated, /compactName\?: boolean/)
  assert.match(truncated, /rg-name-clip/)

  for (const file of [
    'src/pages/(pm)/projects/ProjectGridView.tsx',
    'src/pages/(pm)/projects/ProjectTableView.tsx',
    'src/pages/(pm)/alignment/AlignmentApprovalList.tsx',
    'src/pages/(sup)/system-control/AccountsTab.tsx',
    'src/pages/(sup)/SupDashboard.tsx',
    'src/pages/(pm)/PMDashboard.tsx',
    'src/pages/(pm)/DefectStock.tsx',
  ]) {
    const src = read(file)
    assert.match(src, /TruncatedText/, `${file} should use TruncatedText for compact names`)
  }
})

test('Wave 01: Timeline completed orange state, wide TriageProjectModal, and clean Intake detail', () => {
  const timelineCss = read('src/pages/(pm)/project-timeline/projectTimeline.css')
  assert.match(timelineCss, /\.pt-step\.pt-done \.pt-card\s*\{[\s\S]*background:\s*var\(--accent-subtle\)/)
  assert.match(timelineCss, /\.pt-step\.pt-done \.pt-card-title\s*\{[\s\S]*color:\s*var\(--accent-ink\)/)
  assert.match(timelineCss, /\.pt-step\.pt-done \.pt-card:hover\s*\{/)

  const triageModal = read('src/pages/(pm)/ai-review/TriageProjectModal.tsx')
  assert.match(triageModal, /max-w-5xl/)
  assert.match(triageModal, /lg:grid-cols-2/)
  assert.doesNotMatch(triageModal, /Thiếu nguồn đối chiếu:/)
  assert.doesNotMatch(triageModal, /Dữ liệu chưa đầy đủ/)
  assert.match(triageModal, /FIELD/)
  assert.match(triageModal, /DRONE/)
  assert.match(triageModal, /EXISTING_EVIDENCE/)

  const decisionForm = read('src/pages/(pm)/ai-review/DrawerDecisionForm.tsx')
  assert.doesNotMatch(decisionForm, /Chế độ Giám sát \(Chỉ đọc\)/)

  const routingPanel = read('src/pages/(pm)/ai-review/ReportRoutingPanel.tsx')
  assert.doesNotMatch(routingPanel, /Quyết định tiếp nhận nội bộ \(Giám sát\)/)
  assert.doesNotMatch(routingPanel, /Giám sát chỉ xem lịch sử/)
})

test('Wave 02: SUP dashboard uses a single unified header project selector preserving query params', () => {
  const { officeProjectRoute, officeProjectDestination } = loadTs('src/components/layout/officeProjectRoute.ts')

  const dashAll = officeProjectRoute('/sup/dashboard', '')
  assert.equal(dashAll.dashboardAll, true)
  assert.equal(dashAll.projectRef, null)
  assert.equal(dashAll.scopeRef, 'ALL')

  const dashProj = officeProjectRoute('/sup/dashboard', '?projectId=p1&tab=summary')
  assert.equal(dashProj.dashboardAll, true)
  assert.equal(dashProj.projectRef, 'p1')
  assert.equal(dashProj.scopeRef, 'p1')

  assert.deepEqual(
    officeProjectDestination(dashProj, 'ALL', new URLSearchParams('projectId=p1&tab=summary')),
    { pathname: '/sup/dashboard', search: 'tab=summary' },
  )
  assert.deepEqual(
    officeProjectDestination(dashAll, 'p2', new URLSearchParams('tab=summary')),
    { pathname: '/sup/dashboard', search: 'tab=summary&projectId=p2' },
  )

  const dashHeader = read('src/pages/(sup)/dashboard/DashboardHeader.tsx')
  assert.doesNotMatch(dashHeader, /<select|Đặt lại/)
})

test('Wave 03: Compact status bars on Acceptance, Proposals, and Field Tasks', () => {
  const acceptance = read('src/pages/(sup)/AcceptanceList.tsx')
  assert.doesNotMatch(acceptance, /Tổng số gói thi công/)
  assert.match(acceptance, /data-testid="acceptance-pending-breakdown"/)
  assert.match(acceptance, /selectedStatus === 'CLOSED'/)
  assert.match(acceptance, /aria-pressed=\{active\}/)

  const proposals = read('src/pages/(pm)/RepairProposals.tsx')
  assert.doesNotMatch(proposals, /<ProposalStats/)
  const proposalFilter = read('src/pages/(pm)/repair-proposals/ProposalFilterBar.tsx')
  assert.match(proposalFilter, /aria-pressed=\{active\}/)
  assert.match(proposalFilter, /Chờ chuẩn bị \/ giao/)

  const fieldHeader = read('src/pages/(pm)/field-tasks/FieldTasksHeader.tsx')
  assert.doesNotMatch(fieldHeader, /Thống kê trên trang đang xem/)
  assert.match(fieldHeader, /Nghiệm thu hiện trường/)
  assert.match(fieldHeader, /Nhiệm vụ & Đo đạc hiện trường/)

  const fieldTasks = read('src/pages/(pm)/FieldTasks.tsx')
  assert.match(fieldTasks, /Nhóm lỗi và lô đo/)
  const measurementsTab = read('src/pages/(pm)/field-tasks/MeasurementsTab.tsx')
  assert.match(measurementsTab, /aria-pressed=\{active\}/)
  assert.match(measurementsTab, /Số liệu đếm hiển thị theo trang đang xem/)
  assert.match(measurementsTab, /data-testid="field-tasks-overdue-filter"/)
})

test('Wave 04 Parts 1 & 2: Inbox GPS appears once cleanly and Defect Stock uses stockLayout', () => {
  const reportDetails = read('src/pages/(pm)/ai-review/DrawerReportDetails.tsx')
  assert.doesNotMatch(reportDetails, /data-testid="evidence-gps-detail"/)
  const mediaViewer = read('src/pages/(pm)/ai-review/DrawerMediaViewer.tsx')
  assert.doesNotMatch(mediaViewer, /data-testid="evidence-gps-overlay"/)
  assert.match(mediaViewer, /data-testid="evidence-gps-summary"/)
  const routingPanel = read('src/pages/(pm)/ai-review/ReportRoutingPanel.tsx')
  assert.doesNotMatch(routingPanel, /'Tọa độ ảnh: '/)
})

test('Wave 04 Part 3: Batch prepareBatch serializes proposedLocation per defectId, verifies geometry, and parses back cleanly', async () => {
  const taskLoc = loadTs('src/utils/taskLocationInstructions.ts')
  const mapChainage = loadTs('src/utils/proposalMapChainage.ts')

  const projectId = '11111111-1111-4111-8111-111111111111'
  const crewId = '55555555-5555-4555-8555-555555555555'
  const roadSectionId = '66666666-6666-4666-8666-666666666666'
  const routeVersionId = '77777777-7777-4777-8777-777777777777'
  const segmentSetId = '88888888-8888-4888-8888-888888888888'
  const crsId = '99999999-9999-4999-8999-999999999999'
  const defectA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  const defectB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  const geomVersion = 'geom-v1'
  const pinKey = `${routeVersionId}:${segmentSetId}:${geomVersion}`

  const routeGeometry = {
    projectId,
    routeVersionId,
    crsProfileRevisionId: crsId,
    engineeringSrid: 32648,
    isCurrent: true,
    sampleOnly: false,
    metadataStatus: 'COMPLETE',
    lengthMeters: 1000,
    stationOriginMeters: 1000,
    chainageCalibration: null,
    metricCenterline: {
      type: 'LineString',
      coordinates: [[680000, 1190000], [681000, 1190000]],
    },
  }

  const { defectGroupService } = loadTs('src/api/services/defectGroupService.ts', {
    '../client': {
      apiClient: {
        get: async () => ({ data: routeGeometry }),
      },
    },
    '../problemDetails': { parseProblemDetails: (e) => ({ status: 0, title: e?.message }) },
    '@/store/authStore': { useAuthStore: { getState: () => ({ user: { id: 'pm-1', role: 'PROJECT_MANAGER' }, authEpoch: 1 }) } },
    '@/types/enums': { RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER' } },
    '@/utils/fieldDueAt': { parseFieldDueAt: Date.parse, formatFieldDueAt: (v) => v },
    '@/utils/mapConcurrent': { mapConcurrent: (items, _limit, fn) => Promise.all(items.map(fn)) },
    '@/utils/taskLocationInstructions': taskLoc,
    '@/utils/proposalMapChainage': mapChainage,
    './fieldTaskReadService': { fieldTaskReadService: { detail: () => assert.fail('Preparation must not read dispatched tasks') } },
    './fieldCreateCommands': {
      fieldCreateCommands: {
        crews: async () => [{ id: crewId, name: 'Tổ đo 1' }],
        source: async () => ({ sourceKind: 'REPORTER' }),
      },
    },
    './triageGeometryService': {
      triageGeometryService: {
        routes: async () => [{ roadSectionId, currentVersionId: routeVersionId, name: 'Tuyến chính' }],
        package: async () => ({ routeVersionId, segmentSetId, geometryVersion: geomVersion }),
      },
    },
    './fieldMeasurementTypes': { isFieldMeasurementCode: (c) => c === 1 },
    './surveyService': {
      surveyService: {
        getDefectById: async (_p, id) => ({
          defect: { id, projectId, version: 'v1', roadSectionVersionId: routeVersionId },
        }),
      },
    },
  })

  const proposedA = { kind: 'measure', stationMeters: 1250, geometricOffsetMeters: 250, segmentSequence: 2 }
  const payload = await defectGroupService.prepareBatch(
    projectId,
    { assignedToUserId: crewId, dueAt: '2099-01-01T09:00:00+07:00', instructions: 'Hướng dẫn chung lô đo', parentBatchId: null },
    [
      {
        defectId: defectA,
        defectVersion: 'v1',
        pins: { routeVersionId, segmentSetId, geometryVersion: geomVersion },
        purpose: 'PRE_MEASUREMENT',
        requiredMeasurementType: 1,
        instructions: 'Đo kỹ mép trái',
        proposedLocation: proposedA,
        proposedLocationPinKey: pinKey,
      },
      {
        defectId: defectB,
        defectVersion: 'v1',
        pins: { routeVersionId, segmentSetId, geometryVersion: geomVersion },
        purpose: 'VERIFICATION',
        requiredMeasurementType: 1,
        instructions: 'Kiểm tra lại chiều rộng',
        proposedLocation: null,
      },
    ],
  )

  // General instructions must NOT contain any proposed location block
  assert.equal(payload.instructions, 'Hướng dẫn chung lô đo')
  assert.doesNotMatch(payload.instructions, /\[Vị trí PM đề xuất v1\]/)

  const itemA = payload.items.find((it) => it.defectId === defectA)
  const itemB = payload.items.find((it) => it.defectId === defectB)
  assert.ok(itemA && itemB)

  // Unsupported FE fields must NEVER be sent to BE
  assert.equal('proposedLocation' in itemA, false)
  assert.equal('proposedLocationPinKey' in itemA, false)

  // Item A parses back cleanly for FIELD MEASURE_ONLY
  const parsedA = taskLoc.parseTaskLocation(itemA.instructions, 'MEASURE_ONLY')
  assert.deepEqual(parsedA.location, proposedA)
  assert.equal(parsedA.human, 'Đo kỹ mép trái')

  // Item B has NO location block leaked from Item A
  const parsedB = taskLoc.parseTaskLocation(itemB.instructions, 'MEASURE_ONLY')
  assert.equal(parsedB.location, null)
  assert.equal(parsedB.human, 'Kiểm tra lại chiều rộng')

  // Over-1000-char combined instruction throws at item level (never truncates)
  await assert.rejects(
    defectGroupService.prepareBatch(
      projectId,
      { assignedToUserId: crewId, dueAt: '2099-01-01T09:00:00+07:00', instructions: null, parentBatchId: null },
      [
        {
          defectId: defectA,
          defectVersion: 'v1',
          pins: { routeVersionId, segmentSetId, geometryVersion: geomVersion },
          purpose: 'PRE_MEASUREMENT',
          requiredMeasurementType: 1,
          instructions: 'x'.repeat(950),
          proposedLocation: proposedA,
          proposedLocationPinKey: pinKey,
        },
      ],
    ),
    /vượt 1000 ký tự/,
  )

  // Stale proposedLocationPinKey throws and blocks dispatch
  await assert.rejects(
    defectGroupService.prepareBatch(
      projectId,
      { assignedToUserId: crewId, dueAt: '2099-01-01T09:00:00+07:00', instructions: null, parentBatchId: null },
      [
        {
          defectId: defectA,
          defectVersion: 'v1',
          pins: { routeVersionId, segmentSetId, geometryVersion: geomVersion },
          purpose: 'PRE_MEASUREMENT',
          requiredMeasurementType: 1,
          instructions: '',
          proposedLocation: proposedA,
          proposedLocationPinKey: `${routeVersionId}:${segmentSetId}:old-geom`,
        },
      ],
    ),
    /không khớp phạm vi tuyến/,
  )
})
