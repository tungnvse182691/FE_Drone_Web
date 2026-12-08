import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/fieldTaskActions.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'cjs' })

test('location-impact decision blocks Supervisors and stops on a role or session change before posting', async () => {
  for (const scenario of ['supervisor', 'detail', 'transport', 'unchanged']) {
    const module = { exports: {} }
    let actor = { authEpoch: 1, user: { id: 'actor', role: scenario === 'supervisor' ? 'SUPERVISOR' : 'PROJECT_MANAGER' } }
    const changeSession = () => { actor = { ...actor, authEpoch: 2 } }
    let reads = 0
    const writes = []
    const apiClient = { post: async (path, body, config) => {
      if (scenario === 'transport') changeSession()
      writes.push([path, config.transformRequest[0](body), config.headers['If-Match']])
      return { data: { id: 'receipt' } }
    } }
    const readService = { detail: async () => {
      reads++
      if (scenario === 'detail') changeSession()
      return { version: 'AQAAAAAAAAA=' }
    } }
    new Function('module', 'useAuthStore', 'apiClient', 'fieldTaskReadService', code)(
      module, { getState: () => actor }, apiClient, readService,
    )
    const result = module.exports.fieldTaskActions.locationImpact('project', 'task', {
      impactId: 'impact', action: 'VERIFY', reason: ' Căn cứ ',
    })
    if (scenario === 'unchanged') {
      assert.deepEqual(await result, { id: 'receipt' })
      assert.deepEqual(writes, [[
        '/projects/project/field-inspection-tasks/task/location-impact-decisions',
        JSON.stringify({ impactId: 'impact', action: 'VERIFY', reason: 'Căn cứ' }),
        '"AQAAAAAAAAA="',
      ]])
    } else {
      await assert.rejects(result, scenario === 'supervisor' ? /không có quyền/ : /Phiên làm việc đã thay đổi/)
      assert.equal(writes.length, 0)
    }
    assert.equal(reads, scenario === 'supervisor' ? 0 : 1)
  }
})