import { webQueryClient } from '../queryClient'
import { triageService, CaseListReadError, type CaseProjectOption } from './triageService'

export const CASE_STATUSES = ['UNASSIGNED','OPEN','AWAITING_EVIDENCE','CONCLUDED','LINKED']
export const caseProjectQuery = (actor: string) => ({
  queryKey: ['case-inbox-projects', actor] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => triageService.getTriageProjects(signal),
})

export function caseListQuery(actor: string, projectFilter: string, statusFilter: string, projects?: CaseProjectOption[]) {
  const projectIds = projects?.map(project => project.id).sort()
  const listKey = ['case-inbox', actor, projectFilter, statusFilter, projectIds] as const
  return {
    queryKey: listKey,
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      if (statusFilter !== 'ALL' && !CASE_STATUSES.includes(statusFilter)) throw new Error('Bộ lọc trạng thái không hợp lệ.')
      if (!projects) throw new Error('Chưa đọc được danh mục dự án.')
      try {
        const items = await triageService.getCases({ projectId: projectFilter, status: statusFilter }, signal, projects, false)
        return { items, projects, partial: false }
      } catch (error) {
        if (!(error instanceof CaseListReadError)) throw error
        signal.throwIfAborted()
        const denied = error.failures.some(({ cause }) => [401, 403, 404].includes(cause?.response?.status))
        if (!denied && webQueryClient.getQueryData(listKey)) throw error
        return { items: error.items, projects, partial: true }
      }
    },
  }
}
