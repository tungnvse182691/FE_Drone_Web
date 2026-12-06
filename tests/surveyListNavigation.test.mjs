import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(pm)/surveys/surveyListNavigation.ts', import.meta.url), 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw error
  return ''
})
const { code } = await transform(source, { loader: 'ts', format: 'esm' })
const { surveyListView, surveyListSearch } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

test('AI return preserves only list view parameters from the survey route', () => {
  assert.equal(typeof surveyListView, 'function')
  const search = new URLSearchParams('flightView=list&flightFilter=TASK&flightProject=project1&flightSearch=k%C3%AAnh&flightDate=2026-12-05&surveyRecordId=task&surveyRecordKind=TASK&datasetId=dataset')
  const listSearch = surveyListSearch(search)
  assert.deepEqual(surveyListView(listSearch), {
    view: null, tab: 'PENDING', project: 'project1', search: 'kênh', anchor: Date.UTC(2026, 11, 5),
  })
  for (const key of ['surveyRecordId', 'surveyRecordKind', 'datasetId']) assert.equal(listSearch.has(key), false)
})

test('invalid view, filter or calendar date keeps existing defaults', () => {
  assert.equal(typeof surveyListView, 'function')
  assert.deepEqual(surveyListView(new URLSearchParams('flightView=unknown&flightFilter=unknown&flightDate=2026-02-30')), {
    view: 'WEEK', tab: 'ALL', project: 'ALL', search: '', anchor: undefined,
  })
})
