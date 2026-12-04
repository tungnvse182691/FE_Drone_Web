import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useBeforeUnload, useBlocker, useLocation, type Location } from 'react-router-dom'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'

type Guard = { dirty: boolean; busy: boolean; reportId?: string }
const CaseGuardContext = createContext<Map<symbol, Guard> | null>(null)

export function useCaseNavigationState(dirty: boolean, busy: boolean, reportId?: string) {
  const guards = useContext(CaseGuardContext)
  const key = useRef(Symbol())
  useLayoutEffect(() => {
    const id = key.current
    guards?.set(id, { dirty, busy, reportId })
    return () => { guards?.delete(id) }
  }, [guards, dirty, busy, reportId])
}

function leavesRecord(current: Location, next: Location, parameter: string) {
  const currentId = new URLSearchParams(current.search).get(parameter)
  const nextId = new URLSearchParams(next.search).get(parameter)
  return current.pathname !== next.pathname || currentId !== nextId
}

export function CaseNavigationGuard({ children, recordParameter = 'caseId' }: { children: ReactNode; recordParameter?: string }) {
  const guards = useRef(new Map<symbol, Guard>()).current
  const location = useLocation()
  const epoch = useAuthStore(state => state.authEpoch)
  const pendingNavigation = (next: Location) => {
    const leavingRecord = leavesRecord(location, next, recordParameter) ||
      recordParameter === 'repairPackageId' &&
      new URLSearchParams(location.search).get('projectId') !== new URLSearchParams(next.search).get('projectId')
    const currentReport = new URLSearchParams(location.search).get('reportId')
    const nextReport = new URLSearchParams(next.search).get('reportId')
    return [...guards.values()].filter(guard => leavingRecord ||
      guard.reportId && currentReport !== nextReport && guard.reportId !== nextReport)
  }
  const blocker = useBlocker(({ nextLocation }) => {
    if (useAuthStore.getState().authEpoch !== epoch) return false
    return pendingNavigation(nextLocation).some(guard => guard.dirty || guard.busy)
  })
  useLayoutEffect(() => {
    if (blocker.state !== 'blocked') return
    if (pendingNavigation(blocker.location).some(guard => guard.busy)) {
      blocker.reset()
      useToastStore.getState().show('info', 'Hồ sơ đang được cập nhật. Vui lòng đợi thao tác hoàn tất.')
    } else if (window.confirm('Bạn có thay đổi chưa lưu. Bỏ thay đổi và tiếp tục?')) {
      blocker.proceed()
    } else {
      blocker.reset()
    }
  }, [blocker])
  useBeforeUnload(event => {
    if (![...guards.values()].some(guard => guard.dirty || guard.busy)) return
    event.preventDefault()
    event.returnValue = ''
  })
  return <CaseGuardContext.Provider value={guards}>{children}</CaseGuardContext.Provider>
}
