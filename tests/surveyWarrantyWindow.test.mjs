import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

async function load(path, dependencies) {
  const source = await readFile(new URL(`../src/${path}`, import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', 'require', code)(module, name => dependencies[name])
  return module.exports
}

test('survey form resolves its project deadline with a single scoped work-package read', async () => {
  const requests = []
  const user = { id: 'pm', role: 'PROJECT_MANAGER' }
  const state = { user, authEpoch: 1 }
  const auth = { useAuthStore: Object.assign(select => select(state), { getState: () => state }) }
  const dates = { warrantyId: 'warranty', scope: 'PROJECT', roadSectionId: null,
    handoverDate: '2026-10-01', warrantyStartDate: '2026-10-02', warrantyEndDate: '2027-10-02' }
  const context = { projectId: 'project', roadSections: [{ roadSectionId: 'road', currentVersionId: 'version' }], warranties: [dates] }
  const facts = await load('api/services/projectServerFacts.ts', {
    '../../utils/mapConcurrent': await load('utils/mapConcurrent.ts', {}),
    '../../utils/projectWarranty': await load('utils/projectWarranty.ts', {}),
    '../../store/authStore': auth,
    '../client': { apiClient: { get: async (path, { signal }) => {
      requests.push({ path, signal })
      if (path.endsWith('/work-package')) return { data: context }
      if (path.endsWith('/primary-project-manager')) return { data: { primaryProjectManager: null } }
      throw new Error(path)
    } } },
    './geometrySubmissionService': { geometrySubmissionService: { read: async () => { requests.push({ path: 'submission' }); return null } } },
  })
  async function readWindow() {
    let resolveWindow
    const result = new Promise(resolve => { resolveWindow = resolve })
    const { useWarrantyWindow } = await load('hooks/useWarrantyWindow.ts', {
      '../api/services/projectServerFacts': facts,
      '../store/authStore': auth,
      react: { useEffect: effect => effect(), useState: value => [value, state => resolveWindow(state.w)] },
    })
    assert.equal(useWarrantyWindow('project').status, 'loading')
    return result
  }
  assert.deepEqual(await readWindow(), { status: 'ready', startDate: dates.warrantyStartDate, endDate: dates.warrantyEndDate })
  assert.deepEqual(requests.map(row => row.path), ['/projects/project/work-package'])
  assert.ok(requests[0].signal instanceof AbortSignal)

  context.warranties = [dates, { ...dates, warrantyId: 'another-warranty' }]
  assert.match((await readWindow()).note, /Nhiều hồ sơ bảo hành/)
  context.warranties = [{ ...dates, scope: 'ROAD_SECTION', roadSectionId: 'road' }]
  assert.match((await readWindow()).note, /Chưa có hồ sơ bảo hành cấp dự án/)
  context.projectId = 'other-project'
  assert.match((await readWindow()).note, /sai projectId/)
})
