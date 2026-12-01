import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('dashboard reuses its scoped project catalog for survey readers', async () => {
  const dashboard = await readFile(new URL('../src/api/services/dashboardService.ts', import.meta.url), 'utf8')
  const survey = await readFile(new URL('../src/api/services/surveyService.ts', import.meta.url), 'utf8')
  assert.ok(dashboard.includes('surveyService.getSurveys(undefined, projectIds)'))
  assert.ok(dashboard.includes('surveyService.getAllProjectAiDetections(undefined, projectIds)'))
  assert.ok(survey.includes('async getSurveys(targetProjectId?: string, sourceProjectIds?: string[])'))
  assert.ok(survey.includes('async getAllProjectAiDetections(targetProjectId?: string, sourceProjectIds?: string[])'))
})
