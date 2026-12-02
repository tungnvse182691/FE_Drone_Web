import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/dashboardService.ts', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'ts', format: 'esm' })
const bindings = 'const { apiClient, surveyService, repairService, triageService, hasCitizenIntake, useAuthStore, projectService } = globalThis.dashboardDependencies\n'
const projects = [{ id: 'p1', name: 'Test road' }]
let catalogReads = 0
let authEpoch = 1
let catalogError
let onCatalogRead
const surveyScopes = []
globalThis.dashboardDependencies = {
  projectService: { async fetchProjectCatalog() {
    catalogReads++
    if (catalogError) throw catalogError
    onCatalogRead?.()
    return projects
  } },
  useAuthStore: { getState: () => ({ authEpoch }) },
  surveyService: {
    async getSurveys(_, scope) { surveyScopes.push(scope); return [{ id: 'survey' }] },
    async getAllProjectAiDetections(_, scope) { surveyScopes.push(scope); return [{ status: 'PENDING' }] },
  },
  repairService: { async fetchPackagesFromApi() { return [] } },
  triageService: { async getCases() { return [] } },
  apiClient: { async get() { return { data: { items: [] } } } },
  hasCitizenIntake: () => false,
}
const { dashboardService } = await import('data:text/javascript;base64,' + Buffer.from(bindings + code).toString('base64'))

test('dashboard passes the same live catalog to both readers and keeps KPI values', async () => {
  const data = await dashboardService.getPMDashboard()
  assert.equal(catalogReads, 1)
  assert.deepEqual(surveyScopes, [projects, projects])
  assert.equal(surveyScopes[0], projects)
  assert.equal(data.stats.surveysCount, 1)
  assert.equal(data.stats.pendingAIDefectsCount, 1)
  assert.deepEqual(data.errors, {})
})

test('catalog errors stay visible and do not fan out survey reads with an empty scope', async () => {
  catalogError = new Error('Catalog read failed')
  surveyScopes.length = 0
  try {
    const data = await dashboardService.getPMDashboard()
    assert.deepEqual(surveyScopes, [])
    for (const key of ['surveys', 'defects', 'repairBatches', 'clocks']) assert.equal(data.errors[key], catalogError.message)
  } finally {
    catalogError = undefined
  }
})

test('an account change invalidates catalog scope before the dashboard fans out', async () => {
  onCatalogRead = () => { authEpoch++ }
  surveyScopes.length = 0
  try {
    await assert.rejects(dashboardService.getPMDashboard(), /Phiên đọc tổng quan đã thay đổi/)
    assert.deepEqual(surveyScopes, [])
  } finally {
    onCatalogRead = undefined
  }
})
