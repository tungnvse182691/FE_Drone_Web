import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { QueryClient } from '@tanstack/react-query'

async function load(path, dependencies) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'tsx', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', 'require', code)(module, name => dependencies[name] ?? {})
  return module.exports
}

test('risk reuses reporting geometry and explicitly refreshes it within the current scope', async t => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } })
  t.after(() => client.clear())
  let state = { authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }
  const auth = { useAuthStore: Object.assign(select => select(state), { getState: () => state }) }
  const requests = []
  const service = {
    geometry: async (projectId, signal) => {
      assert.ok(signal instanceof AbortSignal)
      requests.push([state.authEpoch, projectId])
      return { routes: [], segments: [], warnings: [] }
    },
    timeline: async () => ({}), items: async () => ({}),
  }
  const hookReads = []
  const effects = []
  const react = {
    useEffect: effect => effects.push(effect), useState: value => [value, () => {}],
    lazy: () => null,
  }
  const dependencies = {
    react,
    '@tanstack/react-query': {
      useQuery: options => {
        if (options.enabled !== false) hookReads.push(client.fetchQuery(options))
        return { refetch: () => client.fetchQuery({ ...options, staleTime: 0 }) }
      },
    },
    '../../../store/authStore': auth,
    '../../../api/services/projectReportingService': { projectReportingService: service },
    '../../../api/services/projectSummaryQuery': {
      readProjectSummary: async () => ({}),
      projectSummaryOptions: () => ({ queryKey: ['summary'], queryFn: async () => ({}) }),
    },
    '../../../api/services/reportingMenuService': { reportingMenuService: { projects: async () => [{ projectId: 'project' }] } },
    '../../../api/officeWarmup': { warmOfficeQuery: options => client.fetchQuery(options) },
  }
  const path = '../src/pages/(sup)/risk-analytics/'
  const metrics = await load(path + 'ReportingMetricsPanel.tsx', dependencies)
  const menu = await load(path + 'ReportingMenu.tsx', { ...dependencies, './ReportingMetricsPanel': metrics })
  await menu.warmOfficeMenu(new AbortController().signal)
  const risk = metrics.useProjectReporting('project')
  effects.splice(0).forEach(effect => effect())
  await Promise.all(hookReads)
  assert.deepEqual(requests, [[1, 'project']])

  risk.refresh()
  await new Promise(setImmediate)
  assert.deepEqual(requests, [[1, 'project'], [1, 'project']])
  state = { authEpoch: 2, user: { id: 'sup', role: 'SUPERVISOR' } }
  metrics.useProjectReporting('project')
  await Promise.all(hookReads)
  assert.deepEqual(requests, [[1, 'project'], [1, 'project'], [2, 'project']])
})
