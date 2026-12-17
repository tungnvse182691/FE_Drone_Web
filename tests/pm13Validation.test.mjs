import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/pm13ValidationService.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'cjs' })

function service(get) {
  const module = { exports: {} }
  new Function('module', 'require', code)(module, path => {
    assert.equal(path, '../client')
    return { apiClient: { get } }
  })
  return module.exports
}

const projectId = '00000000-0000-4000-8000-000000000001'
const runId = '00000000-0000-4000-8000-000000000002'
const run = { runId, modelVersionId: 'model', datasetSplitId: 'split', status: 'COMPLETED', measurementType: 'DEPRESSION_DEPTH', unit: 'cm' }
const pair = {
  groundTruthId: 'field-a', derivedMeasurementId: 'ai-a', sampleId: 'M-01',
  roadSectionVersionId: 'section-version', measurementType: 'DEPRESSION_DEPTH', unit: ' m ', derivedUnit: 'mm',
}
const start = { runOffset: 0, pairOffset: 0 }
const page = { runs: [run], pairs: [pair], nextRunOffset: null, nextPairOffset: null }

test('lists project validation with explicit offsets and follows each continuation independently', async () => {
  const calls = []
  const responses = [
    { ...page, nextRunOffset: 1, nextPairOffset: 1 },
    { ...page, runs: [{ ...run, runId: 'second-run' }], nextPairOffset: 1, nextRunOffset: 2 },
    { ...page, pairs: [{ ...pair, derivedMeasurementId: 'second-derived' }] },
  ]
  const { pm13ValidationService, nextValidationOffsets } = service(async (path, options) => {
    calls.push([path, options])
    return { data: responses.shift() }
  })
  const signal = new AbortController().signal
  const first = await pm13ValidationService.list(projectId, start, signal, 1)
  const byPair = nextValidationOffsets(start, 'pairs', first.nextPairOffset)
  const byRun = nextValidationOffsets(start, 'runs', first.nextRunOffset)
  const runPage = await pm13ValidationService.list(projectId, byRun, signal, 1)
  await pm13ValidationService.list(projectId, { ...byPair, runOffset: byRun.runOffset }, signal, 1)
  assert.deepEqual(calls, [
    ['/projects/' + projectId + '/validation-runs', { params: { limit: 1, runOffset: 0, pairOffset: 0 }, signal }],
    ['/projects/' + projectId + '/validation-runs', { params: { limit: 1, runOffset: 1, pairOffset: 0 }, signal }],
    ['/projects/' + projectId + '/validation-runs', { params: { limit: 1, runOffset: 1, pairOffset: 1 }, signal }],
  ])
  assert.equal(runPage.runs[0].runId, 'second-run')
  assert.equal(nextValidationOffsets(byRun, 'runs', null), null)
})

test('preserves exact identifiers and units for pairs sharing a sample', async () => {
  const second = { ...pair, derivedMeasurementId: 'ai-b', unit: 'cm', derivedUnit: 'm' }
  const { pm13ValidationService, validationPairKey } = service(async () => ({ data: { ...page, pairs: [pair, second] } }))
  const result = await pm13ValidationService.list(projectId, start)
  assert.deepEqual(result.pairs, [pair, second])
  assert.notEqual(validationPairKey(result.pairs[0]), validationPairKey(result.pairs[1]))
  assert.equal(validationPairKey(result.pairs[1]), 'field-a/ai-b')
})

test('enforces bounds and distinguishes empty pages from malformed responses', async () => {
  let response = { ...page, runs: [], pairs: [] }
  let requests = 0
  const { pm13ValidationService } = service(async () => {
    requests += 1
    return { data: response }
  })
  for (const [offsets, limit] of [[start, 0], [start, 101], [start, 1.5], [{ ...start, pairOffset: -1 }, 25],
    [{ ...start, runOffset: 2_147_483_647 }, 25]]) {
    await assert.rejects(pm13ValidationService.list(projectId, offsets, undefined, limit), /không hợp lệ/)
  }
  assert.equal(requests, 0)
  assert.deepEqual(await pm13ValidationService.list(projectId, start, undefined, 100), response)
  for (const bad of [{ ...page, nextPairOffset: undefined }, { ...page, nextRunOffset: 0 },
    { ...page, pairs: [{ ...pair, derivedUnit: null }] }]) {
    response = bad
    await assert.rejects(pm13ValidationService.list(projectId, start), /sai cấu trúc/)
  }
})

test('loads run detail by runId and preserves nullable metrics, zero counts and returned unit', async () => {
  const signal = new AbortController().signal
  let result = { id: runId, usedCount: 0, excludedCount: 0, bias: null, mae: null, rmse: null, unit: 'cm', exclusionReasons: [] }
  const { pm13ValidationService } = service(async (path, options) => {
    assert.equal(path, '/validation-runs/' + runId)
    assert.equal(options.signal, signal)
    return { data: result }
  })
  assert.deepEqual(await pm13ValidationService.detail(runId, signal), result)
  result = { ...result, id: 'another-run' }
  await assert.rejects(pm13ValidationService.detail(runId, signal), /không khớp/)
})

test('preserves 400, 401 and 403 transport errors without returning empty data', async () => {
  for (const status of [400, 401, 403]) {
    const error = Object.assign(new Error('HTTP error'), { response: { status } })
    const { pm13ValidationService } = service(async () => { throw error })
    await assert.rejects(pm13ValidationService.list(projectId, start), candidate => candidate === error)
  }
})
