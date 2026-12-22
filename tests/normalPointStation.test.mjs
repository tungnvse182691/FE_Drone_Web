import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

function load(file, dependencies = {}) {
  const code = ts.transpileModule(readFileSync(new URL('../src/' + file, import.meta.url), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  const exports = {}
  new Function('require', 'exports', code)(name => dependencies[name], exports)
  return exports
}

const chainage = load('utils/proposalMapChainage.ts')
const instructions = load('utils/taskLocationInstructions.ts')
const sources = load('api/services/defectSourcesService.ts')
const { normalPointStation } = load('pages/(pm)/field-tasks/batchPointLocation.ts', {
  '@/api/services/alignmentService': { wgs84ToUtm48N: lng => ({ x: (lng - 105) * 100, y: 0 }) },
  '@/api/services/defectSourcesService': {
    ...sources,
    defectSourcesService: { page: async () => ({
      location: { status: 'UNAVAILABLE' },
      items: [{ sourceKind: 'AI_DETECTION', evidence: [{
        kind: 'AI_FRAME', gps: { source: 'DRONE_REFERENCE_TEST', latitude: 11, longitude: 105.75 },
      }] }],
    }) },
  },
  '@/api/services/projectExportService': { exportError: error => error.message },
  '@/utils/proposalMapChainage': chainage,
  '@/utils/taskLocationInstructions': instructions,
  '../drone-review/detectionLocation': load('pages/(pm)/drone-review/detectionLocation.ts'),
})
const geometry = {
  routeVersionId: 'route', isCurrent: true, metadataStatus: 'COMPLETE', lengthMeters: 100, engineeringSrid: 32648,
  metricCenterline: { type: 'LineString', coordinates: [[0, 0], [100, 0]] },
  chainageCalibration: { sourceReference: 'survey', controls: [
    { geometricOffsetMeters: 0, stationMeters: 1000 }, { geometricOffsetMeters: 100, stationMeters: 1200 },
  ] },
}
const task = { id: 'task', projectId: 'project', defectId: 'defect', routeVersionId: 'route', latestSubmissionId: 's', mode: 'MEASURE_ONLY' }
const defect = { id: 'defect', projectId: 'project' }
const submission = { id: 's', taskId: 'task' }
const locate = (fields, data = submission) => normalPointStation({ ...task, ...fields }, data, defect, geometry, new AbortController().signal)

test('NORMAL computes independent ranges from task GPS, confirmed offset and PM position with Drone evidence', async () => {
  const pm = instructions.serializeTaskLocation({ kind: 'measure', stationMeters: 1080, geometricOffsetMeters: 40, segmentSequence: 1 }, '')
  const measured = { ...submission, locationProof: { observedChainageMeters: 30 } }
  const points = await Promise.all([
    locate({ defectTarget: { latitude: 11, longitude: 105.25 } }, measured),
    locate({ instructions: pm }, measured),
    locate({ instructions: pm }),
  ])
  assert.deepEqual(points.map(point => chainage.proposalRangeAroundStation(point.station, 1, 2, { min: 1000, max: 1200 })), [
    { fromMeters: '1049', toMeters: '1052' }, { fromMeters: '1059', toMeters: '1062' }, { fromMeters: '1079', toMeters: '1082' },
  ])
})

test('Drone-only point is explicitly identified as a reference', async () => {
  const point = await locate({})
  assert.equal(point.station, 1150)
  assert.match(point.source, /Drone tham khảo/)
})

test('NORMAL cannot reuse another task, submission or defect location', async () => {
  for (const fields of [{ defectId: 'other' }, { id: 'other' }, { latestSubmissionId: 'other' }, { routeVersionId: 'other' }]) {
    await assert.rejects(locate(fields), /không khớp/)
  }
})
