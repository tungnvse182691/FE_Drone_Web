import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/personnelDetailRead.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'cjs' })

test('personnel detail supplies verified history for the selected user across pages', async () => {
  const user = { id: 'supervisor', role: 'SUPERVISOR' }
  const current = { userId: 'crew', membershipId: 'current', role: 'CREW', status: 'ACTIVE', validFrom: '2026-01-01', validTo: null }
  const ended = { ...current, membershipId: 'ended', status: 'ENDED', validFrom: '2025-01-01', validTo: '2025-12-31' }
  const other = { ...current, userId: 'other', membershipId: 'other' }
  const reads = []
  let invalidDay = false
  const dependencies = {
    '../../utils/mapConcurrent': { mapConcurrent: async (items, _limit, fn) => Promise.all(items.map(fn)) },
    '../client': { apiClient: { get: async (path, { params }) => {
      reads.push([path, params.includeHistory, params.cursor])
      const data = params.cursor
        ? { items: [ended], asOf: invalidDay ? '2026-12-05' : '2026-12-06' }
        : { items: [current, other], asOf: '2026-12-06', nextCursor: 'second' }
      return { data }
    } } },
    '../../store/authStore': { useAuthStore: { getState: () => ({ user, authEpoch: 1 }) } },
    '../../types/enums': { RoleCode: { SUPERVISOR: 'SUPERVISOR', REPAIR_CREW: 'REPAIR_CREW' } },
    './personnelScreen': {
      personnelSnapshot: async () => ({ account: { id: 'crew', role: 'REPAIR_CREW' } }),
      readPersonnelProjects: async () => [{ id: 'project', name: 'Tuyến' }],
    },
  }
  const module = { exports: {} }
  new Function('module', 'require', code)(module, name => dependencies[name])
  const { readPersonnelDetail } = module.exports
  const detail = await readPersonnelDetail('crew')
  assert.deepEqual(detail.assignments.map(row => row.membershipId), ['current'])
  assert.deepEqual(detail.membershipHistory, [current, ended].map(row => ({ ...row, projectId: 'project', projectName: 'Tuyến' })))
  assert.deepEqual(reads, [['/projects/project/members', true, undefined], ['/projects/project/members', true, 'second']])

  invalidDay = true
  const incomplete = await readPersonnelDetail('crew')
  assert.equal(incomplete.membershipHistory, undefined)
  assert.match(incomplete.assignmentError, /Chưa tải đầy đủ phân công/)
})
