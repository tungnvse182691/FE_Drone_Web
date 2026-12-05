import React, { useState, useMemo, useRef, useEffect } from 'react'
import { useToastStore } from '../../store/toastStore'
import { notificationTitle, notificationTime, notificationLink } from './notifications/notificationLabels'
import { RoleCode } from '../../types/enums'
import { reportingMenuService } from '../../api/services/reportingMenuService'
import { useAuthStore } from '../../store/authStore'
import { NotificationItem, NotificationPriorityFilter } from './notifications/types'
import { notificationService, notificationError, type NotificationDto } from '../../api/services/notificationService'
import { NotificationsFeed } from './notifications/NotificationsFeed'
import { DutyPanel } from './notifications/DutyPanel'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { applyNotificationRead, notificationHeadQuery, useNotificationInbox } from '../../hooks/useNotificationInbox'
import { warmOfficeQuery } from '../../api/officeWarmup'
import { fieldTaskReadService } from '../../api/services/fieldTaskReadService'
import { repairWorkflowService } from '../../api/services/repairWorkflowService'
import { PanelButton } from '../../components/ui/PanelKit'
import { isAxiosError } from 'axios'
import { safetyResolutionService } from '../../api/services/repairSafetyService'

export type { NotificationItem }

export function warmOfficeMenu(signal: AbortSignal) {
  const { authEpoch, user } = useAuthStore.getState()
  return warmOfficeQuery(notificationHeadQuery(authEpoch, user?.id, user?.role), signal)
}

function lookupNote(error: unknown, subject: string) {
  const status = isAxiosError(error) ? error.response?.status : undefined
  if (status === 401) return `Phiên đăng nhập đã hết hạn khi tải ${subject}.`
  if (status === 403) return `Bạn không có quyền xem ${subject}.`
  if (status === 404 || status === 410) return `Không tìm thấy ${subject} trong phạm vi được phép xem.`
  return `Không tải được ${subject}. Mở lại chi tiết để thử lại.`
}

/**
 * Trung tâm thông báo (SUP-09 / PM-12): GET /notifications (+ /{id}, /{id}/scope), POST /notifications/{id}/read, POST /notifications/read-batch.
 * Chỉ dùng trường BE trả; mức ưu tiên do máy chủ tính; người gửi/hạn lấy từ scope khi mở chi tiết.
 */
export const NotificationsHandoffHub: React.FC = () => {
  const {user, authEpoch} = useAuthStore()
  return <NotificationInbox key={JSON.stringify([authEpoch,user?.id,user?.role])} />
}

const NotificationInbox: React.FC = () => {
  const { user } = useAuthStore()
  const epoch = useAuthStore((s) => s.authEpoch)
  const sessionScope = `${epoch}:${user?.id}:${user?.role}`
  const latest = useRef(sessionScope); latest.current = sessionScope
  const mounted = useRef(false)
  const currentSession = () => {
    const state = useAuthStore.getState()
    return mounted.current && latest.current === sessionScope &&
      state.authEpoch === epoch && state.user?.id === user?.id && state.user?.role === user?.role
  }
  const { queryKey, head, page, history, items, repeatedCursor, hasNextPage, loadMore, refresh } = useNotificationInbox()
  const client = useQueryClient()
  const loading = head.isPending
  const [apiError, setApiError] = useState('')
  const [busy, setBusy] = useState(false)
  const [details, setDetails] = useState<Record<string, Pick<NotificationItem, 'scope' | 'projectName' | 'code' | 'actionUrl' | 'actionLabel' | 'safetyMeasure' | 'sourceNotes'>>>({})
  const [detailLoading, setDetailLoading] = useState('')
  const [detailError, setDetailError] = useState('')
  const pendingDetail = useRef<AbortController | null>(null)
  const [priorityFilter, setPriorityFilter] = useState<NotificationPriorityFilter>('ALL')
  const [searchQuery, setSearchQuery] = useState(''), [unreadOnly, setUnreadOnly] = useState(false)
  const show = useToastStore(state => state.show)
  const [expanded, setExpanded] = useState<string | null>(null)
  const role = user?.role
  const basePath = role === RoleCode.SUPERVISOR ? '/sup' : '/pm'
  const projectQuery = useQuery({
    queryKey: ['notification-projects', sessionScope], staleTime: 30_000, retry: false,
    queryFn: ({ signal }) => reportingMenuService.projects(signal, { requireName: false }),
    refetchOnMount: 'always',
  })
  const projectCatalog = projectQuery.isFetchedAfterMount && projectQuery.isSuccess ? projectQuery.data : undefined
  const projectNames = new Map(projectCatalog?.map(project => [project.projectId, project.name]))
  const mapNotification = (n: NotificationDto, detail?: typeof details[string]): NotificationItem => {
    const identity = detail?.scope ?? n.metadata ?? undefined
    const projectName = n.metadata?.projectId ? projectNames.get(n.metadata.projectId) : undefined
    return {
      ...detail,
      id: n.id,
      title: notificationTitle(identity),
      message: n.message ?? 'Chưa có nội dung thông báo.',
      sender: identity?.senderKind === 'SYSTEM' && identity.eventCode ? 'Hệ thống' : '',
      code: detail?.scope ? detail.code : n.metadata?.taskCode?.trim() ? n.metadata.taskCode : undefined,
      projectName: projectName?.trim() ? projectName : detail?.projectName,
      priority: n.priority === 'HIGH' || n.priority === 'NORMAL' ? n.priority : 'UNKNOWN',
      read: n.read,
      timeAgo: notificationTime(n.occurredAt),
      version: n.version || undefined,
    }
  }
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; pendingDetail.current?.abort() }
  }, [])
  const notifications = items.map(item => mapNotification(item, details[item.id]))
  const handleMarkAsRead = async (id: string) => {
    const target = notifications.find(item => item.id === id)
    if (!target || busy) return
    setBusy(true); setApiError('')
    try {
      const verified = await notificationService.markRead(id, target.version || '')
      if (!currentSession()) return
      await client.cancelQueries({ queryKey })
      if (currentSession()) applyNotificationRead(client, queryKey, verified)
    } catch (error) {
      if (currentSession()) { setApiError(notificationError(error)); await refresh() }
    } finally { if (currentSession()) setBusy(false) }
  }
  const handleMarkAllAsRead = async () => {
    if (busy) return
    setBusy(true); setApiError('')
    try {
      const updated = await notificationService.markAllRead(page?.serverTime)
      if (currentSession()) show('success', 'Đã đánh dấu ' + updated + ' thông báo đã đọc.', 'amber')
    } catch (error) { if (currentSession()) setApiError(notificationError(error)) }
    finally { if (currentSession()) { await refresh(); if (currentSession()) setBusy(false) } }
  }
  const handleNavigateAction = async (item: NotificationItem) => {
    pendingDetail.current?.abort()
    setDetailError(''); setDetailLoading('')
    if (expanded === item.id) { setExpanded(null); return }
    setExpanded(item.id)
    setDetails(previous => {
      const next = { ...previous }
      delete next[item.id]
      return next
    })
    const controller = new AbortController()
    pendingDetail.current = controller
    setDetailLoading(item.id)
    const current = () => !controller.signal.aborted && currentSession()
    try {
      const signal = controller.signal
      const [notification, scope] = await Promise.all([
        notificationService.detail(item.id, signal),
        notificationService.scope(item.id, signal),
      ])
      if (!current()) return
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
          : actionUrl && ['FieldTask', 'FieldInspectionTask', 'RepairWork'].includes(scope.sourceKind || '')
            ? 'Mở nhiệm vụ hiện trường' : undefined,
      }
      setDetails(previous => ({ ...previous, [item.id]: detail }))
      const [projectResult, taskResult, safetyResult] = await Promise.allSettled([
        scope.projectId ? client.fetchQuery({
          queryKey: ['notification-projects', sessionScope], staleTime: 30_000, retry: false,
          queryFn: ({ signal: querySignal }) => reportingMenuService.projects(querySignal, { requireName: false }),
        }) : undefined,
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
      if (scope.projectId && scope.sourceKind === 'RepairWork' && scope.eventCode &&
        ['review.supervisor_required.v1', 'repair.work.submitted.v1', 'repair.work.fast_track_confirmed.v1'].includes(scope.eventCode)) {
        const project = scope.projectId
        try {
          const transferred = await repairWorkflowService.transferredIn(project, signal)
          const transfer = transferred.find(row => row.currentRepairItemId === scope.sourceId)
          const packages = transfer ? [{id: transfer.packageId}] : await repairWorkflowService.packages(project, signal)
          for (const pkg of packages) {
            if (!current()) return
            const rows = await repairWorkflowService.items(project, pkg.id, signal)
            const target = rows.find(row => row.id === scope.sourceId)
            if (!target) continue
            const approval = scope.eventCode === 'review.supervisor_required.v1' && target.state === 'AwaitingApproval'
            const path = approval ? 'proposals' : 'acceptance'
            if (approval || ['Submitted','Reviewed','Confirmed','CorrectionRequired'].includes(target.state)) {
              resolved.actionUrl = `${basePath}/${path}/${pkg.id}?${new URLSearchParams({projectId:project,itemId:target.id})}`
              resolved.actionLabel = approval ? 'Mở đề xuất hạng mục' : 'Mở hạng mục nghiệm thu'
            }
            break
          }
          if (resolved.actionUrl === actionUrl) notes.push('Chưa tìm thấy hạng mục ở trạng thái có thể mở từ thông báo.')
        } catch (error) {
          notes.push(lookupNote(error, 'hạng mục sửa chữa'))
        }
      }
      if(current())setDetails(previous => ({...previous,[item.id]:resolved}))
    } catch(error) { if(current())setDetailError(notificationError(error)) }
    finally { if(current())setDetailLoading('') }
  }

  const filtered = useMemo(() => notifications.filter((n) => {
    if (priorityFilter !== 'ALL' && n.priority !== priorityFilter) return false
    if (unreadOnly && n.read) return false
    const q = searchQuery.trim().toLowerCase()
    return !q || [n.message, n.title, n.code, n.projectName].some(value => value?.toLowerCase().includes(q))
  }), [notifications, priorityFilter, unreadOnly, searchQuery])
  const unreadCount = notifications.filter((n) => !n.read).length

  return (
    <div className="space-y-5" data-testid="notifications-hub">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#241D19]">Trung tâm thông báo</h1>
          {head.isSuccess && <p className="text-xs text-slate-500 mt-1">{unreadCount} chưa đọc / {notifications.length} thông báo đã tải</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <PanelButton disabled={head.isFetching || history.isFetching || busy} onClick={() => { setApiError(''); void refresh() }}>Tải lại</PanelButton>
          <PanelButton variant="primary" disabled={busy || (!notificationService.hasPendingBatch() && (!head.isSuccess || (unreadCount === 0 && !hasNextPage)))} onClick={() => { void handleMarkAllAsRead() }}>{notificationService.hasPendingBatch() ? 'Đối soát đọc tất cả' : 'Đánh dấu tất cả đã đọc'}</PanelButton>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <input aria-label="Tìm trong thông báo đã tải" className="rg-field !w-64 max-w-full" placeholder="Tìm trong thông báo đã tải" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
        <select aria-label="Lọc theo ưu tiên" className="rg-field !w-auto" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value as NotificationPriorityFilter)}>
          <option value="ALL">Mọi mức ưu tiên</option><option value="HIGH">Cao</option><option value="NORMAL">Thường</option><option value="UNKNOWN">Chưa xác định</option>
        </select>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={unreadOnly} onChange={() => setUnreadOnly(!unreadOnly)} />Chỉ chưa đọc</label>
        <span className="text-slate-500">Tìm theo nội dung, tên dự án và mã hiện có</span>
        {projectQuery.isError && <span className="text-rose-700" role="status">{lookupNote(projectQuery.error, 'tên dự án')}</span>}
      </div>
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-label="Thông báo đã nhận" className="min-w-0 space-y-3">
          <NotificationsFeed basePath={basePath} expanded={expanded} loading={loading} error={apiError || (head.error || history.error ? 'Không tải được thông báo. Vui lòng thử lại.' : repeatedCursor ? 'Máy chủ trả trang đã đọc. Hãy tải lại.' : '')} detailLoading={detailLoading} detailError={detailError} busy={busy} filteredNotifications={filtered} onMarkAsRead={handleMarkAsRead} onNavigateAction={handleNavigateAction} />
          {hasNextPage && !repeatedCursor && <PanelButton disabled={history.isFetching || busy} onClick={() => void loadMore()}>Tải thêm thông báo</PanelButton>}
        </section>
        <aside aria-label="Tiếp nhận và phân công" className="min-w-0">
          <DutyPanel key={sessionScope} projects={projectCatalog} projectError={projectQuery.isError ? lookupNote(projectQuery.error, 'danh sách dự án') : ''} onRetryProjects={() => { void projectQuery.refetch() }} />
        </aside>
      </div>
    </div>
  )
}

export default NotificationsHandoffHub
