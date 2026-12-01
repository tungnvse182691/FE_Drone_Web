import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
const concurrency = await readFile(new URL('../src/utils/mapConcurrent.ts', import.meta.url), 'utf8')
const { code: concurrencyCode } = await transform(concurrency, { loader: 'ts', format: 'esm' })
const { mapConcurrent } = await import('data:text/javascript;base64,' + Buffer.from(concurrencyCode).toString('base64'))

const requests = []
globalThis.proposalReadDependencies = {
  mapConcurrent,
  useAuthStore: { getState: () => ({ authEpoch: 1 }) },
  projectService: { fetchProjectMembers: async () => [{ userId: 'pm', displayName: 'Người lập' }] },
  repairWorkflowService: {
    packages: async () => [{ id: 'package', defectId: 'defect' }],
    coverage: async () => ({ scopes: [{ obligationId: 'obligation', from: 10, to: 20, offsetFrom: 0, offsetTo: 1 }] }),
    items: async () => [{ id: 'item', obligationId: 'obligation', mode: 'Normal', state: 'AwaitingApproval' }],
  },
  apiClient: {
    async get(path) {
      requests.push(path)
      return { data: path.includes('/items/') ? { plannedQuantity: 20, plannedUnit: 'm2' } : { name: 'Gói thật', createdBy: 'pm' } }
    },
  },
}
const source = await readFile(new URL('../src/api/services/proposalReadModel.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'esm' })
const bindings = 'const { mapConcurrent, useAuthStore, projectService, repairWorkflowService, apiClient } = globalThis.proposalReadDependencies\n'
const { readProposalPackages } = await import('data:text/javascript;base64,' + Buffer.from(bindings + code).toString('base64'))

test('proposal catalog reads the package name and preserves state and scope without fetching item plan detail', async () => {
  const [row] = await readProposalPackages([{ id: 'project', name: 'Dự án' }], undefined, true)
  assert.equal(row.view.title, 'Gói thật')
  assert.equal(row.view.created_by_name, 'Người lập')
  assert.equal(row.view.status, 'SUBMITTED')
  assert.equal(row.view.chainage_display, '10–20 m · lệch 0–1 m')
  assert.deepEqual(requests, ['/projects/project/repair-packages/package/planning'])
})

test('the existing package detail reader retains planned quantities', async () => {
  requests.length = 0
  const [row] = await readProposalPackages([{ id: 'project', name: 'Dự án' }], undefined, false, 'package')
  assert.equal(row.view.technical_scope, 'Dự kiến 20 m2')
  assert.ok(requests.includes('/projects/project/repair-packages/package/items/item/planning'))
})
