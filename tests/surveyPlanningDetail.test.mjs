import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/surveyPlanningService.ts', import.meta.url), 'utf8')
const fixture = {
  apiClient: { async get(path, options) {
    if (path === '/projects/project/geometry-package') {
      assert.deepEqual(options.params, { routeVersionId: 'route', segmentSetId: 'set' })
      return { data: {
        projectId: 'project',
        route: { projectId: 'project', routeVersionId: 'route', roadSectionId: 'road', metadataStatus: 'COMPLETE' },
        segmentSet: { id: 'set', routeVersionId: 'route', status: 'SUPERSEDED', metadataStatus: 'COMPLETE', segments: [
          { id: 'segment', sequence: 7, startStationMeters: 123.456, endStationMeters: 245.678 },
        ] },
      } }
    }
    if (path === '/projects/project/members') return { data: { items: [], nextCursor: null } }
    assert.equal(path, '/survey-tasks/task')
    return { data, headers: { etag } }
  } },
  alignmentService: { readProjectContext: async () => ({ projectId: 'project', roadSections: [{ roadSectionId: 'road', code: 'R1', name: 'Tuyến 1' }] }) },
  RoleCode: { PROJECT_MANAGER: 'PM', SUPERVISOR: 'SUPERVISOR' },
  useAuthStore: { getState: () => ({ isAuthenticated: true, authEpoch: 1, user: { id: 'actor', role: 'PM' } }) },
}
const data = {
  id: 'task', projectId: 'project', status: 'ACCEPTED', version: 'AAAAAAAADM4=', operatorId: 'pilot',
  scope: [{ routeVersionId: 'route', segmentSetId: 'set', segmentIds: ['segment'], targetBand: 'SURFACE' }],
}
globalThis.surveyDetailFixture = fixture
const imports = 'const { apiClient, alignmentService, RoleCode, useAuthStore } = globalThis.surveyDetailFixture\n'
const etagSource = await readFile(new URL('../src/api/versionEtag.ts', import.meta.url), 'utf8')
const { code } = await transform(imports + etagSource + '\n' + source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
const { surveyPlanningService } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
let etag

test('survey detail accepts equivalent weak response ETags and preserves the Backend row version', async () => {
  for (etag of [`"${data.version}"`, `W/"${data.version}"`]) {
    const detail = await surveyPlanningService.detail('project', 'task', 'TASK')
    assert.equal(detail.version, data.version)
    assert.equal(detail.recordKind, 'TASK')
  }
})

test('survey detail still rejects missing or mismatched response ETags', async () => {
  for (etag of [undefined, 'W/"different"', data.version]) {
    await assert.rejects(surveyPlanningService.detail('project', 'task', 'TASK'), /ETag/)
  }
})

test('survey presentation retains the verified historical segment identity and unrounded stations', async () => {
  const { scopes } = await surveyPlanningService.describe({ ...data, recordKind: 'TASK' })
  assert.equal(scopes[0].historical, true)
  assert.equal(scopes[0].routeVersionId, 'route')
  assert.equal(scopes[0].segmentSetId, 'set')
  assert.deepEqual(scopes[0].segments, [{ id: 'segment', sequence: 7, startStationMeters: 123.456, endStationMeters: 245.678 }])
})

test('task presentation reads operator membership while the pinned geometry is pending', async () => {
  const get = fixture.apiClient.get
  let finishGeometry
  const geometryPending = new Promise(resolve => { finishGeometry = resolve })
  const paths = []
  fixture.apiClient.get = async (path, options) => {
    paths.push(path)
    if (path.endsWith('/geometry-package')) await geometryPending
    if (path.endsWith('/members')) {
      return { data: { items: [{ userId: 'pilot', role: 'OPERATOR', displayName: 'Operator' }], nextCursor: null } }
    }
    return get(path, options)
  }
  const result = surveyPlanningService.describe({ ...data, recordKind: 'TASK' })
  try {
    await new Promise(setImmediate)
    assert.ok(paths.includes('/projects/project/geometry-package'))
    assert.ok(paths.includes('/projects/project/members'))
  } finally {
    finishGeometry()
    fixture.apiClient.get = get
    await result
  }
  assert.equal((await result).operatorName, 'Operator')
})

test('presentation starts the pinned geometry read independently of route names and shares identical pins across bands', async () => {
  const get = fixture.apiClient.get, readContext = fixture.alignmentService.readProjectContext
  let finishContext
  const pendingContext = new Promise(resolve => { finishContext = resolve })
  let geometryReads = 0
  fixture.alignmentService.readProjectContext = () => pendingContext
  fixture.apiClient.get = async (path, options) => {
    if (path.endsWith('/geometry-package')) geometryReads++
    return get(path, options)
  }
  const result = surveyPlanningService.describe({ ...data, recordKind: 'TASK', scope: [data.scope[0], { ...data.scope[0], targetBand: 'LEFT_EDGE' }] })
  try {
    await new Promise(setImmediate)
    assert.equal(geometryReads, 1)
  } finally {
    finishContext(await readContext())
    await result
    fixture.apiClient.get = get
    fixture.alignmentService.readProjectContext = readContext
  }
  assert.equal(geometryReads, 1)
  assert.deepEqual((await result).scopes.map(scope => scope.band), ['Mặt đường', 'Mép trái'])
})

test('closing the create survey scope cancels pending geometry and skips the remaining route reads', async () => {
  const service = fixture.alignmentService
  const readContext = service.readProjectContext
  const controller = new AbortController()
  let geometrySignal
  let geometryReads = 0
  service.readProjectContext = async () => ({
    projectId: 'project',
    roadSections: [{ roadSectionId: 'road', currentVersionId: 'version' }],
  })
  service.readConfirmedGeometry = async (_project, _road, _version, signal) => {
    geometryReads++
    geometrySignal = signal
    await new Promise(setImmediate)
    return { projectId: 'project', roadSectionId: 'road', routeVersionId: 'version', metadataStatus: 'COMPLETE', engineeringSrid: 32648, lengthMeters: 1000, geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] } }
  }
  try {
    const result = surveyPlanningService.routes({ projectId: 'project' }, undefined, controller.signal)
    await Promise.resolve()
    controller.abort()
    await assert.rejects(result, { name: 'AbortError' })
    assert.equal(geometryReads, 1)
    assert.equal(geometrySignal, controller.signal)
  } finally {
    service.readProjectContext = readContext
    delete service.readConfirmedGeometry
  }
})
