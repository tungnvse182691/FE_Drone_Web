import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { transformSync } from 'esbuild'

const rule = { policyRevisionId: 'published', routeVersionId: 'route', segmentId: 'segment',
  fromMeters: 11, toMeters: 17, offsetFromMeters: -1, offsetToMeters: 2 }
const set = { projectId: 'project', id: 'set', version: 'v1', rules: [rule],
  effectiveFrom: '2026-12-01T00:00:00Z', effectiveTo: '2026-12-25T00:00:00Z' }
const asOf = '2026-12-22T00:00:00Z'
function load(get) {
  const { code } = transformSync(readFileSync('src/api/services/fieldPolicyR2.ts','utf8'), { loader: 'ts', format: 'cjs' })
  const mod = { exports: {} }
  const deps = { '../client': { apiClient: { get } }, './fastTrackService': { fastTrackService: {
    getPolicyRevision: async () => ({ id: 'published', state: 'PUBLISHED', defectTypeCode: 'type' }),
  } } }
  new Function('module','require',code)(mod, name => deps[name])
  return mod.exports
}
test('policy set uses server time, half-open intervals and revocation priority', () => {
  const { setState } = load()
  assert.equal(setState(set,set.effectiveFrom),'ACTIVE')
  assert.equal(setState(set,set.effectiveTo),'EXPIRED')
  assert.equal(setState(set,'2026-11-30T23:59:59Z'),'SCHEDULED')
  assert.equal(setState({ ...set, revokedAt: asOf },set.effectiveTo),'REVOKED')
})
test('policy pages retain cursor and search, deduplicate and reject cursor loops', async () => {
  const seen = []
  const { policySets } = load(async (_, { params }) => {
    seen.push(params)
    return { data: { asOf, items: [set], nextAfterId: params.afterId ? null : 'cursor' } }
  })
  assert.equal((await policySets('project','ACTIVE','  đường  ')).length,1)
  assert.equal(seen[1].afterId,'cursor')
  assert.equal(seen[1].search,'đường')
  await assert.rejects(load(async () => ({ data: { asOf, items: [], nextAfterId: 'x' } })).policySets('project','',''), /lặp/)
})
test('measure only has no policy lookup and conditional requires explicit selection', async () => {
  const { assignmentScope } = load()
  assert.equal((await assignmentScope('project',{ measurementExecutionMode: 'MEASURE_ONLY' }))(),'{}')
  await assert.rejects(assignmentScope('project',{ measurementExecutionMode: 'POLICY_CONDITIONAL_REPAIR' }), /Chọn bộ/)
  await assert.rejects(assignmentScope('project',{ measurementExecutionMode: 'MEASURE_ONLY', policySetRevisionId: 'set' }), /Chỉ đo/)
})
test('conditional scope is encoded once and matched separately by segment, type and station', async () => {
  const mode = { measurementExecutionMode: 'POLICY_CONDITIONAL_REPAIR', policySetRevisionId: 'set' }
  const resolve = async row => load(async path => ({ data: path.endsWith('/set') ? row : { items: [row], asOf } })).assignmentScope('project', mode)
  const pins = { routeVersionId: 'route', segmentSetId: 'segments' }
  const segments = [{ id: 'segment', startStationMeters: 5, endStationMeters: 22 }]
  const encode = await resolve(set)
  const { policyRevisionId, ...geometry } = rule
  assert.deepEqual(JSON.parse(encode('road',pins,segments,13,'type')), { ...geometry, physicalRoadId: 'road', segmentSetId: 'segments' })
  assert.throws(() => encode('road',pins,segments,18,'type'))
  assert.throws(() => encode('road',pins,segments,12,'other'))
  assert.throws(() => encode('road',pins,[],13,'type'))
  const ambiguous = await resolve({ ...set,rules: [rule,rule] })
  assert.throws(() => ambiguous('road',pins,segments,13,'type'))
  await assert.rejects(resolve({ ...set, revokedAt: asOf }))
})
