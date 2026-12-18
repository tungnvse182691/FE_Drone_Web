import { ChevronRight, Mail, MailOpen } from 'lucide-react'
import type { NotificationItem } from '../../pages/(pm)/notifications/types'

type NoticeFeedProps = {
  items: NotificationItem[]
  pending: boolean
  error?: string
  busy: boolean
  filtered: boolean
  hasMore: boolean
  hasPendingRead: (id: string) => boolean
  onOpen: (item: NotificationItem) => void
  onRead: (id: string) => void
}

export function NoticeFeed({ items, pending, error, busy, filtered, hasMore, hasPendingRead, onOpen, onRead }: NoticeFeedProps) {
  return <>
    {pending && <p className="operations-message" role="status">Đang tải thông báo…</p>}
    {error && <p className="operations-message office-notice-error" role="alert">{error}</p>}
    {!pending && !error && items.length === 0 && (
      <p className="office-notice-empty" role="status">
        {hasMore ? 'Chưa có thông báo phù hợp trong phần đã tải.'
          : filtered ? 'Không có thông báo phù hợp với bộ lọc.' : 'Chưa có thông báo.'}
      </p>
    )}
    {items.length > 0 && <>
      <div className="operations-column-label office-notice-columns" aria-hidden="true">STT</div>
      <ol className="operations-rows office-notice-list">
        {items.map((item, index) => {
          const Icon = item.read ? MailOpen : Mail
          const reconcile = hasPendingRead(item.id)
          const priority = item.priority === 'HIGH' ? 'Ưu tiên cao'
            : item.priority === 'NORMAL' ? 'Ưu tiên thường' : undefined
          return <li key={item.id} className={item.read ? undefined : 'unread'}>
            <button type="button" id={'notification-row-' + item.id}
              className={'work-row office-notice-row' + (item.read ? '' : ' unread')}
              onClick={() => onOpen(item)}>
              <span className="pm-stt">{String(index + 1).padStart(2, '0')}</span>
              <span className="office-notice-icon"><Icon size={17} aria-hidden="true" /></span>
              <span className="office-notice-copy">
                <strong>{item.title}</strong>
                <span className="office-notice-meta">
                  {item.code && <span className="font-mono">{item.code}</span>}
                  {item.projectName && <span>{item.projectName}</span>}
                  <span>{item.timeAgo}</span>
                  <span className="office-read">{item.read ? 'Đã đọc' : 'Chưa đọc'}</span>
                </span>
                {item.message !== item.title && <span className="office-notice-message">{item.message}</span>}
              </span>
              {priority && <span className="office-notice-priority" data-high={item.priority === 'HIGH'}>{priority}</span>}
              <ChevronRight size={16} aria-hidden="true" />
            </button>
            {(!item.read || reconcile) && <button type="button" className="btn office-notice-read" disabled={busy}
              aria-label={(reconcile ? 'Đối soát trạng thái đọc' : 'Đánh dấu đã đọc') + ' · ' + item.title}
              onClick={() => onRead(item.id)}>
              {reconcile ? 'Đối soát trạng thái đọc' : 'Đánh dấu đã đọc'}
            </button>}
          </li>
        })}
      </ol>
    </>}
  </>
}
