import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Bell, Check } from 'lucide-react'
import { notificationError, notificationService, type NotificationDto } from '../../api/services/notificationService'
import { reportingMenuService } from '../../api/services/reportingMenuService'
import { isCurrentNotificationScope, refreshNotificationInbox, useNotificationHead } from '../../hooks/useNotificationInbox'
import { notificationTime, notificationTitle } from '../../pages/(pm)/notifications/notificationLabels'
import { useToastStore } from '../../store/toastStore'
import { PanelButton } from '../ui/PanelKit'

export function NotificationBell({ inboxPath }: { inboxPath: string }) {
  const { head, page, queryKey } = useNotificationHead(true)
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const button = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLElement>(null)
  const markInFlight = useRef(false)
  const { key: locationKey } = useLocation()
  const recent = page?.items ?? []
  const visibleItems = unreadOnly ? recent.filter(item => !item.read) : recent
  const snapshot = head.isSuccess ? page : undefined
  const unreadCount = snapshot?.unreadCount
  const hasUnread = unreadCount !== undefined && unreadCount > 0
  const unreadStatus = unreadCount === undefined ? 'Chưa có số mục chưa đọc' : `${unreadCount} mục chưa đọc`
  const pendingBatch = open && isCurrentNotificationScope(queryKey) && notificationService.hasPendingBatch()
  const canMarkAll = pendingBatch || (hasUnread && !!snapshot?.serverTime)
  let emptyMessage = 'Chưa có thông báo gần đây.'
  if (unreadOnly) {
    if (hasUnread) emptyMessage = `Còn ${unreadCount} mục chưa đọc ngoài danh sách gần đây.`
    else if (unreadCount === 0) emptyMessage = 'Không có thông báo chưa đọc.'
    else emptyMessage = 'Danh sách gần đây không có mục chưa đọc. Chưa có số mục chưa đọc trong hộp thư.'
  }
  const [ , epoch, userId, role] = queryKey
  const projects = client.getQueryData<Awaited<ReturnType<typeof reportingMenuService.projects>>>(
    ['notification-projects', `${epoch}:${userId}:${role}`],
  )

  useEffect(() => { setOpen(false) }, [locationKey])
  useEffect(() => {
    if (!open) return
    popup.current?.focus()
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !popup.current?.contains(event.target) && !button.current?.contains(event.target)) setOpen(false)
    }
    const closeWithEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      setOpen(false)
      button.current?.focus()
    }
    const header = button.current?.closest('header')
    const observer = new MutationObserver(() => { if (header?.inert) setOpen(false) })
    if (header) observer.observe(header, { attributes: true, attributeFilter: ['inert'] })
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeWithEscape)
    return () => {
      observer.disconnect()
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeWithEscape)
    }
  }, [open])

  const markRead = async (item?: NotificationDto) => {
    const current = () => isCurrentNotificationScope(queryKey)
    if (markInFlight.current || !current() || (!item && !canMarkAll)) return
    markInFlight.current = true
    setBusy(true)
    setError('')
    let verifiedRead: NotificationDto | undefined
    try {
      if (item) {
        verifiedRead = await notificationService.markRead(item.id, item.version ?? '')
      } else {
        const updated = await notificationService.markAllRead(snapshot?.serverTime)
        if (current()) useToastStore.getState().show('success', `Đã đánh dấu ${updated} thông báo đã đọc.`, 'amber')
      }
    } catch (err) {
      if (current()) setError(notificationError(err))
    } finally {
      try {
        await refreshNotificationInbox(client, queryKey, verifiedRead)
      } finally {
        markInFlight.current = false
        if (current()) setBusy(false)
      }
    }
  }

  return <>
    <button
      ref={button}
      type="button"
      aria-label={`Thông báo. ${unreadStatus}`}
      aria-expanded={open}
      aria-controls={open ? 'recent-notifications' : undefined}
      onClick={() => setOpen(value => !value)}
      className="relative grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--foreground)] hover:border-[var(--border-strong)] hover:bg-[var(--hover-bg)] transition-colors"
    >
      <Bell size={18} aria-hidden="true" />
      {hasUnread && (
        <span
          className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-[var(--surface-raised)]"
          style={{ background: 'var(--cta-bg)' }}
        />
      )}
    </button>
    {open && (
      <section
        id="recent-notifications"
        ref={popup}
        tabIndex={-1}
        aria-label="Thông báo"
        className="absolute right-3 top-full z-[75] mt-2 flex max-h-[min(32rem,calc(100dvh-6rem))] w-[min(25rem,calc(100vw-1.5rem))] flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--foreground)] shadow-[var(--shadow-floating)] sm:right-6 focus:outline-none"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h2 className="text-base font-bold text-[var(--foreground)]">Thông báo</h2>
          <div className="flex gap-1 text-xs" aria-label="Lọc thông báo">
            {[false, true].map(unread => (
              <button
                key={String(unread)}
                type="button"
                aria-pressed={unreadOnly === unread}
                aria-label={unread ? `Chưa đọc. ${unreadStatus}` : undefined}
                className={`cursor-pointer rounded-lg px-2.5 py-1.5 font-semibold transition-colors ${
                  unreadOnly === unread
                    ? 'bg-[var(--accent-subtle)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--hover-bg)] hover:text-[var(--foreground)]'
                }`}
                onClick={() => setUnreadOnly(unread)}
              >
                {unread ? `Chưa đọc (${unreadCount ?? '—'})` : 'Tất cả'}
              </button>
            ))}
          </div>
        </div>
        <div className="px-4 pb-3">
          <PanelButton disabled={busy || !canMarkAll} onClick={() => markRead()}>
            {pendingBatch ? 'Đối soát đọc cả hộp thư' : 'Đánh dấu cả hộp thư đã đọc'}
          </PanelButton>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain border-y border-[var(--border-subtle)]">
          {head.isPending && (
            <p role="status" className="px-4 py-3 text-sm text-[var(--text-secondary)]">
              Đang tải thông báo…
            </p>
          )}
          {head.isError && (
            <div className="flex items-center justify-between gap-2 px-4 py-3 text-sm text-[var(--danger)]" role="alert">
              <p>Không tải được thông báo.</p>
              <PanelButton onClick={() => void head.refetch({ cancelRefetch: false })}>Tải lại</PanelButton>
            </div>
          )}
          {error && <p role="alert" className="px-4 py-2 text-sm text-[var(--danger)]">{error}</p>}
          {snapshot && visibleItems.length === 0 && (
            <p className="px-4 py-3 text-sm text-[var(--text-secondary)]">
              {emptyMessage}
            </p>
          )}
          {visibleItems.map(item => {
            const context = projects?.find(project => project.projectId === item.metadata?.projectId)?.name || item.metadata?.taskCode
            const title = notificationTitle(item.metadata ?? undefined)
            const pending = notificationService.hasPendingRead(item.id)
            return (
              <article
                key={item.id}
                className={`flex gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3 last:border-0 transition-colors ${
                  !item.read ? 'bg-[var(--surface-subtle)]' : ''
                }`}
              >
                <span
                  aria-label={item.read ? undefined : 'Chưa đọc'}
                  className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                  style={!item.read ? { background: 'var(--accent)' } : undefined}
                />
                <div className="min-w-0 flex-1 break-words">
                  <h3 className="text-sm font-semibold text-[var(--foreground)]">{title}</h3>
                  {item.message && item.message !== title && (
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">{item.message}</p>
                  )}
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    {[context, notificationTime(item.occurredAt)].filter(Boolean).join(' · ')}
                  </p>
                </div>
                {(!item.read || pending) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void markRead(item)}
                    aria-label={pending ? 'Đối soát trạng thái đọc' : 'Đánh dấu đã đọc'}
                    title={pending ? 'Đối soát trạng thái đọc' : 'Đánh dấu đã đọc'}
                    className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--accent-subtle)] hover:text-[var(--accent-ink)] disabled:opacity-50 transition-colors"
                  >
                    <Check size={16} aria-hidden="true" />
                  </button>
                )}
              </article>
            )
          })}
        </div>
        <Link
          to={inboxPath}
          onClick={() => setOpen(false)}
          className="px-4 py-3 text-center text-sm font-semibold text-[var(--accent-ink)] hover:underline"
        >
          Mở hộp thông báo
        </Link>
      </section>
    )}
  </>
}
