import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/personnelService.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'cjs' })
const reject = (status, code) => Object.assign(new Error(code), { response: { status, data: { code } } })

function setup(send, readback = members => [...members.values()]) {
  const module = { exports: {} }
  const journal = new Map(), members = new Map(), writes = []
  const auth = { authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }
  const deps = {
    '../client': { apiClient: {
      async post(path, { userId }, config) {
        assert.equal(path, '/projects/project/members')
        const key = config.headers['Idempotency-Key']
        assert.match(key, /^[0-9a-f-]{36}$/i)
        writes.push({ userId, key })
        await send(userId)
        const member = { userId, membershipId: userId, role: 'CREW', status: 'ACTIVE' }
        members.set(userId, member)
        return { data: member }
      },
    } },
    '../../types/enums': { RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER' } },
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

test('batch continues after a definite conflict and retries only the unsuccessful selection', async () => {
  let rejected = true
  const { service, writes } = setup(id => { if (id === 'b' && rejected) throw reject(409, 'duplicate_request') })
  const first = await service.addProjectMembers('project', ['a', 'b', 'c', 'a'])
  assert.deepEqual([...first.added], ['a', 'c'])
  assert.deepEqual(Array.from(first.failed, failure => failure.userId), ['b'])
  assert.equal(first.pending, null)
  assert.equal(first.unsent, 0)
  rejected = false
  const retry = await service.addProjectMembers('project', first.failed.map(failure => failure.userId))
  assert.deepEqual([...retry.added], ['b'])
  assert.deepEqual(writes.map(write => write.userId), ['a', 'b', 'c', 'b'])
})

test('after an uncertain write, retry reuses its key before sending any other person', async () => {
  let uncertain = true
  const { service, writes } = setup(id => { if (id === 'b' && uncertain) throw reject(503, 'unavailable') })
  const first = await service.addProjectMembers('project', ['a', 'b', 'c'])
  assert.deepEqual([...first.added], ['a'])
  assert.equal(first.failed.length, 0)
  assert.equal(first.pending.userId, 'b')
  assert.equal(first.unsent, 1)
  uncertain = false
  const retry = await service.addProjectMembers('project', ['c'])
  assert.deepEqual([...retry.added], ['b', 'c'])
  assert.deepEqual(writes.map(write => write.userId), ['a', 'b', 'b', 'c'])
  assert.equal(writes[1].key, writes[2].key)
})

test('retry of a received command performs readback without sending another POST', async () => {
  let readable = false
  const { service, writes } = setup(() => {}, members => readable ? [...members.values()] : [])
  const first = await service.addProjectMembers('project', ['a'])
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
  const first = await service.addProjectMembers('project', ['a', 'b', 'c'])
  assert.equal(first.pending.userId, 'b')
  const retry = await service.addProjectMembers('project', ['b', 'c'])
  assert.deepEqual(Array.from(retry.failed, failure => failure.userId), ['b'])
  assert.deepEqual([...retry.added], ['c'])
  assert.equal(retry.pending, null)
  assert.equal(service.pendingProjectMember('project'), null)
  assert.deepEqual(writes.map(write => write.userId), ['a', 'b', 'b', 'c'])
  assert.equal(writes[1].key, writes[2].key)
})

test('navigation during a write stops subsequent writes', async () => {
  const controller = new AbortController()
  const { service, writes } = setup(() => { controller.abort() })
  await service.addProjectMembers('project', ['a', 'b'], controller.signal)
  assert.deepEqual(writes.map(write => write.userId), ['a'])
})
