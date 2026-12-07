import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

async function load(file, bindings) {
  const source = await readFile(new URL(`../src/api/services/${file}.ts`, import.meta.url), 'utf8')
  const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', ...Object.keys(bindings), code)(module, ...Object.values(bindings))
  return module.exports
}

const projectId = 'receiver'
const packageId = 'package'
const packagesPath = `/projects/${projectId}/repair-packages`
const itemsPath = `${packagesPath}/${packageId}/items`
const lifecyclePath = `/projects/${projectId}/lifecycle`
const responsibility = {
  currentProjectId: projectId, originProjectId: 'origin', packageId,
  obligationId: 'obligation', currentRepairItemId: 'item',
}
const item = { id: 'item', projectId: 'origin', obligationId: 'obligation', mode: 'Normal', state: 'Assigned', version: 'first-read' }

async function service(get) {
  const dependencies = {
    apiClient: { get },
    useAuthStore: { getState: () => ({ authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }) },
  }
  return load('repairWorkflowService', { ...dependencies, ...await load('workflowCollection', dependencies) })
}

test('transferred packages and items verify lifecycle without re-reading completed pages', async () => {
  for (const [method, path, foreign] of [
    ['packages', packagesPath, { id: packageId, projectId: 'origin', version: 'first-read' }],
    ['items', itemsPath, item],
  ]) {
    const calls = []
    const { repairWorkflowService: repair } = await service(async (url, config) => {
      const cursor = config.params?.cursor
      calls.push([url, cursor])
      if (url === lifecyclePath) return { data: { projectId, responsibilities: [responsibility] } }
      const local = { ...foreign, id: 'local', projectId }
      return { data: cursor ? { items: [foreign] } : { items: [local], nextCursor: 'next' } }
    })
    const rows = await repair[method](projectId, ...(method === 'items' ? [packageId] : []))
    assert.deepEqual(rows.map(row => row.id), ['local', foreign.id])
    assert.deepEqual(calls, [[path, undefined], [path, 'next'], [lifecyclePath, undefined]])
  }
})

test('transferred item without matching obligation is rejected before loading the next page', async () => {
  const calls = []
  const { repairWorkflowService: repair } = await service(async (url, config) => {
    calls.push(url)
    if (url === lifecyclePath) return { data: { projectId, responsibilities: [{ ...responsibility, obligationId: 'unrelated' }] } }
    assert.equal(config.params.cursor, undefined)
    return { data: { items: [item], nextCursor: 'next' } }
  })
  await assert.rejects(repair.items(projectId, packageId), /sai phạm vi/)
  assert.deepEqual(calls, [itemsPath, lifecyclePath])
})
