import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/dashboardService.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'esm' })
const bindings = 'const { apiClient, surveyService, repairService, triageService, hasCitizenIntake, useAuthStore, projectService, mapConcurrent } = globalThis.pmProgressiveDeps\n'

const concurrencyLimits = []
let authEpoch = 1
let failRepairProject = null
const triageCalls = []
const aiScopes = []
const projects = [
  { id: 'p1', name: 'Route 1' },
  { id: 'p2', name: 'Route 2' },
  { id: 'p3', name: 'Route 3' },
  { id: 'p4', name: 'Route 4' },
  { id: 'p5', name: 'Route 5' },
]

globalThis.pmProgressiveDeps = {
  projectService: {
    async fetchProjectCatalog() {
      assert.fail('Section loaders should reuse shared sourceProjects without re-fetching project catalog')
    },
  },
  useAuthStore: { getState: () => ({ authEpoch }) },
  mapConcurrent: async (items, limit, fn) => {
    concurrencyLimits.push(limit)
    const out = new Array(items.length)
    let cursor = 0
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (cursor < items.length) {
        const idx = cursor++
        out[idx] = await fn(items[idx], idx)
      }
    })
    await Promise.all(workers)
    return out
  },
  surveyService: {
    async readSurveyPage(path, signal) {
      signal?.throwIfAborted()
      return path.includes('/p2/') ? [{ id: 's2a' }, { id: 's2b' }] : [{ id: 's1' }]
    },
    async getAllProjectAiDetections(_, scope) {
      aiScopes.push(scope)
      return [
        { id: 'd1', status: 'PENDING' },
        { id: 'd2', status: 'CONFIRMED' },
      ]
    },
    async countPendingAiDetections(scope, signal) {
      signal?.throwIfAborted()
      aiScopes.push(scope)
      return 1
    },
  },
  repairService: {
    async fetchPackagesFromApi(projectId) {
      if (projectId === failRepairProject) throw new Error('Repair read failed')
      return [{ id: `pkg-${projectId}`, code: `B-${projectId}`, title: `Batch ${projectId}`, status: 'PENDING_SUP', defect_count: 1, total_items: 2 }]
    },
  },
  triageService: {
    async getCases(status, projectId, sourceProjects) {
      triageCalls.push({ status, projectId, sourceProjects })
      return [
        { id: 'c1', status: 'SUBMITTED', createdAt: '2026-12-01T00:00:00Z' },
        { id: 'c2', status: 'REJECTED', createdAt: '2026-12-02T00:00:00Z' },
      ]
    },
  },
  apiClient: {
    async get(path) {
      return {
        data: {
          continuation: path.includes('/p5/') ? 'next-cursor' : null,
          items: [
            {
              id: `clk-${path}`,
              projectId: 'p1',
              kind: 'OBLIGATION_DEADLINE',
              targetId: 'ob12345678',
              currentDueAt: '2026-12-10T00:00:00Z',
              overdue: false,
              appointedRole: 'PM',
              version: 'v1',
            },
          ],
        },
      }
    },
  },
  hasCitizenIntake: item => item.status === 'SUBMITTED',
}

const { dashboardService } = await import('data:text/javascript;base64,' + Buffer.from(bindings + code).toString('base64'))

test('PM section loaders reuse sourceProjects and bound concurrency <= 4', async () => {
  authEpoch = 1
  failRepairProject = null
  concurrencyLimits.length = 0
  triageCalls.length = 0
  aiScopes.length = 0

  const [surveys, aiCount, cases, batches, clockData] = await Promise.all([
    dashboardService.getPMSurveysCount(projects, 1),
    dashboardService.getPMPendingAIDefectsCount(projects, 1),
    dashboardService.getPMCitizenCases(1, projects),
    dashboardService.getPMRepairBatches(projects, 1),
    dashboardService.getPMClocks(projects, 1),
  ])

  assert.equal(surveys, 6)
  assert.equal(aiCount, 1)
  assert.equal(aiScopes.length, 1)
  assert.equal(aiScopes[0], projects)
  assert.equal(triageCalls.length, 1)
  assert.equal(triageCalls[0].sourceProjects, projects)
  assert.equal(cases.length, 1)
  assert.equal(cases[0].id, 'c1')
  assert.equal(batches.length, 5)
  assert.equal(clockData.clocks.length, 5)
  assert.equal(clockData.clocksTruncated, true)
  assert.ok(concurrencyLimits.length >= 3)
  assert.ok(concurrencyLimits.every(limit => limit > 0 && limit <= 4))
})

test('Section failure in repair batches does not block sibling sections', async () => {
  authEpoch = 1
  failRepairProject = 'p3'
  const settled = await Promise.allSettled([
    dashboardService.getPMSurveysCount(projects, 1),
    dashboardService.getPMRepairBatches(projects, 1),
    dashboardService.getPMClocks(projects, 1),
  ])
  assert.equal(settled[0].status, 'fulfilled')
  assert.equal(settled[1].status, 'rejected')
  assert.equal(settled[2].status, 'fulfilled')
  failRepairProject = null
})

test('PM section loaders fence stale authEpoch reads', async () => {
  authEpoch = 1
  const pending = dashboardService.getPMSurveysCount(projects, 1)
  authEpoch = 2
  await assert.rejects(pending, /stale|hết hạn|Phiên/i)
})

test('PM section loaders propagate AbortSignal end-to-end', async () => {
  authEpoch = 1
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(
    dashboardService.getPMPendingAIDefectsCount(projects, 1, controller.signal),
    /AbortError/i,
  )
})
