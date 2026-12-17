import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useSearchParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { pm12InfiniteQueryOptions, pm12QueryOptions, selectPm12Session } from '../../../api/pm12'
import { useAuthStore } from '../../../store/authStore'
import { readOfficeProjectIds } from '../../../components/layout/officeProjectScope'
import { RoleCode } from '../../../types/enums'
import { calendarDay, calendarPeriod, nextOperationsCursor, scheduleRows, uniqueRows, type CalendarMode, type OfficeRole } from './operationsDashboardModel'

type ScheduleOperation = 'ListProjectOperationsSchedule' | 'ListPortfolioOperationsSchedule'
type PriorityOperation = 'ListProjectOperationsPriorities' | 'ListPortfolioOperationsPriorities'

function status(error: unknown) {
  return (error as { response?: { status?: number } } | null)?.response?.status
}

export function readDenied(error: unknown) {
  return status(error) === 403 || status(error) === 401
}

export function operationError(error: unknown) {
  if (readDenied(error)) return 'Phiên hiện tại không có quyền đọc dữ liệu này.'
  return status(error) ? 'Máy chủ trả lỗi HTTP ' + status(error) + '.' : 'Kiểm tra kết nối và thử lại.'
}

export function useOperationsDashboardState(role: OfficeRole, showCalendar = true) {
  const actor = useAuthStore(useShallow(selectPm12Session))
  const session = actor?.[2] === (role === 'pm' ? RoleCode.PROJECT_MANAGER : RoleCode.SUPERVISOR) ? actor : null
  const { pathname, search } = useLocation()
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()
  const projectIds = readOfficeProjectIds(pathname, search)
  const projectId = projectIds.length === 1 ? projectIds[0] : undefined
  const portfolio = { projectIds: projectIds.length ? projectIds : undefined }
  const today = calendarDay(null)
  const day = calendarDay(params.get('day'))
  const mode: CalendarMode = params.get('period') === 'month' ? 'month' : 'week'
  const priorityFilter = params.get('priority') ?? 'all'
  const { days, from, to } = calendarPeriod(day, mode)

  const summary = useQuery(pm12QueryOptions(session, 'GetPortfolioOperationsSummary', portfolio))
  const scheduleOptions = pm12InfiniteQueryOptions<ScheduleOperation>(session,
    projectId ? 'ListProjectOperationsSchedule' : 'ListPortfolioOperationsSchedule',
    { ...(projectId ? { projectId } : portfolio), from, to, limit: 25 },
  )
  const priorityOptions = pm12InfiniteQueryOptions<PriorityOperation>(session,
    projectId ? 'ListProjectOperationsPriorities' : 'ListPortfolioOperationsPriorities',
    { ...(projectId ? { projectId } : portfolio), limit: 10 },
  )
  const schedule = useInfiniteQuery({ ...scheduleOptions, enabled: showCalendar && scheduleOptions.enabled, getNextPageParam: nextOperationsCursor })
  const priorities = useInfiniteQuery({ ...priorityOptions,
    enabled: priorityOptions.enabled && (role !== 'pm' || !!projectId || summary.isError),
    getNextPageParam: nextOperationsCursor })

  function updateFilters(changes: Record<string, string | undefined>) {
    setParams(current => {
      const next = new URLSearchParams(current)
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value)
        else next.delete(key)
      }
      return next
    })
  }

  function retryPage(page: 'schedule' | 'priorities') {
    const query = page === 'schedule' ? schedule : priorities
    const key = page === 'schedule' ? scheduleOptions.queryKey : priorityOptions.queryKey
    if (status(query.error) === 400 && query.data) {
      void queryClient.resetQueries({ queryKey: key, exact: true })
    } else if (query.isFetchNextPageError) {
      void query.fetchNextPage()
    } else {
      void query.refetch()
    }
  }

  const scopeDenied = readDenied(summary.error) || (projectId && ((showCalendar && readDenied(schedule.error)) || readDenied(priorities.error)))
  return {
    session, projectId, projectIds, day, today, days, mode, priorityFilter, updateFilters,
    summary, schedule, priorities, retryPage,
    scopeDenied: !!scopeDenied,
    scheduleItems: scopeDenied || readDenied(schedule.error) ? [] : scheduleRows(role, schedule.data?.pages, projectIds),
    priorityItems: scopeDenied || readDenied(priorities.error) ? [] : uniqueRows(priorities.data?.pages),
  }
}
