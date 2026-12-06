import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useReducer } from 'react'
import { caseReportQuery } from '../../../api/services/caseReportQueries'
import { withCaseReporterInfo } from '../../../api/services/triageService'
import { mapConcurrent } from '../../../utils/mapConcurrent'
import type { TriageCase } from './types'

const MAX_REPORTER_PREFETCH = 8

export function useCaseReporterInfo(epoch: number, items?: TriageCase[], updatedAt?: number) {
  const client = useQueryClient()
  const [revision, update] = useReducer((value: number) => value + 1, 0)
  useEffect(() => {
    if (!items?.length) return
    const controller = new AbortController()
    const withReports = items.filter(item => item.report_ids?.length)
    const versions = new Map(withReports.map(item => [item.id, item.version]))
    const prefetchTargets = [...versions].slice(0, MAX_REPORTER_PREFETCH)
    const unsubscribe = client.getQueryCache().subscribe(event => {
      const [resource, actor, id, version] = event.query.queryKey
      if (resource === 'case-reports' && actor === epoch && typeof id === 'string' &&
        versions.has(id) && versions.get(id) === version &&
        (event.type === 'removed' || event.type === 'updated' && event.action.type !== 'fetch')) update()
    })
    if (prefetchTargets.length) {
      void mapConcurrent(prefetchTargets, 3, async ([id, version]) => {
        await client.fetchQuery(caseReportQuery(epoch, id, version)).catch(() => undefined)
      }, controller.signal).catch(error => {
        if (!controller.signal.aborted) console.error('Không tải được thông tin người gửi', error)
      })
    }
    return () => { controller.abort(); unsubscribe() }
  }, [client, epoch, items, updatedAt])

  return useMemo(() => items?.map(item => {
    if (!item.report_ids?.length) return item
    const state = client.getQueryState(caseReportQuery(epoch, item.id, item.version).queryKey)
    if (state?.data) return withCaseReporterInfo(item, state.data)
    return state?.error ? { ...item, reporter_read_error: 'Không đọc được thông tin người gửi' } : item
  }), [client, epoch, items, revision])
}
