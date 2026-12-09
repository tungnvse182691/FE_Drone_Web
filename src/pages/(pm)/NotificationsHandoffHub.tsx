import { shortDisplayCodes } from '../../utils/shortDisplayCodes'
import React, { useState, useMemo, useRef, useEffect } from 'react'
import { useToastStore } from '../../store/toastStore'
import { notificationTitle, notificationTime, notificationLink, localizeNotificationMessage } from './notifications/notificationLabels'
import { RoleCode } from '../../types/enums'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { mapConcurrent } from '../../utils/mapConcurrent'
import { useAuthStore } from '../../store/authStore'
import { NotificationItem, NotificationPriorityFilter } from './notifications/types'
import { notificationService, notificationError, type NotificationDto } from '../../api/services/notificationService'
import { NotificationsFeed } from './notifications/NotificationsFeed'
import { DutyPanel } from './notifications/DutyPanel'
import { notificationClockLink, notificationSourceLabel } from './notifications/notificationLabels'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/ui/PageHeader'
import { PageSubView } from '../../components/ui/PageSubView'
import { RgCheckbox, RgSearchField, RgSelect } from '../../components/ui/FormControls'
import { Button as ArcButton } from '@/components/arc/button/button'
import { ActionButton } from '@/components/arc/action-button/action-button'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { applyNotificationRead, useNotificationInbox } from '../../hooks/useNotificationInbox'
import { fieldTaskReadService } from '../../api/services/fieldTaskReadService'
import { repairWorkflowService } from '../../api/services/repairWorkflowService'
import { PanelButton } from '../../components/ui/PanelKit'
import { isAxiosError } from 'axios'
import { safetyResolutionService } from '../../api/services/repairSafetyService'

export type { NotificationItem }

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
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  return <NotificationInbox key={JSON.stringify([authEpoch,user?.id,user?.role])} />
}

const NotificationInbox: React.FC = () => {
  const user = useAuthStore((s) => s.user)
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
  const [urlParams] = useSearchParams()
  const hasDutyParams = Boolean(urlParams.get('dutyProject') || urlParams.get('clockId') || urlParams.get('digestId'))
  const [activeTab, setActiveTab] = useState<'feed' | 'duty'>(hasDutyParams ? 'duty' : 'feed')
  useEffect(() => {
    if (hasDutyParams) setActiveTab('duty')
  }, [hasDutyParams])
  const show = useToastStore(state => state.show)
  const [expanded, setExpanded] = useState<string | null>(null)
  const role = user?.role
  const basePath = role === RoleCode.SUPERVISOR ? '/sup' : '/pm'
  const projectQuery = useQuery({
    ...projectCatalogQuery(epoch, user?.id, user?.role),
    enabled: !!user?.id,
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
    const localized = localizeNotificationMessage(n.message, identity)
    return {
      ...detail,
      id: n.id,
      title: notificationTitle(identity),
      message: localized.text,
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
    } finally {
      if (currentSession()) setBusy(false)
    }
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
          : actionUrl && scope.sourceKind === 'FieldObservation'
            ? 'Mở lỗi phát sinh hiện trường'
            : actionUrl && ['FieldTask', 'FieldInspectionTask', 'RepairWork'].includes(scope.sourceKind || '')
              ? 'Mở nhiệm vụ hiện trường' : undefined,
      }
      setDetails(previous => ({ ...previous, [item.id]: detail }))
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
      if(current())setDetails(previous => ({...previous,[item.id]:resolved}))
    } catch(error) { if(current())setDetailError(notificationError(error)) }
    finally { if(current())setDetailLoading('') }
  }

  const codeLabels = useMemo(() => shortDisplayCodes(notifications.flatMap(item => item.code ? [item.code] : []), 'TASK'), [notifications])
  const filtered = useMemo(() => notifications.filter((n) => {
    if (priorityFilter !== 'ALL' && n.priority !== priorityFilter) return false
    if (unreadOnly && n.read) return false
    const q = searchQuery.trim().toLowerCase()
    return !q || [n.message, n.title, n.code, n.code ? codeLabels.get(n.code) : undefined, n.projectName].some(value => value?.toLowerCase().includes(q))
  }), [notifications, priorityFilter, unreadOnly, searchQuery, codeLabels])
  const unreadCount = notifications.filter((n) => !n.read).length
  const selectedItem = expanded ? filtered.find((n) => n.id === expanded) || notifications.find((n) => n.id === expanded) : undefined

  return (
    <div className="space-y-5" data-testid="notifications-hub">
      <PageHeader
        title="Thông báo"
        subtitle={
          head.isSuccess
            ? `${unreadCount} chưa đọc / ${notifications.length} thông báo đã tải`
            : undefined
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <ArcButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={head.isFetching || history.isFetching || busy}
              onClick={() => { setApiError(''); void refresh() }}
            >
              Tải lại
            </ArcButton>
            <ActionButton
              label={notificationService.hasPendingBatch() ? 'Đối soát đọc tất cả' : 'Đánh dấu tất cả đã đọc'}
              pendingLabel="Đang đánh dấu..."
              successLabel="Đã đọc tất cả"
              onAction={async () => { await handleMarkAllAsRead() }}
              disabled={busy || (!notificationService.hasPendingBatch() && (!head.isSuccess || (unreadCount === 0 && !hasNextPage)))}
            />
          </div>
        }
      />

      {selectedItem ? (
        <PageSubView
          breadcrumbs={[
            { label: 'Trung tâm thông báo', onClick: () => setExpanded(null) },
            { label: (selectedItem.code && codeLabels.get(selectedItem.code)) || selectedItem.title }
          ]}
          title={selectedItem.title}
          subtitle={`${selectedItem.projectName ? `${selectedItem.projectName} · ` : ''}${selectedItem.timeAgo}`}
          backLabel="Quay lại hộp thư thông báo"
          onBack={() => setExpanded(null)}
          actions={
            (!selectedItem.read || notificationService.hasPendingRead(selectedItem.id)) ? (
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
          <div className="rg-holo-card p-6 space-y-4 text-xs">
            <div className="flex flex-wrap gap-2">
              <span className={`px-2.5 py-0.5 rounded-full font-semibold border ${
                selectedItem.priority === 'HIGH'
                  ? 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30'
                  : 'bg-[var(--surface-muted)] border-[var(--border)] text-[var(--foreground)]'
              }`}>
                {selectedItem.priority === 'HIGH' ? 'Ưu tiên cao' : selectedItem.priority === 'NORMAL' ? 'Ưu tiên thường' : 'Chưa xác định ưu tiên'}
              </span>
              {selectedItem.code && <span className="font-mono font-semibold px-2.5 py-0.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)]" title={selectedItem.code}>{codeLabels.get(selectedItem.code)}</span>}
            </div>
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{selectedItem.message}</p>
            <div className="space-y-2 border-t border-[var(--border)] pt-3">
              {detailLoading === selectedItem.id && <p role="status">Đang tải hồ sơ nguồn…</p>}
              {detailError && <p role="alert" className="text-rose-600 dark:text-rose-400">{detailError}</p>}
              {selectedItem.sourceNotes?.map(note => <p key={note} className="text-[var(--text-secondary)]">{note}</p>)}
              {notificationSourceLabel(selectedItem.scope) && <p className="text-[var(--text-secondary)]">{notificationSourceLabel(selectedItem.scope)}</p>}
              {selectedItem.safetyMeasure && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-1.5">
                  <p className="font-semibold text-[var(--accent-ink)]">Biện pháp an toàn</p>
                  {selectedItem.safetyMeasure.installedAt && <p>Lắp đặt · {notificationTime(selectedItem.safetyMeasure.installedAt)}</p>}
                  {selectedItem.safetyMeasure.firstCheckDueAt && <p>Hạn kiểm tra đầu · {notificationTime(selectedItem.safetyMeasure.firstCheckDueAt)}</p>}
                  {selectedItem.safetyMeasure.checks?.map(check => (
                    <p key={check.id} className="whitespace-pre-wrap break-words">
                      Kiểm tra · {notificationTime(check.at)}{check.findings ? ` · ${check.findings}` : ''}
                    </p>
                  ))}
                  {selectedItem.safetyMeasure.warnings?.map(warning => (
                    <p key={warning.id} className="whitespace-pre-wrap break-words">
                      Cảnh báo{warning.originalDueAt ? ` · Hạn gốc ${notificationTime(warning.originalDueAt)}` : ''}{warning.reason ? ` · ${warning.reason}` : ''}
                    </p>
                  ))}
                </div>
              )}
              {selectedItem.scope?.deadlines?.map((deadline, index) => (
                <p key={deadline.clockId || index}>
                  {deadline.completedAt ? 'Hoàn tất' : 'Hạn xử lý'} · {notificationTime(deadline.completedAt || deadline.dueAt)}
                  {selectedItem.scope?.sourceKind === 'TemporarySafetyMeasure' && selectedItem.scope.projectId && deadline.clockId && (
                    <> · <Link className="font-semibold text-[var(--accent-ink)] underline" to={notificationClockLink(basePath, selectedItem.scope.projectId, deadline.clockId)}>Xem thời hạn</Link></>
                  )}
                </p>
              ))}
              {selectedItem.actionUrl && detailLoading !== selectedItem.id ? (
                <div className="pt-2">
                  <Link to={selectedItem.actionUrl}>
                    <ArcButton type="button" size="sm">
                      {selectedItem.actionLabel || 'Mở hồ sơ nguồn'}
                    </ArcButton>
                  </Link>
                </div>
              ) : !detailError && !selectedItem.safetyMeasure && !selectedItem.sourceNotes?.length && detailLoading !== selectedItem.id && (
                <p className="text-[var(--text-muted)]">Chưa có liên kết hồ sơ nguồn.</p>
              )}
            </div>
          </div>
        </PageSubView>
      ) : (
        <>
          <div className="rg-holo-card p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div role="tablist" aria-label="Phân mục thông báo" className="inline-flex items-center gap-1.5">
              <ArcButton
                type="button"
                role="tab"
                aria-selected={activeTab === 'feed'}
                size="sm"
                variant={activeTab === 'feed' ? 'primary' : 'secondary'}
                onClick={() => setActiveTab('feed')}
              >
                Hộp thư thông báo ({notifications.length})
              </ArcButton>
              <ArcButton
                type="button"
                role="tab"
                aria-selected={activeTab === 'duty'}
                size="sm"
                variant={activeTab === 'duty' ? 'primary' : 'secondary'}
                onClick={() => setActiveTab('duty')}
              >
                Tiếp nhận &amp; Phân công nghiệp vụ
              </ArcButton>
            </div>
            <span className="text-[var(--text-muted)]">
              {unreadCount > 0 ? `${unreadCount} thông báo chưa đọc` : 'Đã đọc hết thông báo đã tải'}
            </span>
          </div>

          {activeTab === 'feed' ? (
            <>
              <div className="rg-holo-card p-4 flex flex-wrap items-center gap-3 text-xs">
                <RgSearchField
                  aria-label="Tìm trong thông báo đã tải"
                  placeholder="Tìm theo nội dung, tên dự án, mã nhiệm vụ..."
                  value={searchQuery}
                  onValueChange={setSearchQuery}
                  className="w-72 max-w-full"
                />
                <div className="w-44">
                  <RgSelect
                    hideLabel
                    label="Lọc theo ưu tiên"
                    value={priorityFilter}
                    onValueChange={(val) => setPriorityFilter(val as NotificationPriorityFilter)}
                    options={[
                      { value: 'ALL', label: 'Mọi mức ưu tiên' },
                      { value: 'HIGH', label: 'Ưu tiên cao' },
                      { value: 'NORMAL', label: 'Ưu tiên thường' },
                      { value: 'UNKNOWN', label: 'Chưa xác định' },
                    ]}
                  />
                </div>
                <RgCheckbox
                  checked={unreadOnly}
                  onCheckedChange={() => setUnreadOnly(!unreadOnly)}
                  label="Chỉ chưa đọc"
                />
                {projectQuery.isError && <span className="text-rose-600 dark:text-rose-400" role="status">{lookupNote(projectQuery.error, 'tên dự án')}</span>}
              </div>
              <section aria-label="Thông báo đã nhận" className="min-w-0 space-y-3">
                <NotificationsFeed basePath={basePath} expanded={expanded} loading={loading} error={apiError || (head.error || history.error ? 'Không tải được thông báo. Vui lòng thử lại.' : repeatedCursor ? 'Máy chủ trả trang đã đọc. Hãy tải lại.' : '')} detailLoading={detailLoading} detailError={detailError} busy={busy} filteredNotifications={filtered} codeLabels={codeLabels} onMarkAsRead={handleMarkAsRead} onNavigateAction={handleNavigateAction} />
                {hasNextPage && !repeatedCursor && (
                  <ArcButton type="button" variant="secondary" size="sm" disabled={history.isFetching || busy} onClick={() => void loadMore()}>
                    Tải thêm thông báo
                  </ArcButton>
                )}
              </section>
            </>
          ) : (
            <section aria-label="Tiếp nhận và phân công" className="min-w-0">
              <DutyPanel key={sessionScope} projects={projectCatalog} projectError={projectQuery.isError ? lookupNote(projectQuery.error, 'danh sách dự án') : ''} onRetryProjects={() => { void projectQuery.refetch() }} />
            </section>
          )}
        </>
      )}
    </div>
  )
}

export default NotificationsHandoffHub
