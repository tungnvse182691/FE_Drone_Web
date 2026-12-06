import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const read = path => readFile(new URL(path, import.meta.url), 'utf8')
const helper = await read('../src/api/versionEtag.ts')
let response, requests
const apiClient = {
  get: async () => response,
  post: async (path, body, options) => { requests.push({ path, body, options }); return response },
}
const projectId = 'project'
const version = 'a'.repeat(64)
const tag = value => `"${value}"`
const view = value => ({
  version: value, scopes: [], segments: [], measurements: [], history: [],
  statistics: { projectId, segments: [], quantities: [], missingReasons: [] },
})
const signal = new AbortController().signal

for (const name of ['reportingMenuService', 'defectStatisticsService']) {
  const source = await read(`../src/api/services/${name}.ts`)
  const { code } = await transform(`${helper}\n${source.replace(/^import .+$/gm, '')}`, { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', 'apiClient', code)(module, apiClient)
  const service = module.exports[name]
  const get = () => name === 'reportingMenuService' ? service.statistics(projectId, {}, signal) : service.read(projectId)

  test(`${name} validates strong and weak statistics ETags against the hash version`, async () => {
    for (const etag of [tag(version), `W/${tag(version)}`]) {
      response = { data: view(version), headers: { etag } }
      assert.equal((await get()).version, version)
    }
    for (const [value, etag] of [
      [version, `W/${tag('b'.repeat(64))}`], ['invalid', tag('invalid')], [version, undefined],
      [version, version],
    ]) {
      response = { data: view(value), headers: { etag } }
      await assert.rejects(get(), /ETag/)
    }
  })

  test(`${name} sends a strong If-Match after a weak ETag read`, async () => {
    response = { data: view(version), headers: { etag: `W/${tag(version)}` } }
    requests = []
    const model = await get()
    const input = { scope: {}, sharedPartId: '00000000-0000-4000-8000-000000000001', segmentIds: ['segment'], measurementIds: [], reason: 'Đối chiếu' }
    if (name === 'reportingMenuService') await service.confirmStatistics(projectId, input, model.version, 'key')
    else await service.confirm(projectId, model, input)
    assert.equal(requests.length, 1)
    assert.equal(requests[0].options.headers['If-Match'], tag(version))
    assert.ok(requests[0].options.headers['Idempotency-Key'])
  })
}
