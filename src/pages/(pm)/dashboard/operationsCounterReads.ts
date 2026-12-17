import { readPm12, selectPm12Session, type Pm12Page, type Pm12Session } from '../../../api/pm12'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { displayCode, isCount, officePath } from './operationsDashboardModel'

export type PmCounter = 'verificationCases' | 'verifiedDefects' | 'pendingResults' | 'returnedPackages'
export type SupCounter = 'pendingApproval' | 'pendingAcceptance'
export type Counter = PmCounter | SupCounter

export interface DrilldownRow { id: string; code?: string; label: string; href?: string }

export async function readCounter(session: Pm12Session, counter: Counter, projectId: string,
  cursor: string | undefined, signal: AbortSignal): Promise<Pm12Page<DrilldownRow>> {
  const current = selectPm12Session(useAuthStore.getState())
  const role = counter === 'pendingApproval' || counter === 'pendingAcceptance' ? RoleCode.SUPERVISOR : RoleCode.PROJECT_MANAGER
  if (signal.aborted || session[2] !== role || !current || session.some((value, index) => value !== current[index])) {
    throw new Error('Phiên đọc danh sách đã thay đổi.')
  }
  const input = { projectId, cursor, limit: 25 }
  const sameProject = (id?: string) => id?.toLowerCase() === projectId.toLowerCase()
  const pmLink = (section: string, params: Record<string, string>) =>
    officePath('pm', section, new URLSearchParams({ projectId, ...params }))
  switch (counter) {
    case 'verificationCases': {
      const page = await readPm12('searchProjectVerificationInbox', { ...input, history: 'ACTIVE' }, signal)
      return { nextCursor: page.nextCursor, items: (page.items ?? []).flatMap(row => {
        return row?.caseId && sameProject(row.projectId) && !row.isHistorical ? [{
          id: row.caseId, code: displayCode(row.caseCode), label: 'Hồ sơ xác minh',
          href: pmLink('ai-inbox', { record: 'operations', caseId: row.caseId }),
        }] : []
      }) }
    }
    case 'verifiedDefects': {
      const page = await readPm12('SearchOperationsDefects', { ...input, status: 'VERIFIED' }, signal)
      return { nextCursor: page.nextCursor, items: (page.items ?? []).flatMap(row => {
        return row?.defectId && sameProject(row.projectId) && row.status === 'VERIFIED' && row.typeCode !== 'REPAIR_PATCH' ? [{
          id: row.defectId, code: displayCode(row.defectCode), label: row.typeName || row.typeCode || 'Lỗi mặt đường',
          href: pmLink('defects/' + encodeURIComponent(row.defectId) + '/verify', {}),
        }] : []
      }) }
    }
    case 'pendingResults': {
      const page = await readPm12('SearchOperationsResults', { ...input, canReview: true }, signal)
      return { nextCursor: page.nextCursor, items: (page.items ?? []).flatMap(row => {
        return row?.resultId && sameProject(row.projectId) && row.canReview && row.state === 'PENDING_PM' ? [{
          id: row.resultId, code: displayCode(row.resultCode), label: row.crewName || 'Kết quả hiện trường',
          href: row.taskId && pmLink('fast-track', { view: 'results', resultId: row.resultId, resultTaskId: row.taskId }),
        }] : []
      }) }
    }
    default: {
      const state = counter === 'returnedPackages' ? 'RETURNED' : counter === 'pendingApproval' ? 'SUBMITTED' : 'DISPATCHED'
      const page = await readPm12('SearchOperationsPackages', { ...input, state }, signal)
      return { nextCursor: page.nextCursor, items: (page.items ?? []).flatMap(row => {
        return row?.packageId && sameProject(row.projectId) && row.state === state &&
          (counter === 'returnedPackages' || row.waitingFor === 'SUPERVISOR') ? [{
            id: row.packageId, code: displayCode(row.packageCode),
            label: state === 'SUBMITTED' && isCount(row.revision) ? (row.revision > 1 ? 'Bản trình lại' : 'Bản trình lần đầu') : 'Gói sửa chữa',
            href: counter === 'returnedPackages' ? pmLink('proposals', { repairPackageId: row.packageId })
              : officePath('sup', (state === 'SUBMITTED' ? 'proposals/' : 'acceptance/') + encodeURIComponent(row.packageId),
                new URLSearchParams({ projectId, source: 'r4' })),
          }] : []
      }) }
    }
  }
}
