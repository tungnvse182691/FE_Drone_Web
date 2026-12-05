import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/dashboardService.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'esm' })
const bindings = 'const { apiClient, surveyService, surveyPlanningService, repairService, triageService, hasCitizenIntake, useAuthStore, projectService, mapConcurrent } = globalThis.dashboardDependencies\n'
const projects = [{ id: 'p1', name: 'Test road' }]
let catalogReads = 0
let authEpoch = 1
let catalogError
let onCatalogRead
const surveyScopes = []
const surveyPlanReads = []
globalThis.dashboardDependencies = {
  projectService: { async fetchProjectCatalog() {
    catalogReads++
    if (catalogError) throw catalogError
    onCatalogRead?.()
    return projects
  } },
  useAuthStore: { getState: () => ({ authEpoch }) },
  mapConcurrent: (items, limit, read) => Promise.all(items.map(read)),
  surveyService: {
    async getSurveys() { assert.fail('Dashboard only needs the survey plan count') },
    async getAllProjectAiDetections(_, scope) { surveyScopes.push(scope); return [{ status: 'PENDING' }] },
  },
  surveyPlanningService: {
    async readRecords(projectId, kind) { surveyPlanReads.push([projectId, kind]); return [{ id: 'survey' }] },
  },
  repairService: { async fetchPackagesFromApi() { return [] } },
  triageService: { async getCases() { return [] } },
  apiClient: { async get() { return { data: { items: [] } } } },
  hasCitizenIntake: () => false,
}
const { dashboardService } = await import('data:text/javascript;base64,' + Buffer.from(bindings + code).toString('base64'))

test('dashboard counts survey plans in the live catalog without loading enriched missions', async () => {
  const data = await dashboardService.getPMDashboard()
  assert.equal(catalogReads, 1)
  assert.deepEqual(surveyPlanReads, [['p1', 'PLAN']])
  assert.deepEqual(surveyScopes, [])
  assert.equal(data.stats.surveysCount, 1)
  assert.deepEqual(data.errors, {})

  assert.equal(await dashboardService.getPendingAIDefectCount(), 1)
  assert.deepEqual(surveyScopes, [projects])
  assert.equal(surveyScopes[0], projects)
})

test('catalog errors stay visible and do not fan out survey reads with an empty scope', async () => {
  catalogError = Object.assign(new Error('Catalog read failed'), {
    response: { status: 500, data: { detail: 'technical detail' } },
  })
  surveyScopes.length = 0
  surveyPlanReads.length = 0
  try {
    const data = await dashboardService.getPMDashboard()
    assert.deepEqual(surveyScopes, [])
    assert.deepEqual(surveyPlanReads, [])
    for (const key of ['surveys', 'repairBatches', 'clocks']) {
      assert.equal(data.errors[key], 'Vui lòng thử lại.')
    }
    await assert.rejects(dashboardService.getPendingAIDefectCount(), /Catalog read failed/)
  } finally {
    catalogError = undefined
  }
})

test('an account change invalidates catalog scope before the dashboard fans out', async () => {
  onCatalogRead = () => { authEpoch++ }
  surveyScopes.length = 0
  surveyPlanReads.length = 0
  try {
    await assert.rejects(dashboardService.getPMDashboard(), /Phiên đọc tổng quan đã thay đổi/)
    assert.deepEqual(surveyScopes, [])
    assert.deepEqual(surveyPlanReads, [])
  } finally {
    onCatalogRead = undefined
  }
})
