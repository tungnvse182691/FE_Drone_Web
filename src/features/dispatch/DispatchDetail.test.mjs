import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transform } from 'esbuild'

const source = await readFile(new URL('./dispatchDetailSelection.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'esm' })
const { chooseCandidate, selectedCandidate, readDecisionRecovery, reporterLocation } =
  await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

const candidate = { projectId: 'project', routeId: 'route', eligible: true }
const reading = {
  etag: '"revision"',
  data: { caseId: 'case', reportId: 'report', evaluationVersion: 'evaluation', candidates: [candidate] },
}

test('an eligible route still needs an explicit choice from this report and W07 revision', () => {
  assert.equal(selectedCandidate(reading, undefined), undefined)
  const choice = chooseCandidate(reading, candidate)
  assert.equal(selectedCandidate(reading, choice), candidate)
  assert.equal(selectedCandidate({ ...reading, etag: '"new"' }, choice), undefined)
  for (const changed of [{ reportId: 'other' }, { evaluationVersion: 'new' }, { caseId: 'other' }]) {
    assert.equal(selectedCandidate({ ...reading, data: { ...reading.data, ...changed } }, choice), undefined)
  }
  assert.equal(selectedCandidate({
    ...reading, data: { ...reading.data, candidates: [{ ...candidate, eligible: false }] },
  }, choice), undefined)
})

test('only the selected report point can supply a GPS location', () => {
  assert.deepEqual(reporterLocation({ longitude: 106.7, latitude: 10.77 }), [106.7, 10.77])
  for (const point of [{ longitude: null, latitude: 10.77 }, { longitude: 181, latitude: 10 }, { longitude: 106, latitude: NaN }]) {
    assert.equal(reporterLocation(point), undefined)
  }
})

test('stale writes demand a new read and permission failures also discard evidence', () => {
  for (const status of [409, 412, 428]) assert.equal(readDecisionRecovery(status), 'refresh')
  for (const status of [401, 403, 404]) assert.equal(readDecisionRecovery(status), 'access')
  for (const status of [undefined, 408, 503]) assert.equal(readDecisionRecovery(status), 'retry')
})
