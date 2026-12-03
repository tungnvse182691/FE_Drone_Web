import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/surveyPlanningService.ts', import.meta.url), 'utf8')
const fixture = {
  apiClient: { async get(path) {
    assert.equal(path, '/survey-tasks/task')
    return { data, headers: { etag } }
  } },
  RoleCode: { PROJECT_MANAGER: 'PM', SUPERVISOR: 'SUPERVISOR' },
  useAuthStore: { getState: () => ({ isAuthenticated: true, authEpoch: 1, user: { id: 'actor', role: 'PM' } }) },
}
const data = {
  id: 'task', projectId: 'project', status: 'ACCEPTED', version: 'AAAAAAAADM4=', operatorId: 'pilot',
  scope: [{ routeVersionId: 'route', segmentSetId: 'set', segmentIds: ['segment'], targetBand: 'SURFACE' }],
}
globalThis.surveyDetailFixture = fixture
const imports = 'const { apiClient, RoleCode, useAuthStore } = globalThis.surveyDetailFixture\n'
const { code } = await transform(imports + source.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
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
