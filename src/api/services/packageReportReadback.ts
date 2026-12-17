import { selectPm12Session, readPm12, type Pm12Session } from '../pm12'
import { webQueryClient } from '../queryClient'
import { useAuthStore } from '../../store/authStore'
import { mapConcurrent } from '../../utils/mapConcurrent'
import { refreshCaseReportProgress } from './caseReportQueries'
import { caseReportService } from './caseReportService'

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i

async function linkedCases(projectId: string, packageId: string, signal: AbortSignal) {
  const seenCursors = new Set<string>()
  let cursor: string | undefined
  do {
    const page = await readPm12('SearchOperationsPackages', { projectId, search: packageId, cursor }, signal)
    const exact = page.items?.find(row => row.packageId?.toLowerCase() === packageId.toLowerCase() &&
      row.projectId?.toLowerCase() === projectId.toLowerCase())
    if (exact) {
      if (exact.caseIds == null) return []
      if (!Array.isArray(exact.caseIds) || exact.caseIds.some(id => typeof id !== 'string' || !uuid.test(id))) {
        throw new Error('Liên kết Case của gói không hợp lệ.')
      }
      return [...new Set(exact.caseIds.map(id => id.toLowerCase()))]
    }
    cursor = page.nextCursor ?? undefined
    if (cursor && seenCursors.has(cursor)) throw new Error('Cursor tìm gói bị lặp.')
    if (cursor) seenCursors.add(cursor)
  } while (cursor)
  return []
}

export async function refreshPackageReportProgress(projectId: string, packageId: string, session: Pm12Session) {
  const [epoch, actorId, role] = session
  const isCurrent = (state = useAuthStore.getState()) => {
    const current = selectPm12Session(state)
    return current?.[0] === epoch && current[1] === actorId && current[2] === role
  }
  if (!isCurrent()) return

  const controller = new AbortController()
  const { signal } = controller
  const unsubscribe = useAuthStore.subscribe(state => {
    if (!isCurrent(state)) controller.abort()
  })
  try {
    let targets: string[] | undefined
    try {
      const caseIds = await linkedCases(projectId, packageId, signal)
      if (caseIds.length) {
        // Read every linked Case, including when the detail was opened without any Report queries mounted.
        const read = await mapConcurrent(caseIds, 4, async caseId => {
          try {
            await caseReportService.read(caseId, signal)
            return true
          } catch {
            return false
          }
        }, signal)
        if (read.every(Boolean)) targets = caseIds
      }
    } catch {
      // Invalidate the current session's Report lists when the links cannot be resolved.
    }
    if (!signal.aborted) await refreshCaseReportProgress(webQueryClient, epoch, targets)
  } finally {
    unsubscribe()
  }
}
