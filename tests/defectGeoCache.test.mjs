import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { QueryClient } from '@tanstack/react-query'
import { transform } from 'esbuild'

async function loadService(name, bindings) {
  const source = await readFile(new URL(`../src/api/services/${name}.ts`, import.meta.url), 'utf8')
  const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', ...Object.keys(bindings), code)(module, ...Object.values(bindings))
  return module.exports
}

function geometry(project, route, set, longitude = 105) {
  return {
    projectId: project,
    route: { projectId: project, routeVersionId: route, engineeringSrid: 32648 },
    segmentSet: { id: set, routeVersionId: route, status: 'PUBLISHED', segments: [
      { id: 'segment', sequence: 1, wgs84Geometry: { coordinates: [[longitude, 10], [longitude + 1, 10]] } },
    ] },
  }
}

async function setup(t, get) {
  const state = { authEpoch: 1, isAuthenticated: true, user: { id: 'pm', role: 'PROJECT_MANAGER' } }
  const webQueryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
  t.after(() => webQueryClient.clear())
  const apiClient = { get }
  const { triageGeometryService } = await loadService('triageGeometryService', { apiClient })
  const { fetchProjectGeo } = await loadService('defectGeoService', {
    apiClient, webQueryClient, useAuthStore: { getState: () => state }, triageGeometryService,
    alignmentService: { readProjectContext: async id => (await get(`/projects/${id}/work-package`)).data },
  })
  return { read: fetchProjectGeo, state, webQueryClient }
}

test('pinned geometry is shared while pending and warm, but a late PM response cannot enter the next session', async t => {
  const receipts = []
  const { read, state } = await setup(t, () => new Promise(resolve => receipts.push(resolve)))
  const obsolete = read('p', 'v', 'set')
  state.authEpoch++
  state.user = { id: 'sup', role: 'SUPERVISOR' }
  const current = read('p', 'v', 'set')
  const otherViewer = read('p', 'v', 'set')
  assert.equal(receipts.length, 2)
  receipts[1]({ data: geometry('p', 'v', 'set', 106) })
  assert.deepEqual(await current, await otherViewer)
  const rejected = assert.rejects(obsolete)
  receipts[0]({ data: geometry('p', 'v', 'set', 105) })
  await rejected
  assert.deepEqual((await read('p', 'v', 'set')).corridor, [[106, 10], [107, 10]])
  assert.equal(receipts.length, 2)
  state.mustChangePassword = true
  await assert.rejects(read('p', 'v', 'set'))
  assert.equal(receipts.length, 2)
})

test('current publication reads all pages and shares the pinned package across entry points when sets are published', async t => {
  let published
  const packageReads = [], pages = []
  const { read } = await setup(t, async (path, config) => {
    if (path.endsWith('/work-package')) return { data: { projectId: 'p', roadSections: [{ roadSectionId: 'road', currentVersionId: 'v' }] } }
    if (path.endsWith('/segment-sets')) {
      const cursor = config?.params?.cursor
      pages.push(cursor ?? null)
      const items = cursor && published ? [{ id: published, routeVersionId: 'v', status: 'PUBLISHED' }] : []
      return { data: { items, nextCursor: cursor ? null : 'page2' } }
    }
    const set = config.params.segmentSetId
    packageReads.push(set)
    return { data: geometry('p', 'v', set, set === 'first' ? 105 : 106) }
  })
  assert.equal(await read('p', 'v'), null)
  published = 'first'
  const [implicit, explicit] = await Promise.all([read('p', 'v'), read('p', 'v', published)])
  assert.deepEqual(implicit?.corridor, [[105, 10], [106, 10]])
  assert.deepEqual(implicit, explicit)
  published = 'second'
  assert.deepEqual((await read('p', 'v')).corridor, [[106, 10], [107, 10]])
  assert.deepEqual(packageReads, ['first', 'second'])
  assert.deepEqual(pages, [null, 'page2', null, 'page2', null, 'page2'])
})

test('wrong-project and wrong-version packages and pinned HTTP failures remain errors', async t => {
  const result = geometry('p', 'v', 'set')
  let response = () => ({ data: result })
  const { read } = await setup(t, () => response())
  for (const data of [
    { ...result, projectId: 'other' },
    { ...result, route: { ...result.route, projectId: 'other' } },
    { ...result, route: { ...result.route, routeVersionId: 'older' } },
    { ...result, segmentSet: { ...result.segmentSet, routeVersionId: 'older' } },
    { ...result, segmentSet: { ...result.segmentSet, id: 'other' } },
    { ...result, segmentSet: { ...result.segmentSet, status: 'DRAFT' } },
  ]) {
    response = () => ({ data })
    await assert.rejects(read('p', 'v', 'set'))
  }
  for (const [status, code] of [[400, 'validation_error'], [403, 'access_forbidden'], [404, 'project_not_found'], [404, 'segment_set_not_found']]) {
    const error = Object.assign(new Error(code), { response: { status, data: { code } } })
    response = () => { throw error }
    await assert.rejects(read('p', 'v', 'set'), e => e === error)
  }
  response = () => ({ data: result })
  assert.deepEqual((await read('p', 'v', 'set')).segments.segment.mid, [105.5, 10])
})

test('concurrent pinned and discovered GIS reads issue one package GET, warm reopen issues zero', async t => {
  let packages = 0
  const { read } = await setup(t, async (path) => {
    if (path.endsWith('/work-package')) return { data: { projectId: 'p', roadSections: [{ roadSectionId: 'road', currentVersionId: 'v' }] } }
    if (path.endsWith('/segment-sets')) return { data: { items: [{ id: 'set', routeVersionId: 'v', status: 'PUBLISHED' }], nextCursor: null } }
    packages++
    return { data: geometry('p', 'v', 'set') }
  })
  const [pinned, discovered] = await Promise.all([read('p', 'v', 'set'), read('p', 'v')])
  assert.deepEqual(pinned, discovered)
  assert.equal(packages, 1)
  assert.deepEqual(await read('p', 'v', 'set'), pinned)
  assert.equal(packages, 1)
})
