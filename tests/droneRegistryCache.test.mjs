import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { MutationObserver, QueryClient } from '@tanstack/query-core'

const source = await readFile(new URL('../src/pages/(sup)/DroneRegistry.tsx', import.meta.url), 'utf8')
const saveSource = source.match(/^  (?:async )?function save\([\s\S]*?^  \}/m)?.[0]
const { code } = await transform(saveSource, { loader: 'ts' })
const createSave = new Function('bindings', `const {
  busy, setFeedback, setSelection, useAuthStore, epoch, actorId, role, queryClient, listKey, detailOptions,
  droneRegistryService, droneError, droneErrorCode, logDroneError, readAgain, mutation
} = bindings; ${code}; return save`)

test('Drone readback replaces a stale detail and invalidates only its session list after leaving the page', async () => {
  const client = new QueryClient()
  const epoch = 3, actorId = 'supervisor', role = 'SUPERVISOR'
  const listKey = ['drone-registry', actorId, epoch, role]
  const detailOptions = id => ({ queryKey: ['drone-registry-detail', actorId, epoch, role, id] })
  const detailKey = detailOptions('drone-1').queryKey
  const otherList = ['drone-registry', 'other', epoch, role, 'ACTIVE']
  const result = { detail: { drone: { id: 'drone-1', status: 'RETIRED' }, etag: 'new' }, strongWriteEtag: true }
  try {
    client.setQueryData([...listKey, 'ACTIVE'], ['drone-1'])
    client.setQueryData(otherList, ['another drone'])
    const observer = new MutationObserver(client, { mutationFn: command => command() })
    const unsubscribe = observer.subscribe(() => {})
    let completed
    const save = createSave({
      busy: false, setFeedback() {}, setSelection() {}, epoch, actorId, role,
      useAuthStore: { getState: () => ({ authEpoch: epoch, isAuthenticated: true, user: { id: actorId, role } }) },
      queryClient: client, listKey, detailOptions,
      mutation: {
        mutate: (...args) => { completed = observer.mutate(...args) },
        mutateAsync: (...args) => observer.mutate(...args),
      },
    })
    const older = client.fetchQuery({ queryKey: detailKey, queryFn: ({ signal }) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    }) }).catch(error => error)
    const loadingList = [...listKey, 'RETIRED']
    let finishList
    const olderList = client.fetchQuery({ queryKey: loadingList, queryFn: () =>
      new Promise(resolve => { finishList = resolve }),
    }).catch(error => error)
    let confirm
    const pending = save(() => new Promise(resolve => { confirm = resolve }))
    await Promise.resolve()
    unsubscribe()
    confirm(result)
    await (pending ?? completed)
    finishList([])
    assert.deepEqual(client.getQueryData(detailKey), result.detail)
    assert.equal((await older).name, 'Error')
    assert.equal((await olderList).name, 'Error')
    assert.equal(client.getQueryData(loadingList), undefined)
    assert.equal(client.getQueryState([...listKey, 'ACTIVE']).isInvalidated, true)
    assert.equal(client.getQueryState(otherList).isInvalidated, false)
  } finally { client.clear() }
})
