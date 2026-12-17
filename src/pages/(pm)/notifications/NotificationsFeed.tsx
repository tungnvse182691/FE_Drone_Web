import React from 'react'
import { ChevronRight } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { EmptyState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { notificationService } from '../../../api/services/notificationService'
import type { NotificationItem } from './types'

interface NotificationsFeedProps {
  loading?: boolean
  error?: string
  busy?: boolean
  hasMore?: boolean
  filteredNotifications: NotificationItem[]
  onMarkAsRead: (id: string, e?: React.MouseEvent) => void
  onNavigateAction: (item: NotificationItem) => void
}

export const NotificationsFeed: React.FC<NotificationsFeedProps> = ({
  loading, error, busy, hasMore, filteredNotifications, onMarkAsRead, onNavigateAction,
}) => (
  <div>
    {loading && <SkeletonLayout variant="grid" />}
    {!loading && error && <p className="px-4 py-3 text-sm text-[var(--danger)]" role="alert">{error}</p>}
    {!loading && !error && !filteredNotifications.length && (
      <EmptyState title={hasMore ? "Chưa có thông báo phù hợp trong các dòng đã tải" : "Chưa có thông báo phù hợp"} icon="notifications_off" />
    )}
    {filteredNotifications.length > 0 && (
      <div className="office-support-row office-support-columns" aria-hidden="true">
        <span>STT</span><span>Thông báo</span><span>Thao tác</span>
      </div>
    )}
    {filteredNotifications.map((item, index) => (
      <article key={item.id} data-unread={!item.read || undefined} className="office-support-row">
        <span className={item.read ? 'office-support-number' : 'office-support-number office-support-unread'} aria-label={`STT ${index + 1}`}>{index + 1}</span>
        <div>
          <h3 className="office-support-title">{item.title}</h3>
          <div className="office-support-meta">
            {item.code && <span className="office-support-code">{item.code}</span>}
            {item.projectName && <span>{item.projectName}</span>}
            {item.sender && <span>{item.sender}</span>}
            <span>{item.timeAgo}</span>
          </div>
          {item.message !== item.title && <p className="mt-1 whitespace-pre-wrap text-xs text-[var(--text-secondary)]">{item.message}</p>}
        </div>
        <div className="office-support-actions">
          <span className={item.priority === 'HIGH' ? 'text-xs font-semibold text-[var(--warning)]' : 'text-xs text-[var(--text-secondary)]'}>
            {item.priority === 'HIGH' ? 'Ưu tiên cao' : item.priority === 'NORMAL' ? 'Ưu tiên thường' : 'Chưa xác định ưu tiên'}
          </span>
          {!item.read && <span className="text-xs font-semibold text-[var(--accent-ink)]">Chưa đọc</span>}
          <ArcButton id={'notification-row-' + item.id} type="button" size="sm" variant="secondary"
            onClick={() => onNavigateAction(item)}>
            Xem chi tiết <ChevronRight size={15} aria-hidden="true" />
          </ArcButton>
          {(!item.read || notificationService.hasPendingRead(item.id)) && (
            <ArcButton type="button" variant="secondary" size="sm" disabled={busy} onClick={() => onMarkAsRead(item.id)}>
              {notificationService.hasPendingRead(item.id) ? 'Đối soát trạng thái đọc' : 'Đánh dấu đã đọc'}
            </ArcButton>
          )}
        </div>
      </article>
    ))}
  </div>
)
