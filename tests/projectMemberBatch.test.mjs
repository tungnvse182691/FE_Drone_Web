import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/personnelService.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'cjs' })
const reject = (status, code) => Object.assign(new Error(code), { response: { status, data: { code } } })
const selection = (...ids) => ids.map(userId => ({ userId, role: 'CREW' }))

function setup(send, readback = members => [...members.values()]) {
  const module = { exports: {} }
  const journal = new Map(), members = new Map(), writes = []
  const auth = { authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }
  const deps = {
    '../client': { apiClient: {
      async post(path, { userId }, config) {
        const sup = auth.user.role === 'SUPERVISOR'
        assert.equal(path, sup ? '/projects/project/supervisor-members' : '/projects/project/members')
        const key = config.headers['Idempotency-Key']
        assert.match(key, /^[0-9a-f-]{36}$/i)
        writes.push({ userId, key })
        await send(userId)
        const member = { userId, membershipId: userId, role: sup ? 'SUPERVISOR' : 'CREW', status: 'ACTIVE', validFrom: '2020-01-01' }
        members.set(userId, member)
        return { data: member, status: 201 }
      },
    } },
    '../../types/enums': { RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER', SUPERVISOR: 'SUPERVISOR' } },
    './projectService': { projectService: { fetchProjectMembers: async () => readback(members) } },
    './userDirectory': {},
    '../../store/authStore': { useAuthStore: { getState: () => auth } },
  }
  runInNewContext(code, { module, require: name => deps[name], crypto, sessionStorage: {
    getItem: key => journal.get(key),
    setItem: (key, value) => journal.set(key, value),
    removeItem: key => journal.delete(key),
  } })
  return { service: module.exports.personnelService, writes, auth }
}

test('only SUP syncs missing active supervisors once, including self, preserving historical removals', async () => {
  const { service, writes, auth } = setup(() => {}, members => [
    { userId: 'old', status: 'REVOKED' }, ...members.values(),
  ])
  service.fetchStaffDirectory = async () => ['self', 'other', 'other', 'old', 'off', 'crew'].map(userId => ({
    userId, role: userId === 'crew' ? 'CREW' : 'SUPERVISOR', status: userId === 'off' ? 'INACTIVE' : 'ACTIVE',
  }))
  assert.equal(await service.syncProjectSupervisors('project'), false)
  auth.user = { id: 'self', role: 'SUPERVISOR' }
  const first = service.syncProjectSupervisors('project')
  assert.equal(service.syncProjectSupervisors('project'), first)
  assert.equal(await first, true)
  assert.equal(await service.syncProjectSupervisors('project'), false)
  assert.deepEqual(writes.map(w => w.userId), ['self', 'other'])
})

test('SUP retries ambiguous writes with the same key and checks conflicts against membership', async () => {
  const { service, writes, auth } = setup(() => { throw writes.length === 1 ? new Error('timeout') : reject(409, 'conflict') })
  auth.user = { id: 'self', role: 'SUPERVISOR' }
  service.fetchStaffDirectory = async () => [{ userId: 'self', role: 'SUPERVISOR', status: 'ACTIVE' }]
  await assert.rejects(service.syncProjectSupervisors('project'), /timeout/)
  await assert.rejects(service.syncProjectSupervisors('project'), /Chưa xác nhận/)
  assert.equal(writes[0].key, writes[1].key)
})

test('batch continues after a definite conflict and retries only the unsuccessful selection', async () => {
  let rejected = true
  const { service, writes } = setup(id => { if (id === 'b' && rejected) throw reject(409, 'duplicate_request') })
  const first = await service.addProjectMembers('project', selection('a', 'b', 'c', 'a'))
  assert.deepEqual([...first.added], ['a', 'c'])
  assert.deepEqual(Array.from(first.failed, failure => failure.userId), ['b'])
  assert.equal(first.pending, null)
  assert.equal(first.unsent, 0)
  rejected = false
  const retry = await service.addProjectMembers('project', selection(...first.failed.map(failure => failure.userId)))
  assert.deepEqual([...retry.added], ['b'])
  assert.deepEqual(writes.map(write => write.userId), ['a', 'b', 'c', 'b'])
})

test('after an uncertain write, retry reuses its key before sending any other person', async () => {
  let uncertain = true
  const { service, writes } = setup(id => { if (id === 'b' && uncertain) throw reject(503, 'unavailable') })
  const first = await service.addProjectMembers('project', selection('a', 'b', 'c'))
  assert.deepEqual([...first.added], ['a'])
  assert.equal(first.failed.length, 0)
  assert.equal(first.pending.userId, 'b')
  assert.equal(first.unsent, 1)
  uncertain = false
  const retry = await service.addProjectMembers('project', selection('c'))
  assert.deepEqual([...retry.added], ['b', 'c'])
  assert.deepEqual(writes.map(write => write.userId), ['a', 'b', 'b', 'c'])
  assert.equal(writes[1].key, writes[2].key)
})

test('retry of a received command performs readback without sending another POST', async () => {
  let readable = false
  const { service, writes } = setup(() => {}, members => readable ? [...members.values()] : [])
  const first = await service.addProjectMembers('project', selection('a'))
  assert.equal(first.pending.userId, 'a')
  readable = true
  const retry = await service.addProjectMembers('project', [])
  assert.deepEqual([...retry.added], ['a'])
  assert.deepEqual(writes.map(write => write.userId), ['a'])
})

test('an active member found after a replay conflict does not block the rest of the batch', async () => {
  let attempts = 0
  const { service, writes } = setup(id => {
    if (id === 'b') {
      attempts++
      throw attempts === 1 ? reject(503, 'unavailable') : reject(409, 'duplicate_request')
    }
  }, members => [...members.values(), { userId: 'b', role: 'CREW', status: 'ACTIVE' }])
  const first = await service.addProjectMembers('project', selection('a', 'b', 'c'))
  assert.equal(first.pending.userId, 'b')
  const retry = await service.addProjectMembers('project', selection('c'))
  assert.equal(retry.failed.length, 0)
  assert.deepEqual([...retry.added], ['b', 'c'])
  assert.equal(retry.pending, null)
  assert.equal(service.pendingProjectMember('project'), null)
  assert.deepEqual(writes.map(write => write.userId), ['a', 'b', 'b', 'c'])
  assert.equal(writes[1].key, writes[2].key)
})

test('a replay conflict with a different active role retains the original command', async () => {
  let attempts = 0
  const { service, writes } = setup(() => {
    throw ++attempts === 1 ? reject(503, 'unavailable') : reject(409, 'duplicate_request')
  }, () => [{ userId: 'a', status: 'ACTIVE', role: 'OPERATOR' }])
  await service.addProjectMembers('project', selection('a'))
  const retry = await service.addProjectMembers('project', selection('b'))
  assert.equal(retry.added.length, 0)
  assert.equal(retry.pending.userId, 'a')
  assert.equal(retry.unsent, 1)
  assert.equal(service.pendingProjectMember('project').role, 'CREW')
  assert.deepEqual(writes.map(write => write.userId), ['a', 'a'])
  assert.equal(writes[0].key, writes[1].key)
})

test('navigation during a write stops subsequent writes', async () => {
  const controller = new AbortController()
  const { service, writes } = setup(() => { controller.abort() })
  await service.addProjectMembers('project', selection('a', 'b'), controller.signal)
  assert.deepEqual(writes.map(write => write.userId), ['a'])
})
