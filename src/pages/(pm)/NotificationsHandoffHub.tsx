import './dashboard/operationsDashboard.css'
import React, { useCallback, useState, useMemo, useRef, useEffect } from 'react'
import { useToastStore } from '../../store/toastStore'
import { notificationTitle, notificationLink } from './notifications/notificationLabels'
import { RoleCode } from '../../types/enums'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { mapConcurrent } from '../../utils/mapConcurrent'
import { useAuthStore } from '../../store/authStore'
import { NotificationItem } from './notifications/types'
import { notificationService, notificationError, type NotificationDto } from '../../api/services/notificationService'
import { NotificationFilters, type NotificationFilterValues } from './notifications/NotificationFilters'
import { RefreshCw } from 'lucide-react'
import { NoticeFeed } from '../../features/overview-v2/NoticeFeed'
import { officeDateTime, officeDisplayText } from '../../features/overview-v2/presentation'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { DutyPanel } from './notifications/DutyPanel'
import { notificationClockLink, notificationSourceLabel } from './notifications/notificationLabels'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { PageSubView } from '../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { ActionButton } from '@/components/arc/action-button/action-button'
import { type QueryFunctionContext, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { applyNotificationRead, refreshNotificationInbox } from '../../hooks/useNotificationInbox'
import { pm12InfiniteQueryOptions, selectPm12Session } from '../../api/pm12'
import { fieldTaskReadService } from '../../api/services/fieldTaskReadService'
import { repairWorkflowService } from '../../api/services/repairWorkflowService'
import { PanelButton } from '../../components/ui/PanelKit'
import { isAxiosError } from 'axios'
import { safetyResolutionService } from '../../api/services/repairSafetyService'

export type { NotificationItem }

interface NotificationVisit {
  session: string
  project: string | null
  id: string
  scrollY: number
  filters: NotificationFilterValues
  search: string
  sort: 'newest' | 'oldest'
  periodEnd: number
  revision: number
}

function lookupNote(error: unknown, subject: string) {
  const status = isAxiosError(error) ? error.response?.status : undefined
  if (status === 401) return `Phiên đăng nhập đã hết hạn khi tải ${subject}.`
  if (status === 403) return `Bạn không có quyền xem ${subject}.`
  if (status === 404 || status === 410) return `Không tìm thấy ${subject} trong phạm vi được phép xem.`
  return `Không tải được ${subject}. Mở lại chi tiết để thử lại.`
}

/**
 * Trung tâm thông báo (SUP-09 / PM-12): GET /notifications/operations (+ /notifications/{id}, /notifications/{id}/scope), POST /notifications/{id}/read, POST /notifications/read-batch.
 * Chỉ dùng trường BE trả; mức ưu tiên do máy chủ tính; người gửi/hạn lấy từ scope khi mở chi tiết.
 */
export const NotificationsHandoffHub: React.FC = () => {
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const [params] = useSearchParams()
  const requestedProject = params.get('projectId')
  const projectFilter = requestedProject?.toLowerCase() === 'all' ? null : requestedProject
  return <NotificationInbox key={JSON.stringify([authEpoch, user?.id, user?.role, projectFilter])} projectFilter={projectFilter} />
}

const NotificationInbox: React.FC<{ projectFilter: string | null }> = ({ projectFilter }) => {
  const user = useAuthStore((s) => s.user)
  const epoch = useAuthStore((s) => s.authEpoch)
  const sessionScope = `${epoch}:${user?.id}:${user?.role}`
  const location = useLocation()
  const navigate = useNavigate()
  const visit = location.state?.notificationVisit as NotificationVisit | undefined
  const activeVisit = visit?.session === sessionScope && visit.project === projectFilter ? visit : undefined
  const expanded = activeVisit?.id
  const latest = useRef(sessionScope); latest.current = sessionScope
  const mounted = useRef(false)
  const currentSession = () => {
    const state = useAuthStore.getState()
    return mounted.current && latest.current === sessionScope &&
      state.authEpoch === epoch && state.user?.id === user?.id && state.user?.role === user?.role
  }
  // Shared with the notifications badge so existing read actions also update its cache.
  const queryKey = ['notification-inbox', epoch, user?.id, user?.role] as const
  const client = useQueryClient()
  const [apiError, setApiError] = useState('')
  const [busy, setBusy] = useState(false)
  const submitGuard = useSubmitGuard()
  const [details, setDetails] = useState<Record<string, Pick<NotificationItem, 'scope' | 'projectName' | 'code' | 'actionUrl' | 'actionLabel' | 'safetyMeasure' | 'sourceNotes'>>>({})
  const [detailLoading, setDetailLoading] = useState('')
  const [detailError, setDetailError] = useState('')
  const pendingDetail = useRef<AbortController | null>(null)
  const [filters, setFilters] = useState<NotificationFilterValues>(activeVisit?.filters ?? { priority: 'ALL', unreadOnly: false, period: 'ALL' })
  const [searchQuery, setSearchQuery] = useState(activeVisit?.search ?? '')
  const [searchDraft, setSearchDraft] = useState(searchQuery)
  const [sort, setSort] = useState<'newest' | 'oldest'>(activeVisit?.sort ?? 'newest')
  const { priority: priorityFilter, unreadOnly, period } = filters
  const show = useToastStore(state => state.show)
  const [detailNotification, setDetailNotification] = useState<NotificationDto | null>(null)
  const detailPanel = useRef<HTMLDivElement>(null)
  const returnToRow = useRef<{ id: string; scrollY: number } | null>(null)
  const role = user?.role
  const [periodEnd, setPeriodEnd] = useState(activeVisit?.periodEnd ?? Date.now)
  const periodHours = Number(period) || 0
  const [revision, setRevision] = useState(activeVisit?.revision ?? 0)
  const session = selectPm12Session(useAuthStore.getState())
  const allowed = role === RoleCode.PROJECT_MANAGER || role === RoleCode.SUPERVISOR
  const options = pm12InfiniteQueryOptions(allowed ? session : null, 'ListOperationsNotifications', {
    projectId: projectFilter || undefined, search: searchQuery, read: unreadOnly ? false : undefined, sort,
    from: periodHours ? new Date(periodEnd - periodHours * 3600000).toISOString() : undefined,
    to: periodHours ? new Date(periodEnd).toISOString() : undefined,
  })
  const head = useInfiniteQuery({
    queryKey: [...options.queryKey, revision] as const,
    enabled: options.enabled === true,
    retry: options.retry,
    initialPageParam: options.initialPageParam,
    getNextPageParam: options.getNextPageParam,
    queryFn: (context: QueryFunctionContext<readonly unknown[], string | undefined>) =>
      options.queryFn!({ ...context, queryKey: options.queryKey }),
    select: data => {
      const rows = new Map<string, NotificationDto>()
      for (const page of data.pages) {
        if (!Array.isArray(page.items)) throw new Error('Danh sách thông báo sai cấu trúc.')
        for (const { id, read, occurredAt, metadata, ...fields } of page.items) {
          if (!id || typeof read !== 'boolean' || !occurredAt || !fields.version) {
            throw new Error('Thông báo thiếu ID, trạng thái hoặc phiên bản.')
          }
          if (!rows.has(id)) rows.set(id, {
            ...fields, id, read, occurredAt,
            metadata: metadata ? {
              eventCode: metadata.eventCode ?? null, senderKind: metadata.senderKind ?? null,
              projectId: metadata.projectId ?? null, taskId: metadata.taskId ?? null,
              taskProjectId: metadata.taskProjectId ?? null, taskCode: metadata.taskCode ?? null,
              datasetId: metadata.datasetId ?? null, assessmentId: metadata.assessmentId ?? null,
            } : null,
          })
        }
      }
      const next = data.pages.at(-1)?.nextCursor
      const first = data.pages[0]
      const count = first?.unreadCount
      return {
        items: [...rows.values()],
        asOf: first?.asOf && Number.isFinite(Date.parse(first.asOf)) ? first.asOf : undefined,
        unreadCount: typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 ? count : undefined,
        repeatedCursor: !!next && data.pageParams.includes(next),
      }
    },
  })
  const items = head.isError ? [] : head.data?.items ?? []
  const hasNextPage = head.hasNextPage
  const repeatedCursor = head.data?.repeatedCursor
  const refresh = async () => {
    await client.cancelQueries({ queryKey: options.queryKey.slice(0, 5) })
    if (!currentSession()) return
    setPeriodEnd(Date.now())
    setRevision(n => n + 1)
    await refreshNotificationInbox(client, queryKey)
  }
  const basePath = role === RoleCode.SUPERVISOR ? '/sup' : '/pm'
  const projectQuery = useQuery({
    ...projectCatalogQuery(epoch, user?.id, user?.role),
    enabled: allowed && !!session,
    retry: false,
  })
  const projectCatalog = useMemo(
    () => projectQuery.data?.map((project) => ({ projectId: project.id, name: project.name })),
    [projectQuery.data],
  )
  const projectNames = new Map(projectCatalog?.map((project) => [project.projectId, project.name]))
  const mapNotification = (n: NotificationDto, detail?: typeof details[string]): NotificationItem => {
    const identity = detail?.scope ?? n.metadata ?? undefined
    const projectName = n.metadata?.projectId ? projectNames.get(n.metadata.projectId) : undefined
    return {
      ...detail,
      id: n.id,
      title: notificationTitle(identity),
      message: officeDisplayText(n.message) ?? 'Chưa có nội dung thông báo.',
      sender: identity?.senderKind === 'SYSTEM' && identity.eventCode ? 'Hệ thống' : '',
      code: officeDisplayText(detail?.scope ? detail.code : n.metadata?.taskCode),
      projectName: officeDisplayText(projectName) ?? officeDisplayText(detail?.projectName),
      priority: n.priority === 'HIGH' || n.priority === 'NORMAL' ? n.priority : 'UNKNOWN',
      read: n.read,
      timeAgo: officeDateTime(n.occurredAt),
      version: n.version || undefined,
    }
  }
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; pendingDetail.current?.abort() }
  }, [])
  const notifications = items.map(item => mapNotification(item, details[item.id]))
  const handleMarkAsRead = async (id: string) => {
    const target = expanded === id && detailNotification?.id === id
      ? mapNotification(detailNotification, details[id])
      : notifications.find(item => item.id === id)
    if (!target || !allowed || !currentSession() || !submitGuard.acquire()) return
    const detailRequest = pendingDetail.current
    setBusy(true); setApiError('')
    try {
      const verified = await notificationService.markRead(id, target.version || '')
      if (!currentSession()) return
      await client.cancelQueries({ queryKey })
      if (currentSession()) {
        setDetailNotification(previous => previous?.id === id ? verified : previous)
        applyNotificationRead(client, queryKey, verified)
        await refresh()
      }
    } catch (error) {
      if (currentSession()) {
        setApiError(notificationError(error))
        await refresh()
        if (expanded === id && detailRequest && pendingDetail.current === detailRequest &&
            !detailRequest.signal.aborted && currentSession()) {
          void readDetailRef.current(id)
        }
      }
      throw error
    } finally {
      submitGuard.release()
      if (currentSession()) setBusy(false)
    }
  }
  const batchProject = projectFilter || undefined
  const pendingBatch = allowed && notificationService.hasPendingBatch(batchProject)
  const handleMarkAllAsRead = async () => {
    if (!allowed || !currentSession() || !submitGuard.acquire()) return
    setBusy(true); setApiError('')
    try {
      const updated = await notificationService.markAllRead(head.data?.asOf, batchProject)
      if (currentSession()) show('success', 'Đã đánh dấu ' + updated + ' thông báo đã đọc.', 'amber')
    } catch (error) {
      if (currentSession()) setApiError(notificationError(error))
      throw error
    }
    finally {
      try {
        if (currentSession()) await refresh()
      } finally {
        submitGuard.release()
        if (currentSession()) setBusy(false)
      }
    }
  }
  useEffect(() => {
    if (!activeVisit) return
    returnToRow.current = { id: activeVisit.id, scrollY: activeVisit.scrollY }
    detailPanel.current?.focus({ preventScroll: true })
  }, [activeVisit])

  useEffect(() => {
    if (activeVisit || !returnToRow.current || head.isPending) return
    const { id, scrollY } = returnToRow.current
    returnToRow.current = null
    const trigger = document.getElementById('notification-row-' + id)
    const target = trigger ?? document.getElementById('notifications-inbox-title')
    target?.focus({ preventScroll: true })
    window.scrollTo(0, scrollY)
  }, [activeVisit, head.isPending])

  const closeDetail = useCallback(() => {
    pendingDetail.current?.abort()
    navigate(-1)
  }, [navigate])
  const handleNavigateAction = (item: NotificationItem) => {
    const notificationVisit: NotificationVisit = {
      session: sessionScope, project: projectFilter, id: item.id, scrollY: window.scrollY,
      filters, search: searchQuery, sort, periodEnd, revision,
    }
    navigate({ pathname: location.pathname, search: location.search }, { state: { notificationVisit } })
  }
  const readDetail = async (id: string) => {
    pendingDetail.current?.abort()
    setDetailError('')
    setDetailNotification(null)
    setDetails(previous => {
      const next = { ...previous }
      delete next[id]
      return next
    })
    const controller = new AbortController()
    pendingDetail.current = controller
    setDetailLoading(id)
    const current = () => !controller.signal.aborted && currentSession()
    try {
      const signal = controller.signal
      const [notification, scope] = await Promise.all([
        notificationService.detail(id, signal),
        notificationService.scope(id, signal),
      ])
      if (!current()) return
      setDetailNotification(notification)
      const metadata = notification.metadata
      const taskCode = metadata?.taskId && metadata.taskId === scope.taskId && metadata.taskProjectId === scope.taskProjectId
        && metadata.taskCode?.trim() ? metadata.taskCode : undefined
      const hasAssessment = scope.sourceKind === 'SurveyTask' && scope.eventCode === 'survey.dataset.assessed.v1' &&
        !!scope.datasetId && !!scope.assessmentId
      const actionUrl = notificationLink(scope, basePath)
      const detail: typeof details[string] = {
        scope, actionUrl, code: taskCode,
        actionLabel: actionUrl && scope.sourceKind === 'SurveyTask'
          ? hasAssessment && role === RoleCode.PROJECT_MANAGER ? 'Mở đánh giá bộ dữ liệu' : scope.datasetId ? 'Mở bộ dữ liệu khảo sát' : 'Mở nhiệm vụ khảo sát'
          : actionUrl && scope.sourceKind === 'FieldObservation'
            ? 'Mở lỗi phát sinh hiện trường'
            : actionUrl && ['FieldTask', 'FieldInspectionTask', 'RepairWork'].includes(scope.sourceKind || '')
              ? 'Mở nhiệm vụ hiện trường' : undefined,
      }
      const [projectResult, taskResult, safetyResult] = await Promise.allSettled([
        scope.projectId
          ? client
              .fetchQuery(projectCatalogQuery(epoch, user?.id, user?.role))
              .then((rows) => rows.map((p) => ({ projectId: p.id, name: p.name })))
          : undefined,
        !metadata && scope.taskId && scope.taskProjectId && ['FieldTask','FieldInspectionTask','RepairWork'].includes(scope.sourceKind || '')
          ? fieldTaskReadService.detail(scope.taskProjectId, scope.taskId, signal) : undefined,
        scope.sourceKind === 'TemporarySafetyMeasure' && scope.projectId
          ? (async (projectId: string) => {
              const contexts = await safetyResolutionService.contexts(projectId, signal)
              const matches = contexts.filter(row => row.safetyContext.measureId === scope.sourceId)
              if (matches.length !== 1) return undefined
              const { packageId, itemId, measureId } = matches[0].safetyContext
              if (!packageId || !itemId || !current()) return undefined
              return (await safetyResolutionService.read(projectId, packageId, itemId, measureId, signal)).data
            })(scope.projectId)
          : undefined,
      ])
      if (!current()) return
      const notes: string[] = []
      const resolved = { ...detail, sourceNotes: notes }
      const verifiedProject = !scope.projectId || (projectResult.status === 'fulfilled' &&
        projectResult.value?.some(row => row.projectId === scope.projectId))
      if (projectResult.status === 'rejected') notes.push(lookupNote(projectResult.reason, 'tên dự án'))
      else if (scope.projectId) {
        const project = projectResult.value?.find(row => row.projectId === scope.projectId)
        if (typeof project?.name === 'string' && project.name.trim()) resolved.projectName = project.name
        if (!project) notes.push('Danh sách dự án được phép xem không có hồ sơ dự án của thông báo này.')
        else if (!resolved.projectName) notes.push('Dự án chưa có tên để hiển thị.')
      }
      if (taskResult.status === 'rejected') notes.push(lookupNote(taskResult.reason, 'mã nhiệm vụ'))
      else if (taskResult.value) {
        const task = taskResult.value
        resolved.code = task.id === scope.taskId && task.projectId === scope.taskProjectId && task.taskCode?.trim() ? task.taskCode : undefined
        if (!resolved.code) notes.push(task.id === scope.taskId && task.projectId === scope.taskProjectId
          ? 'Nhiệm vụ chưa có mã nghiệp vụ.' : 'Nhiệm vụ tải được không khớp thông báo.')
      }
      if (scope.sourceKind === 'TemporarySafetyMeasure') {
        if (safetyResult.status === 'rejected') notes.push(lookupNote(safetyResult.reason, 'biện pháp an toàn'))
        else {
          resolved.safetyMeasure = safetyResult.value
          if (!resolved.safetyMeasure) notes.push(scope.projectId
            ? 'Chưa có tham chiếu gói và hạng mục khớp với biện pháp trong vòng đời dự án.'
            : 'Thông báo chưa có dự án để mở biện pháp an toàn.')
        }
        if (!scope.deadlines?.some(row => row.clockId)) notes.push('Thông báo chưa có thời hạn liên kết.')
      }
      if (verifiedProject && scope.projectId && scope.sourceKind === 'RepairWork' && scope.eventCode &&
        ['review.supervisor_required.v1', 'repair.work.submitted.v1', 'repair.work.fast_track_confirmed.v1'].includes(scope.eventCode)) {
        const project = scope.projectId
        try {
          const transferred = await repairWorkflowService.transferredIn(project, signal)
          const transfer = transferred.find(row => row.currentRepairItemId === scope.sourceId)
          const packages = transfer ? [{id: transfer.packageId}] : await repairWorkflowService.packages(project, signal)
          let matchedPkgId: string | null = null
          let matchedTarget: { id: string; state: string } | null = null
          await mapConcurrent(
            packages,
            3,
            async (pkg) => {
              if (!current() || matchedTarget) return
              const rows = await repairWorkflowService.items(project, pkg.id, signal)
              const target = rows.find((row) => row.id === scope.sourceId)
              if (target && !matchedTarget) {
                matchedPkgId = pkg.id
                matchedTarget = target
              }
            },
            signal,
          )
          if (matchedTarget && matchedPkgId) {
            const target: { id: string; state: string } = matchedTarget
            const approval = scope.eventCode === 'review.supervisor_required.v1' && target.state === 'AwaitingApproval'
            const path = approval ? 'proposals' : 'acceptance'
            if (approval || ['Submitted','Reviewed','Confirmed','CorrectionRequired'].includes(target.state)) {
              resolved.actionUrl = `${basePath}/${path}/${matchedPkgId}?${new URLSearchParams({projectId:project,itemId:target.id})}`
              resolved.actionLabel = approval ? 'Mở đề xuất hạng mục' : 'Mở hạng mục nghiệm thu'
            }
          }
          if (resolved.actionUrl === actionUrl) notes.push('Chưa tìm thấy hạng mục ở trạng thái có thể mở từ thông báo.')
        } catch (error) {
          notes.push(lookupNote(error, 'hạng mục sửa chữa'))
        }
      }
      if (!verifiedProject) {
        resolved.actionUrl = undefined
        resolved.actionLabel = undefined
      }
      if (current()) setDetails(previous => ({ ...previous, [id]: resolved }))
    } catch(error) { if(current())setDetailError(notificationError(error)) }
    finally { if(current())setDetailLoading('') }
  }
  const readDetailRef = useRef(readDetail)
  readDetailRef.current = readDetail
  useEffect(() => {
    if (!expanded) return
    void readDetailRef.current(expanded)
    return () => { pendingDetail.current?.abort() }
  }, [expanded])

  const hasScopedFilters = searchQuery !== '' || periodHours > 0
  const hasFilters = hasScopedFilters || unreadOnly || priorityFilter !== 'ALL'
  const applyFilters = (next: NotificationFilterValues) => {
    if (next.period !== period) setPeriodEnd(Date.now())
    if (next.period !== period || next.unreadOnly !== unreadOnly) setRevision(n => n + 1)
    setFilters(next)
  }
  const filtered = notifications.filter(n => priorityFilter === 'ALL' || n.priority === priorityFilter)
  const unreadCount = head.isSuccess ? head.data.unreadCount : undefined
  const selectedItem = expanded && detailNotification?.id === expanded
    ? mapNotification(detailNotification, details[expanded])
    : notifications.find(item => item.id === expanded)

  if (!allowed || !session) return <p role="alert">Bạn không có quyền xem thông báo.</p>

  return (
    <div className="pm-office office-notification-page operations-dashboard" data-testid="notifications-hub">
      {!expanded && <header className="operations-heading">
        <div>
          <h1>Thông báo</h1>
          <p className="operations-context">
            {role === RoleCode.SUPERVISOR ? 'Các cập nhật dành cho Giám sát' : 'Các cập nhật dành cho Quản lý dự án'}
          </p>
        </div>
        <div className="operations-actions">
          <button type="button" className="btn" disabled={head.isFetching || busy}
            onClick={() => { setApiError(''); void refresh() }}>
            <RefreshCw size={15} aria-hidden="true" /> Tải lại
          </button>
          {(pendingBatch || (head.isSuccess && head.data.asOf && (unreadCount !== 0 || hasScopedFilters))) &&
            <ActionButton
              label={pendingBatch ? 'Đối soát đọc tất cả' : projectFilter ? 'Đánh dấu đã đọc toàn bộ dự án' : 'Đánh dấu tất cả đã đọc'}
              pendingLabel="Đang đánh dấu..."
              successLabel="Đã đọc tất cả"
              onAction={handleMarkAllAsRead}
              disabled={busy}
            />}
        </div>
      </header>}

      {expanded ? (
        <PageSubView
          breadcrumbs={[
            { label: 'Trung tâm thông báo', onClick: closeDetail },
            { label: selectedItem?.code || selectedItem?.title || 'Chi tiết thông báo' }
          ]}
          title={selectedItem?.title ?? 'Chi tiết thông báo'}
          subtitle={selectedItem ? `${selectedItem.projectName ? `${selectedItem.projectName} · ` : ''}${selectedItem.timeAgo}` : undefined}
          backLabel="Quay lại hộp thư thông báo"
          onBack={closeDetail}
          actions={
            selectedItem && (!selectedItem.read || notificationService.hasPendingRead(selectedItem.id)) ? (
              <ActionButton
                label={notificationService.hasPendingRead(selectedItem.id) ? 'Đối soát trạng thái đọc' : 'Đánh dấu đã đọc'}
                pendingLabel="Đang lưu..."
                successLabel="Đã đọc"
                onAction={async () => { await handleMarkAsRead(selectedItem.id) }}
                disabled={busy}
              />
            ) : undefined
          }
        >
          <div ref={detailPanel} tabIndex={-1} className="operations-panel office-notice-detail space-y-4 text-xs p-6">
            {apiError && <p role="alert" className="text-[var(--danger)]">{apiError}</p>}
            {detailError && <div className="space-y-2">
              <p role="alert" className="text-[var(--danger)]">{detailError}</p>
              <PanelButton onClick={() => { void readDetail(expanded) }}>Tải lại chi tiết</PanelButton>
            </div>}
            {!selectedItem && !detailError && <p role="status">Đang tải chi tiết thông báo…</p>}
            {selectedItem && <>
            <div className="flex flex-wrap gap-2">
              <span className={`px-2.5 py-0.5 rounded-full font-semibold border ${
                selectedItem.priority === 'HIGH'
                  ? 'bg-orange-500/15 text-orange-700 border-orange-500/30'
                  : 'bg-[var(--surface-muted)] border-[var(--border)] text-[var(--foreground)]'
              }`}>
                {selectedItem.priority === 'HIGH' ? 'Ưu tiên cao' : selectedItem.priority === 'NORMAL' ? 'Ưu tiên thường' : 'Chưa xác định ưu tiên'}
              </span>
              {selectedItem.code && <span className="font-mono font-semibold px-2.5 py-0.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)]">{selectedItem.code}</span>}
            </div>
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{selectedItem.message}</p>
            <div className="space-y-2 border-t border-[var(--border)] pt-3">
              {detailLoading === selectedItem.id && <p role="status">Đang tải hồ sơ nguồn…</p>}
              {selectedItem.sourceNotes?.map(note => <p key={note} className="text-[var(--text-secondary)]">{note}</p>)}
              {notificationSourceLabel(selectedItem.scope) && <p className="text-[var(--text-secondary)]">{notificationSourceLabel(selectedItem.scope)}</p>}
              {selectedItem.safetyMeasure && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-1.5">
                  <p className="font-semibold text-[var(--accent-ink)]">Biện pháp an toàn</p>
                  {selectedItem.safetyMeasure.installedAt && <p>Lắp đặt · {officeDateTime(selectedItem.safetyMeasure.installedAt)}</p>}
                  {selectedItem.safetyMeasure.firstCheckDueAt && <p>Hạn kiểm tra đầu · {officeDateTime(selectedItem.safetyMeasure.firstCheckDueAt)}</p>}
                  {selectedItem.safetyMeasure.checks?.map(check => (
                    <p key={check.id} className="whitespace-pre-wrap break-words">
                      Kiểm tra · {officeDateTime(check.at)}{check.findings ? ` · ${check.findings}` : ''}
                    </p>
                  ))}
                  {selectedItem.safetyMeasure.warnings?.map(warning => (
                    <p key={warning.id} className="whitespace-pre-wrap break-words">
                      Cảnh báo{warning.originalDueAt ? ` · Hạn gốc ${officeDateTime(warning.originalDueAt)}` : ''}{warning.reason ? ` · ${warning.reason}` : ''}
                    </p>
                  ))}
                </div>
              )}
              {selectedItem.scope?.deadlines?.map((deadline, index) => (
                <p key={deadline.clockId || index}>
                  {deadline.completedAt ? 'Hoàn tất' : 'Hạn xử lý'} · {officeDateTime(deadline.completedAt || deadline.dueAt)}
                  {selectedItem.scope?.sourceKind === 'TemporarySafetyMeasure' && selectedItem.scope.projectId && projectQuery.isSuccess && projectNames.has(selectedItem.scope.projectId) && deadline.clockId && (
                    <> · <Link className="font-semibold text-[var(--accent-ink)] underline" to={notificationClockLink(basePath, selectedItem.scope.projectId, deadline.clockId)}>Xem thời hạn</Link></>
                  )}
                </p>
              ))}
              {selectedItem.actionUrl && detailLoading !== selectedItem.id ? (
                <div className="pt-2">
                  <Link className="btn office-notice-source" to={selectedItem.actionUrl}>
                    {selectedItem.actionLabel || 'Mở hồ sơ nguồn'}
                  </Link>
                </div>
              ) : !detailError && !selectedItem.safetyMeasure && !selectedItem.sourceNotes?.length && detailLoading !== selectedItem.id && (
                <p className="text-[var(--text-muted)]">Chưa có liên kết hồ sơ nguồn.</p>
              )}
            </div>
            </>}
          </div>
        </PageSubView>
      ) : (
        <>
          <section aria-labelledby="notifications-inbox-title" className="operations-panel office-notifications"
            aria-busy={head.isFetching}>
            <div className="operations-panel-head office-notice-summary">
              <h2 id="notifications-inbox-title" tabIndex={-1}>Hộp thông báo</h2>
              {unreadCount !== undefined && <span className="office-unread-count" data-unread={unreadCount > 0}>
                <strong>{unreadCount}</strong> {hasScopedFilters ? 'chưa đọc trong kết quả' : 'chưa đọc'}
              </span>}
            </div>
            <div className="office-notice-tools">
              <form id="notice-form" onSubmit={event => {
                event.preventDefault()
                const search = searchDraft.trim()
                if (search === searchQuery) return
                setSearchQuery(search)
                setRevision(n => n + 1)
              }}>
                <input type="search" name="q" aria-label="Tìm thông báo"
                  placeholder="Tìm theo thông báo, mã hoặc dự án" maxLength={255}
                  className="operations-filter" value={searchDraft}
                  onChange={event => setSearchDraft(event.target.value)} />
                <button type="submit" className="btn">Tìm</button>
                <label className="office-notice-unread-filter">
                  <input type="checkbox" id="only-new" checked={unreadOnly}
                    onChange={event => applyFilters({ ...filters, unreadOnly: event.target.checked })} />
                  Chưa đọc
                </label>
                <select className="operations-filter" aria-label="Sắp xếp thông báo" value={sort}
                  onChange={event => {
                    setSort(event.target.value === 'oldest' ? 'oldest' : 'newest')
                    setRevision(n => n + 1)
                  }}>
                  <option value="newest">Mới nhất trước</option>
                  <option value="oldest">Cũ nhất trước</option>
                </select>
              </form>
              <NotificationFilters value={filters} onApply={applyFilters} />
            </div>
            {hasFilters && <p className="operations-message">
              Đánh dấu tất cả áp dụng cho {projectFilter ? 'toàn dự án' : 'toàn hộp thư'}.
              {priorityFilter !== 'ALL' && ' Lọc mức ưu tiên trong phần đã tải.'}
            </p>}
            {projectQuery.isError && <p className="operations-message" role="status">{lookupNote(projectQuery.error, 'tên dự án')}</p>}
            <NoticeFeed items={filtered} pending={head.isPending}
              error={apiError || (head.error ? notificationError(head.error) : repeatedCursor ? 'Máy chủ trả trang đã đọc. Hãy tải lại.' : '')}
              busy={busy} filtered={hasFilters} hasMore={hasNextPage}
              hasPendingRead={id => notificationService.hasPendingRead(id)}
              onRead={id => { void handleMarkAsRead(id).catch(() => {}) }} onOpen={handleNavigateAction} />
            {hasNextPage && !repeatedCursor && (
              <ArcButton type="button" variant="secondary" size="sm" className="office-notice-more"
                disabled={head.isFetching || busy || head.isError}
                onClick={() => void head.fetchNextPage({ cancelRefetch: false })}>
                {head.isFetchingNextPage ? 'Đang tải…' : 'Tải thêm thông báo'}
              </ArcButton>
            )}
          </section>
          <aside aria-label="Tiếp nhận và phân công" className="min-w-0">
            <DutyPanel key={sessionScope} projects={projectCatalog} projectError={projectQuery.isError ? lookupNote(projectQuery.error, 'danh sách dự án') : ''} onRetryProjects={() => { void projectQuery.refetch() }} />
          </aside>
        </>
      )}
    </div>
  )
}

export default NotificationsHandoffHub
