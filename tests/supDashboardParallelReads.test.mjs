import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

test('Sup dashboard starts project summary and timeline while overviews are pending', async () => {
  const serviceSource = await readFile(new URL('../src/api/services/supDashboardService.ts', import.meta.url), 'utf8')
  const poolSource = await readFile(new URL('../src/utils/mapConcurrent.ts', import.meta.url), 'utf8')
  const { code } = await transform(poolSource.replace('export async', 'async') + serviceSource.replace(/^import .*$/gm, ''),
    { loader: 'ts', format: 'cjs' })
  const calls = []
  let finishOverview
  const overviews = new Promise(resolve => { finishOverview = resolve })
  const deps = {
    readProjectCatalog: async () => ({ items: [{ projectId: 'p', projectCode: 'P' }], asOf: 'now' }),
    readProjectSummary: async () => { calls.push('summary'); return { metrics: [] } },
    apiClient: { get(path) {
      if (path === '/projects/overviews') { calls.push('overview'); return overviews }
      calls.push('timeline')
      return Promise.resolve({ data: { items: [] } })
    } },
  }
  const module = { exports: {} }
  new Function('module', ...Object.keys(deps), code)(module, ...Object.values(deps))
  const snapshots = []
  const reading = module.exports.supDashboardService.load(undefined, overview => snapshots.push(overview))
  await new Promise(resolve => setImmediate(resolve))
  const callsBeforeOverview = [...calls]
  finishOverview({ data: [{ projectId: 'p' }] })
  const result = await reading
  assert.deepEqual(callsBeforeOverview, ['overview', 'summary', 'timeline'])
  assert.deepEqual(snapshots[0].summaries, {})
  assert.deepEqual(result.summaries.p.metrics, [])
  assert.equal(result.overviews.p.projectId, 'p')
})
