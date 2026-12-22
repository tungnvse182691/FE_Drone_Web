import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
async function load(path, deps = {}) {
  const src = await readFile(new URL('../' + path, import.meta.url), 'utf8')
  const { code } = await transform(src.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', ...Object.keys(deps), code)(module, ...Object.values(deps))
  return module.exports
}
const presentation = await load('src/pages/(pm)/fast-track/defectPresentation.ts', { severityLabel: () => '', taskAssigneeDisplayName: () => '' })
test('Fast Track translates all six English catalog labels from saved plans', () => {
  const labels = ['Alligator crack', 'Longitudinal crack', 'Oblique crack', 'Pothole', 'Repair patch', 'Transverse crack']
  assert.deepEqual(labels.map(name => presentation.fastTrackTypeName('type', { type: name })),
    ['Nứt da cá sấu', 'Nứt dọc', 'Nứt xiên', 'Ổ gà', 'Dấu đã vá', 'Nứt ngang'])
  assert.equal(presentation.fastTrackTypeName('type', {type:' Aligator  crack '}), 'Nứt da cá sấu')
  assert.equal(presentation.fastTrackTypeName('ALLIGATOR_CRACK', {}), 'Nứt da cá sấu')
})
test('eligibility reasons are distinct readable lines and synonymous trial reasons collapse', () => {
  const notice = presentation.defectNotice('COVERAGE_MAPPING_UNKNOWN; SOURCE_STALE; TEST_ONLY_MAPPING; TEST_ONLY_SOURCE_NOT_EXECUTABLE; FIRST_START_NOT_VERIFIED; EXECUTION_WINDOW_EXPIRED')
  assert.equal(notice.split('\n').length, 5)
  assert.match(notice, /Chưa có xác nhận độ phủ phù hợp/)
  assert.match(notice, /Hồ sơ nguồn đã thay đổi/)
  assert.doesNotMatch(notice, /Chưa đủ thông tin/)
})
const coverage = await load('src/pages/(pm)/fast-track/coverageForm.ts')
const scope = { obligationId: 'new', roadSectionId: 'road', locationVersion: 'v', from: 10, to: 20, offsetFrom: 2, offsetTo: 3 }
const mapping = { id: 'old', scopeObligationId: 'other', roadSectionId: 'road', locationVersion: 'v', from: 9, to: 21, offsetFrom: 1, offsetTo: 4, applicableFromUtc: '2026-01-01T00:00:00Z', applicableToUtc: '2027-01-01T00:00:00Z' }
const form = { scopeId: 'new', from: '2026-12-10', through: '2026-12-11' }
test('coverage warns about simultaneous coverage across obligations without offering cross-obligation replacement', () => {
  assert.deepEqual(coverage.coverageConflicts({ scopes: [scope], history: [mapping] }, form).map(h => h.id), ['old'])
  assert.equal(coverage.coverageConflicts({ scopes: [scope], history: [{...mapping, locationVersion: 'other'}] }, form).length, 0)
  assert.equal(coverage.coverageConflicts({ scopes: [scope], history: [{...mapping, offsetTo: 2.5}] }, form).length, 0)
})
test('supersession removes old mapping even if successor only becomes effective in future', () => {
  const data = { scopes: [scope], history: [mapping, {...mapping, id: 'future', supersedesId: 'old', applicableFromUtc: '2027-02-01T00:00:00Z', applicableToUtc: '2027-03-01T00:00:00Z'}] }
  assert.equal(coverage.coverageConflicts(data, form).length, 0)
})

const dispatchUi = await readFile(new URL('../src/pages/(pm)/fast-track/FastTrackDispatchModal.tsx', import.meta.url), 'utf8')
const restoreExpression = dispatchUi.match(/const description=(.*?);setTask/)[1]
const codec = await load('src/utils/taskLocationInstructions.ts')
const restoreParsed = new Function('body', 'parseTaskLocation', `const { instructions, ...pins } = body.task; const parsed=parseTaskLocation(typeof instructions==='string' ? instructions : '', 'CONDITIONAL_FT'); return ${restoreExpression}`)
const restore = body => restoreParsed(body,codec.parseTaskLocation)
const scopePayload = await load('src/api/services/fastTrackMeasurementScope.ts')
test('new single instruction pending command restores text and keeps the original journal unchanged', () => {
  const text = 'X'.repeat(1000)
  const body = {reason: text, task: scopePayload.fastTrackMeasurementScope('', text)}
  const original = JSON.stringify(body)
  assert.equal(restore(body), text)
  assert.equal(body.task.instructions.length, 1000)
  assert.deepEqual(scopePayload.fastTrackMeasurementScope('', restore(body)), body.task)
  assert.equal(JSON.stringify(body), original)
})
test('legacy pending instructions still restore their separate scope without migrating payload', () => {
  const body = {reason: 'Chi dao', task: scopePayload.fastTrackMeasurementScope('Pham vi', 'Chi dao')}
  assert.equal(restore(body), 'Pham vi')
  assert.deepEqual(scopePayload.fastTrackMeasurementScope(restore(body), body.reason), body.task)
})
test('unified instructions enforce server limit and valid JSON scope without truncating', () => {
  assert.deepEqual(JSON.parse(scopePayload.fastTrackMeasurementScope('', 'Do thuc dia').measurementScope), {})
  assert.throws(() => scopePayload.fastTrackMeasurementScope('', 'X'.repeat(1001)), /1000/)
})

test('v1 repair pending restores human-only textarea without changing body or idempotency key',()=>{
 const location={kind:'repair',itemId:'11111111-1111-4111-8111-111111111111',routeVersionId:'22222222-2222-4222-8222-222222222222',segmentSetId:null,frame:'UNKNOWN',fromMeters:118,toMeters:232,fromOffset:null,toOffset:null,offsetFromMeters:1,offsetToMeters:5}
 const journal={key:'keep-key',body:{reason:'Dat bien bao',task:{instructions:codec.serializeTaskLocation(location,'Dat bien bao'),measurementScope:'{}'}}}
 const before=JSON.stringify(journal)
 assert.equal(restore(journal.body),'Dat bien bao')
 assert.equal(JSON.stringify(journal),before)
})

test('Fast Track cards show workflow progress, not execution eligibility', () => {
  const stages = {
    ReadyToAssign: 'Chờ PM giao việc', Assigned: 'Đã giao Crew', InProgress: 'Đang thực hiện',
    Submitted: 'Chờ thẩm định', Reviewed: 'Chờ nghiệm thu', Confirmed: 'Đã nghiệm thu',
    CorrectionRequired: 'Cần hiệu chỉnh', Cancelled: 'Đã hủy',
  }
  for (const [status, label] of Object.entries(stages)) {
    assert.equal(presentation.fastTrackCardStatus(status), label)
  }
  for (const status of ['OPEN', 'ReadyToAssign', 'Assigned', 'UNKNOWN']) {
    assert.doesNotMatch(presentation.fastTrackCardStatus(status), /độ phủ|thi công/)
  }
})

const React = (await import('react')).default
const { renderToStaticMarkup } = await import('react-dom/server')
const { ChevronRight } = await import('lucide-react')
const codes = await load('src/utils/shortDisplayCodes.ts')
const tableSource = await readFile(new URL('../src/pages/(pm)/fast-track/DispatchTable.tsx', import.meta.url), 'utf8')
const tableCode = (await transform(tableSource.replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })).code
const tableModule = { exports: {} }
const tableDeps = {
  React, ...presentation, ...codes, ChevronRight,
  ArcButton: ({ children, onClick, ...props }) => React.createElement('button', { onClick, title: props.title }, children),
  useDefectTypeNames: () => ({ names: { pothole: 'Ổ gà' } }),
  DefectRepairProfiles: () => React.createElement('a', { href: '/pm/repair-proposals?packageId=package' }, 'Mở gói sửa chữa'),
  fastTrackPending: () => null, dispatchPreparation: () => ({ label: 'Lập phương án sửa nhanh' }),
}
new Function('module', ...Object.keys(tableDeps), tableCode)(tableModule, ...Object.values(tableDeps))
const assignedCard = { id: 'item', defectId: 'defect', code: 'DEF-e9372f99', projectId: 'project', itemId: 'item', packageId: 'package', status: 'Assigned', severity: 'HIGH', defectTypeCode: 'pothole', assignedCrewId: 'crew', assignedCrew: 'Đội hiện trường', crewReadState: 'ready', fieldTaskCode: 'FIELD-0123456789abcdef0123456789abcdef', repairProfiles: [{}], isFastTrackEligible: false, eligibilityKnown: true }
const renderCard = (row, isSupervisor = false) => renderToStaticMarkup(React.createElement(tableModule.exports.DispatchTable, { filteredDefects: [row], dispatchPolicies: [], policyError: '', isSupervisor }))

test('assigned PM/Supervisor cards hide technical execution warnings and duplicate task code, preserve details/package/task actions', () => {
  for (const isSupervisor of [false, true]) {
    const html = renderCard({ ...assignedCard, violationReason: 'ASSESSMENT_REQUIRED; CURRENT_EXECUTION_AUTHORITY_DENIED; FIRST_START_NOT_VERIFIED' }, isSupervisor)
    assert.match(html, /Đã giao Crew/)
    assert.match(html, /Đội hiện trường/)
    assert.match(html, /Mở gói sửa chữa/)
    assert.match(html, /Chi tiết/)
    assert.doesNotMatch(html, /Chưa đủ căn cứ|Chưa đánh giá|Chưa xác minh|Nhiệm vụ:|FIELD-0123456789abcdef0123456789abcdef<|ASSESSMENT_REQUIRED|chờ SUP/i)
    assert.equal(html.includes('Xem nhiệm vụ'), !isSupervisor)
    assert.doesNotMatch(html, /Giao việc/)
  }
})
test('cards do not infer coverage waiting from missing mapping and retain actual action errors', () => {
  const html = renderCard({ ...assignedCard, status: 'ReadyToAssign', canAssign: true, checklistVersion: 'v', violationReason: 'COVERAGE_MAPPING_UNKNOWN' })
  assert.match(html, /Chờ PM giao việc/)
  assert.doesNotMatch(html, /chờ SUP|Chưa có xác nhận độ phủ|Chưa đủ căn cứ/i)
  const error = renderCard({ ...assignedCard, assignedCrewId: undefined, assignedCrew: undefined, crewReadState: 'error' })
  assert.match(error, /Không đọc được dữ liệu giao việc/)
})
