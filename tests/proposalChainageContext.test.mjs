import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
const src = await readFile(new URL('../src/pages/(pm)/repair-proposals/proposalChainageContext.ts', import.meta.url), 'utf8')
const { code } = await transform(src.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'cjs' })
function setup(patch = {}) {
  const calls = []
  const defect = { id: 'd', projectId: 'p', roadSectionVersionId: 'v', segmentId: 's' }
  const road = { roadSectionId: 'r', currentVersionId: 'v', name: 'Route' }
  const geometry = { projectId: 'p', roadSectionId: 'r', routeVersionId: 'v', isCurrent: true }
  const segment = { id: 's', sequence: 2, startStationMeters: 1100, endStationMeters: 1200 }
  const set = { id: 'set', routeVersionId: 'v', status: 'PUBLISHED', segments: [segment] }
  const values = { defect, roads: [road], geometry, sets: [set], set, ...patch }
  const read = (name, data) => async (...args) => { calls.push({ name, args }); return data }
  const module = { exports: {} }
  const apiClient = { get: read('defect', { data: values.defect }) }
  const alignmentService = { readProjectContext: read('context', { roadSections: values.roads }), readConfirmedGeometry: read('geometry', values.geometry) }
  const segmentSetService = { list: read('sets', values.sets), read: read('set', { data: values.set }) }
  // Use the actual published-set selector, not a permissive test replacement.
  return { calls, values, module, apiClient, alignmentService, segmentSetService }
}
const segmentSource = await readFile(new URL('../src/api/services/segmentSetService.ts', import.meta.url), 'utf8')
const segmentModule = { exports: {} }
new Function('module', (await transform(segmentSource.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'cjs' })).code)(segmentModule)
function load(patch) {
  const s = setup(patch)
  new Function('module', 'apiClient', 'alignmentService', 'segmentSetService', 'publishedSetForRoute', code)(s.module, s.apiClient, s.alignmentService, s.segmentSetService, segmentModule.exports.publishedSetForRoute)
  return { ...s, read: s.module.exports.readProposalMapContext }
}
test('map context resolves current Defect route and containing segment by ID, propagating cancellation', async () => {
  const s = load(), signal = new AbortController().signal
  const value = await s.read('p', 'd', 'set', signal)
  assert.equal(value.road.name, 'Route')
  assert.deepEqual(value.containing, s.values.set.segments[0])
  assert(s.calls.every(c => c.name === 'defect' ? c.args[1].signal === signal : c.args.at(-1) === signal))
  assert(s.calls.every(c => !/write|publish|preview/.test(c.name)))
})
test('foreign defect never starts geometry or segment reads', async () => {
  const s = load({ defect: { id: 'd', projectId: 'other' } })
  await assert.rejects(s.read('p', 'd', '', new AbortController().signal), /phạm vi/)
  assert.deepEqual(s.calls.map(c => c.name), ['defect', 'context'])
})
test('missing or ambiguous current route fails closed', async () => {
  for (const roads of [[], [{ roadSectionId: 'a', currentVersionId: 'v' }, { roadSectionId: 'b', currentVersionId: 'v' }]]) {
    const s = load({ roads }); await assert.rejects(s.read('p', 'd', '', new AbortController().signal), /duy nhất/)
    assert.equal(s.calls.length, 2)
  }
})
test('foreign or historical geometry cannot be used', async () => {
  for (const geometry of [{ projectId: 'other' }, { projectId: 'p', roadSectionId: 'r', routeVersionId: 'v', isCurrent: false }]) {
    const s = load({ geometry }); await assert.rejects(s.read('p', 'd', '', new AbortController().signal), /phiên bản/)
  }
})
test('unpublished selected set and changed publication are rejected', async () => {
  const s = load(); await assert.rejects(s.read('p', 'd', 'other', new AbortController().signal), /chưa công bố/)
  const changed = load({ set: { status: 'SUPERSEDED', segments: [] } })
  await assert.rejects(changed.read('p', 'd', 'set', new AbortController().signal), /thay đổi trạng thái/)
})
test('no published segmentation or missing segment relation remains unknown, never inferred from GPS', async () => {
  const s = load({ sets: [] }); const result = await s.read('p', 'd', '', new AbortController().signal)
  assert.deepEqual(result.segments, []); assert.equal(result.containing, undefined)
  assert(!s.calls.some(c => c.name === 'set'))
})
