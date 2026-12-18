import type { SurveyCalendarView } from './surveyCalendarDates'

const listKeys = ['flightView', 'flightFilter', 'flightProject', 'flightSearch', 'flightDate', 'surveyRouteVersion', 'surveyStationM'] as const

export function showFlightList(params: URLSearchParams) {
  if (params.has('surveyRecordId')) return false
  if (params.has('flightMode')) return params.get('flightMode') === 'b6'
  return !params.has('highlightCode') && !listKeys.some(key => key !== 'flightProject' && params.has(key))
}

export function surveyTabSearch(params: URLSearchParams) {
  const next = new URLSearchParams(params)
  const alias = next.get('projectId')
  if (alias && !next.has('flightProject')) next.set('flightProject', alias)
  next.delete('projectId')
  next.delete('flightMode')
  return next
}

export function surveyListSearch(params: URLSearchParams) {
  const result = new URLSearchParams()
  for (const key of listKeys) {
    const value = params.get(key)
    if (value) result.set(key, value)
  }
  return result
}

export function surveyFilterSearch(params: URLSearchParams, key: string, value: string) {
  const next = new URLSearchParams(params)
  if (value) next.set(key, value)
  else next.delete(key)
  if (key === 'flightProject') next.delete('surveyRouteVersion')
  if (key === 'flightProject' || key === 'surveyRouteVersion') next.delete('surveyStationM')
  return next
}

export function parseSurveyStation(value: string) {
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) return undefined
  const meters = Number(value)
  return Number.isFinite(meters) ? meters : undefined
}

export function flightListReturnSearch(savedSearch: string | undefined, projectId: string) {
  const next = new URLSearchParams(savedSearch)
  next.set('flightMode', 'b6')
  if (savedSearch === undefined && projectId) next.set('flightProject', projectId)
  return next
}

export function surveyListView(params: URLSearchParams) {
  const mode = params.get('flightView')
  const view: SurveyCalendarView | null = mode === 'list' ? null : mode === 'DAY' || mode === 'MONTH' ? mode : 'WEEK'
  const filter = params.get('flightFilter')
  const tab = filter === 'TASK' ? 'PENDING' : filter === 'PLAN' ? 'SCHEDULED' : 'ALL'
  const date = params.get('flightDate') ?? ''
  const timestamp = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date) : NaN
  const anchor = Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === date ? timestamp : undefined
  return { view, tab, project: params.get('flightProject') || 'ALL', search: params.get('flightSearch') ?? '', anchor } as const
}
