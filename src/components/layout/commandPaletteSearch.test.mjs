import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const { outputFiles: [bundle] } = await build({
  entryPoints: [fileURLToPath(new URL('./commandPaletteSearch.ts', import.meta.url))],
  bundle: true, write: false, format: 'esm', platform: 'node',
})
const { allowedSearchTypes, normalizeCommand, paletteProject, searchPaletteRecords, uniqueExactResult } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.contents).toString('base64'))

const projectId = '11111111-1111-4111-8111-111111111111'
const otherProject = '22222222-2222-4222-8222-222222222222'
const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const caseId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const pointId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const pm = [1, 'pm', 'PROJECT_MANAGER']
const sup = [2, 'sup', 'SUPERVISOR']

function run(session, type, operation, row, input = id, expectedProject = projectId) {
  const signal = new AbortController().signal
  return searchPaletteRecords(async (name, args, requestSignal) => {
    assert.equal(name, operation)
    assert.deepEqual(args, {
      ...(expectedProject ? { projectId: expectedProject } : {}),
      search: input.trim(),
      limit: 10,
    })
    assert.equal(requestSignal, signal)
    return { items: [row] }
  }, session, projectId, type, input, signal)
}

test('scope requires exactly one URL project authorized by the office shell', () => {
  const scoped = path => path + '?projectId=' + projectId
  assert.equal(paletteProject('/pm/projects/' + projectId, '', scoped), projectId)
  assert.equal(paletteProject('/pm/surveys', '?flightProject=' + projectId, scoped), projectId)
  assert.equal(paletteProject('/pm/field-tasks', '?projectId=' + projectId + '&taskProjectId=' + otherProject, scoped), '')
  assert.equal(paletteProject('/pm/dashboard', '', scoped), '')
  assert.equal(paletteProject('/pm/ai-inbox', '?projectId=' + projectId, path => path), '')
  assert.equal(normalizeCommand('Đội hiện trường'), 'doi hien truong')
})

test('PM dispatches a single selected operation and retains the target ID namespace', async () => {
  const task = await run(pm, 'task', 'SearchOperationsTasks', { projectId, taskId: id })
  assert.equal(task.rows[0].path, '/pm/field-tasks?projectId=' + projectId + '&crewTaskId=' + id)

  const defect = await run(pm, 'defect', 'SearchOperationsDefects', { projectId, defectId: id })
  assert.equal(defect.rows[0].path, '/pm/defects/' + id + '/verify?projectId=' + projectId)

  const pack = await run(pm, 'package', 'SearchOperationsPackages', { projectId, packageId: id })
  assert.equal(pack.rows[0].path, '/pm/proposals?projectId=' + projectId + '&repairPackageId=' + id)

  const mission = await run(pm, 'mission', 'searchProjectDroneMissions', { projectId, missionId: id })
  assert.equal(mission.rows[0].id, id)
  assert.equal(mission.rows[0].path, '/pm/drone-mission/' + id + '?mode=b6&projectId=' + projectId)

  const verification = await run(pm, 'case', 'searchProjectVerificationInbox', { projectId, caseId, pointId, reportId: id })
  assert.equal(verification.rows[0].path, '/pm/ai-inbox?projectId=' + projectId +
    '&caseId=' + caseId + '&reportId=' + id + '&pointId=' + pointId + '&record=operations')
})

test('Supervisor preserves routing and package detail semantics', async () => {
  const routed = await run(sup, 'case', 'searchRoutingInbox',
    { caseId, reportId: id, state: 'AWAITING_ROUTING' }, caseId, '')
  assert.equal(routed.rows[0].path, '/sup/cases?caseId=' + caseId + '&reportId=' + id + '&record=operations')

  const pending = await run(sup, 'package', 'SearchOperationsPackages',
    { projectId, packageId: id, kind: 'NORMAL', state: 'SUBMITTED' })
  const closed = await run(sup, 'package', 'SearchOperationsPackages',
    { projectId, packageId: id, kind: 'FAST_TRACK_ONLY', state: 'CLOSED' })
  assert.equal(pending.rows[0].path, '/sup/proposals/' + id + '?projectId=' + projectId + '&source=r4')
  assert.equal(closed.rows[0].path, '/sup/acceptance/' + id + '?projectId=' + projectId + '&source=r4')

  const unknown = await run(sup, 'package', 'SearchOperationsPackages',
    { projectId, packageId: id, kind: 'UNKNOWN', state: 'SUBMITTED' })
  assert.equal(unknown.rows[0].path, undefined)

  const task = await run(sup, 'task', 'SearchOperationsTasks', { projectId, taskId: id })
  const defect = await run(sup, 'defect', 'SearchOperationsDefects', { projectId, defectId: id })
  assert.equal(task.rows[0].path, '/sup/field-tasks?projectId=' + projectId + '&crewTaskId=' + id)
  assert.equal(defect.rows[0].path, undefined)
})

test('requires one exact matching row and a complete page for navigation', () => {
  const row = { id, caseId }
  assert.equal(uniqueExactResult([row], ' ' + id.toUpperCase() + ' '), row)
  assert.equal(uniqueExactResult([row], caseId.replaceAll('-', '')), row)
  assert.equal(uniqueExactResult([row], id.slice(0, 12)), undefined)
  assert.equal(uniqueExactResult([row], 'CV-GS-022'), undefined)
  assert.equal(uniqueExactResult([row], pointId), undefined)
  assert.equal(uniqueExactResult([row], id, 'opaque-next-cursor'), undefined)
  assert.equal(uniqueExactResult([row, { id: pointId, caseId }], caseId), undefined)
  assert.equal(uniqueExactResult([row, { id: pointId, caseId }], id), row)
  assert.equal(uniqueExactResult([{ id }], id.replaceAll('-', '')), undefined)
})

test('rejects invalid scope and records instead of constructing mismatched routes', async () => {
  let calls = 0
  const read = async () => { calls++; throw new Error('Unexpected request') }
  const signal = new AbortController().signal
  assert.deepEqual(allowedSearchTypes('REPORTER'), [])
  await assert.rejects(searchPaletteRecords(read, sup, projectId, 'mission', id, signal))
  await assert.rejects(searchPaletteRecords(read, pm, '', 'case', id, signal))
  await assert.rejects(searchPaletteRecords(read, pm, projectId, 'mission', 'a'.repeat(81), signal))
  assert.equal(calls, 0)
  await assert.rejects(run(pm, 'task', 'SearchOperationsTasks', { projectId: otherProject, taskId: id }), /phạm vi/)
  await assert.rejects(run(pm, 'case', 'searchProjectVerificationInbox', { projectId, caseId, reportId: id }), /phạm vi/)
  const historical = await run(pm, 'case', 'searchProjectVerificationInbox',
    { projectId, caseId, reportId: id, pointId, isHistorical: true })
  assert.equal(historical.rows[0].path, undefined)
})

test('PM13 short codes are searchable while detail URLs retain UUIDs', async () => {
  const task = await run(pm, 'task', 'SearchOperationsTasks', { projectId, taskId: id, taskCode: 'K7M3P' }, ' k7m3p ')
  assert.equal(uniqueExactResult(task.rows, 'k7m3p')?.id, id)
  assert.equal(uniqueExactResult([...task.rows, ...task.rows], 'k7m3p'), undefined)
  const page = await run(pm, 'result', 'SearchOperationsResults', {
    projectId, taskId: id, resultId: pointId, resultCode: 'X3D7P',
  }, 'x3d7p')
  const url = new URL(page.rows[0].path, 'https://web.test')
  assert.equal(url.searchParams.get('resultTaskId'), id)
  assert.equal(url.searchParams.get('resultId'), pointId)
  assert.equal(url.searchParams.get('view'), 'results')
  await assert.rejects(run(sup, 'result', 'SearchOperationsResults', { projectId }))
})
