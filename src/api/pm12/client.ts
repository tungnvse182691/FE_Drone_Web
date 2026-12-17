import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { CanceledError } from 'axios'
import { apiClient } from '../client'
import { useAuthStore } from '../../store/authStore'
import { pm12Routes, type Pm12Input, type Pm12Operation, type Pm12Response } from './operations'

export type Pm12Session = readonly [epoch: number, userId: string, role: string]
type SessionState = Pick<ReturnType<typeof useAuthStore.getState>,
  'authEpoch' | 'isAuthenticated' | 'status' | 'mustChangePassword' | 'user'>
type PageOperation = Exclude<Pm12Operation, 'GetPortfolioOperationsSummary'>

export function selectPm12Session(state: SessionState): Pm12Session | null {
  if (!state.isAuthenticated || state.status === 'logging-out' || state.mustChangePassword || !state.user) {
    return null
  }
  return [state.authEpoch, state.user.id, state.user.role]
}

function isCurrent(session: Pm12Session | null, state = useAuthStore.getState()): boolean {
  const current = selectPm12Session(state)
  return !!session && !!current && session[0] === current[0] &&
    session[1] === current[1] && session[2] === current[2]
}

const projectIdPattern = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i

function prepare<O extends Pm12Operation>(operation: O, input: Pm12Input<O>, includeCursor = true) {
  const [template, query] = pm12Routes[operation]
  const values = input as Record<string, string | number | boolean | readonly string[] | undefined>
  let path: string = template
  if (template.includes('{projectId}')) {
    const { projectId } = values
    // Query factories can be created before a project is selected. Keep that query disabled.
    path = typeof projectId === 'string' && projectIdPattern.test(projectId)
      ? template.replace('{projectId}', projectId)
      : ''
  }

  const params = new URLSearchParams()
  for (const key of query) {
    if (key === 'cursor' && !includeCursor) continue
    const value = values[key]
    if (value == null) continue
    if (typeof value === 'object') {
      // An omitted projectIds filter asks the server for the whole authorized portfolio.
      if (key === 'projectIds' && value.length === 0) {
        throw new Error('PM12: projectIds cần có ít nhất một dự án khi dùng bộ lọc.')
      }
      for (const member of value) params.append(key, member)
    } else if (key === 'search' && typeof value === 'string') {
      const search = value.trim()
      if (search) params.set(key, search)
    } else {
      params.set(key, String(value))
    }
  }
  return { path, query: params.toString() }
}

function checkEnvelope(operation: Pm12Operation, data: unknown) {
  const invalid = () => new Error(`PM12 ${operation}: phản hồi sai cấu trúc.`)
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw invalid()
  if (operation === 'GetPortfolioOperationsSummary') {
    if (!('totals' in data) || !data.totals || typeof data.totals !== 'object' || Array.isArray(data.totals) ||
        ('projects' in data && data.projects != null && !Array.isArray(data.projects))) throw invalid()
    return
  }
  if (!('items' in data) || (data.items !== null && !Array.isArray(data.items))) throw invalid()
  if ('nextCursor' in data && data.nextCursor != null &&
      (typeof data.nextCursor !== 'string' || data.nextCursor.length === 0)) throw invalid()
}

async function request<O extends Pm12Operation>(
  operation: O,
  prepared: ReturnType<typeof prepare>,
  session: Pm12Session | null,
  signal?: AbortSignal,
  cursor?: string,
): Promise<Pm12Response<O>> {
  if (signal?.aborted || !isCurrent(session)) throw new CanceledError('Yêu cầu PM12 đã bị hủy hoặc phiên Web đã thay đổi.')
  if (!prepared.path) throw new Error(`PM12 ${operation}: projectId không hợp lệ.`)

  const controller = new AbortController()
  const abort = () => controller.abort()
  const unsubscribe = useAuthStore.subscribe(state => {
    if (!isCurrent(session, state)) abort()
  })
  signal?.addEventListener('abort', abort, { once: true })
  try {
    const params = new URLSearchParams(prepared.query)
    if (cursor !== undefined) params.set('cursor', cursor)
    const { data } = await apiClient.get<Pm12Response<O>>(prepared.path, { params, signal: controller.signal })
    if (controller.signal.aborted || !isCurrent(session)) {
      throw new CanceledError('Yêu cầu PM12 đã bị hủy hoặc phiên Web đã thay đổi.')
    }
    checkEnvelope(operation, data)
    return data
  } finally {
    signal?.removeEventListener('abort', abort)
    unsubscribe()
  }
}

/** Use a cursor only with the same operation, scope, filters, sort and page size. */
export async function readPm12<O extends Pm12Operation>(
  operation: O, input: Pm12Input<O>, signal?: AbortSignal,
): Promise<Pm12Response<O>> {
  return request(operation, prepare(operation, input), selectPm12Session(useAuthStore.getState()), signal)
}

export function pm12QueryOptions<O extends Pm12Operation>(
  session: Pm12Session | null, operation: O, input: Pm12Input<O>,
) {
  const prepared = prepare(operation, input)
  return queryOptions({
    queryKey: ['pm12', ...(session ?? [null, null, null]), operation, 'page', prepared.path, prepared.query] as const,
    enabled: !!session && !!prepared.path,
    retry: false,
    queryFn: ({ signal }) => request(operation, prepared, session, signal),
  })
}

/** A change in serialized scope, filters or sort starts a new query at page one. */
export function pm12InfiniteQueryOptions<O extends PageOperation>(
  session: Pm12Session | null, operation: O, input: Omit<Pm12Input<O>, 'cursor'>,
) {
  const prepared = prepare(operation, input, false)
  return infiniteQueryOptions({
    queryKey: ['pm12', ...(session ?? [null, null, null]), operation, 'infinite', prepared.path, prepared.query] as const,
    enabled: !!session && !!prepared.path,
    retry: false,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ signal, pageParam }) => request(operation, prepared, session, signal, pageParam),
    getNextPageParam: page => page.nextCursor ?? undefined,
  })
}
