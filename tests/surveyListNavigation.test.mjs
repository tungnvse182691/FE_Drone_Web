import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(pm)/surveys/surveyListNavigation.ts', import.meta.url), 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw error
  return ''
})
const { code } = await transform(source, { loader: 'ts', format: 'esm' })
const { showFlightList, surveyTabSearch, surveyListView, surveyListSearch, flightListReturnSearch, surveyFilterSearch, parseSurveyStation } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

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

test('survey readback keeps route and station zero, and changing scope clears dependent filters', () => {
  const params = new URLSearchParams('flightProject=p1&flightSearch=operator&surveyRouteVersion=v1&surveyStationM=0&surveyRecordId=task')
  assert.equal(surveyListSearch(params).toString(), 'flightProject=p1&flightSearch=operator&surveyRouteVersion=v1&surveyStationM=0')
  assert.equal(surveyFilterSearch(params, 'surveyRouteVersion', 'v2').toString(),
    'flightProject=p1&flightSearch=operator&surveyRouteVersion=v2&surveyRecordId=task')
  assert.equal(surveyFilterSearch(params, 'flightProject', 'p2').toString(),
    'flightProject=p2&flightSearch=operator&surveyRecordId=task')
})

test('flight readback preserves the list project, operator and search from before AI navigation', () => {
  const returnSearch = 'flightMode=b6&flightProject=p1&missionOperator=o1&missionSearch=An&surveyStationM=0'
  assert.equal(flightListReturnSearch(returnSearch, 'p2').toString(), returnSearch)
  assert.equal(flightListReturnSearch(undefined, 'p2').toString(), 'flightMode=b6&flightProject=p2')
})

test('station parsing matches the finite calibrated values accepted by PM12', () => {
  for (const [input, expected] of [['0', 0], ['-1.00001', -1.00001], ['1e-7', 1e-7], ['.125', 0.125]]) {
    assert.equal(parseSurveyStation(input), expected)
  }
  for (const input of ['', 'NaN', 'Infinity', '1e999', '0x20', '1,25']) {
    assert.equal(parseSurveyStation(input), undefined)
  }
})

test('B6 project links preserve filters and respect an explicit survey project on tab switch', () => {
  const params = new URLSearchParams('flightMode=b6&projectId=p1&missionSearch=An')
  assert.equal(surveyTabSearch(params).toString(), 'missionSearch=An&flightProject=p1')
  params.set('flightProject', 'p2')
  assert.equal(surveyTabSearch(params).toString(), 'missionSearch=An&flightProject=p2')
  assert.equal(params.get('flightMode'), 'b6')
})

test('PM defaults to B6, preserving explicit plans, calendar and survey record aliases', () => {
  const flights = query => showFlightList(new URLSearchParams(query))
  assert.equal(flights('flightProject=p1'), true)
  assert.equal(flights('flightMode=plans&flightProject=p1'), false)
  assert.equal(flights('flightView=WEEK'), false)
  assert.equal(flights('flightFilter=TASK'), false)
  assert.equal(flights('flightMode=b6&flightView=WEEK'), true)
  assert.equal(flights('flightMode=b6&surveyRecordId=task'), false)
})
