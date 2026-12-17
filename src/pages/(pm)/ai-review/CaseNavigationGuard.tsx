import { createContext, useContext, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useBeforeUnload, useBlocker, useLocation, type Location } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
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
  const blockedEpochRef = useRef<number | null>(null)

  const pendingNavigation = (next: Location) => {
    const leavingRecord = leavesRecord(location, next, recordParameter) ||
      (recordParameter === 'repairPackageId' &&
        new URLSearchParams(location.search).get('projectId') !== new URLSearchParams(next.search).get('projectId'))
    const currentParams = new URLSearchParams(location.search)
    const nextParams = new URLSearchParams(next.search)
    const currentReport = currentParams.get('reportId')
    const nextReport = nextParams.get('reportId')
    const changesOperationsSelection = recordParameter === 'caseId' && currentParams.get('record') === 'operations' &&
      ['record', 'reportId', 'pointId', 'historicalRecord', 'projectId'].some(key => currentParams.get(key) !== nextParams.get(key))
    return [...guards.values()].filter(guard =>
      leavingRecord || changesOperationsSelection || (guard.reportId && currentReport !== nextReport && guard.reportId !== nextReport),
    )
  }

  const blocker = useBlocker(({ nextLocation }) => {
    if (useAuthStore.getState().authEpoch !== epoch) return false
    return pendingNavigation(nextLocation).some(guard => guard.dirty || guard.busy)
  })

  const isBusyBlocked =
    blocker.state === 'blocked' && pendingNavigation(blocker.location).some(guard => guard.busy)

  useLayoutEffect(() => {
    if (blocker.state !== 'blocked') {
      blockedEpochRef.current = null
      return
    }
    if (blockedEpochRef.current === null) {
      blockedEpochRef.current = epoch
    }
    if (isBusyBlocked) {
      blocker.reset()
      useToastStore.getState().show('info', 'Hồ sơ đang được cập nhật. Vui lòng đợi thao tác hoàn tất.')
    }
  }, [blocker, epoch, isBusyBlocked])

  // Do not trap session expiry / logout / account switch behind a pending navigation prompt.
  useEffect(() => {
    if (
      blocker.state === 'blocked' &&
      blockedEpochRef.current !== null &&
      epoch !== blockedEpochRef.current
    ) {
      blocker.proceed()
    }
  }, [blocker, epoch])

  useBeforeUnload(event => {
    if (![...guards.values()].some(guard => guard.dirty || guard.busy)) return
    event.preventDefault()
    event.returnValue = ''
  })

  const showDirtyPrompt = blocker.state === 'blocked' && !isBusyBlocked

  return (
    <CaseGuardContext.Provider value={guards}>
      {children}
      <AppDialog
        open={showDirtyPrompt}
        onOpenChange={(open) => {
          if (!open && blocker.state === 'blocked') blocker.reset()
        }}
        title="Rời khỏi hồ sơ hiện tại?"
        description="Bạn có thay đổi chưa lưu trong biểu mẫu hiện tại."
        size="sm"
        footer={
          <>
            <ArcButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                if (blocker.state === 'blocked') blocker.reset()
              }}
            >
              Ở lại
            </ArcButton>
            <ArcButton
              type="button"
              variant="danger"
              size="sm"
              onClick={() => {
                if (blocker.state === 'blocked') blocker.proceed()
              }}
            >
              Bỏ thay đổi &amp; tiếp tục
            </ArcButton>
          </>
        }
      >
        <div className="flex items-start gap-3 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-subtle)] p-3 text-xs text-[var(--foreground)]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--warning)]" aria-hidden="true" />
          <p className="leading-relaxed">
            Bạn có thay đổi chưa lưu. Bỏ thay đổi và tiếp tục?
          </p>
        </div>
      </AppDialog>
    </CaseGuardContext.Provider>
  )
}
