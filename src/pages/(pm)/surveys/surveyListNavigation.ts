import type { SurveyCalendarView } from './surveyCalendarDates'

const listKeys = ['flightView', 'flightFilter', 'projectId', 'flightProject', 'flightSearch', 'flightDate'] as const

export function surveyListSearch(params: URLSearchParams) {
  const result = new URLSearchParams()
  for (const key of listKeys) {
    const value = params.get(key)
    if (value) result.set(key, value)
  }
  return result
}

export function surveyListView(params: URLSearchParams) {
  const mode = params.get('flightView')
  const view: SurveyCalendarView | null = mode === 'list' ? null : mode === 'DAY' || mode === 'MONTH' ? mode : 'WEEK'
  const filter = params.get('flightFilter')
  const tab = filter === 'TASK' ? 'PENDING' : filter === 'PLAN' ? 'SCHEDULED' : 'ALL'
  const date = params.get('flightDate') ?? ''
  const timestamp = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date) : NaN
  const anchor = Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === date ? timestamp : undefined
  return { view, tab, project: params.get('projectId') || params.get('flightProject') || 'ALL', search: params.get('flightSearch') ?? '', anchor } as const
}
