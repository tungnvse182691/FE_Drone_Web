import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { EmptyState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { notificationService } from '../../../api/services/notificationService'
import type { NotificationItem } from './types'

interface NotificationsFeedProps {
  loading?: boolean
  error?: string
  detailLoading?: string
  detailError?: string
  busy?: boolean
  basePath: string
  expanded: string | null
  filteredNotifications: NotificationItem[]
  codeLabels: ReadonlyMap<string, string>
  onMarkAsRead: (id: string, e?: React.MouseEvent) => void
  onNavigateAction: (item: NotificationItem) => void
}

export const NotificationsFeed: React.FC<NotificationsFeedProps> = ({
  loading, error, busy, expanded, filteredNotifications, codeLabels, onMarkAsRead, onNavigateAction,
}) => (
  <div className="min-w-0 space-y-3">
    {loading && <SkeletonLayout variant="grid" />}
    {!loading && error && (
      <div className="rg-holo-card p-4 text-sm text-rose-400 border border-rose-500/30" role="alert">
        {error}
      </div>
    )}
    {!loading && !error && !filteredNotifications.length && (
      <EmptyState title="Chưa có thông báo phù hợp" icon="notifications_off" />
    )}
    {filteredNotifications.map(item => (
      <article key={item.id} className={`rg-holo-card rg-list-card min-w-0 space-y-2.5 rounded-[20px] p-5 transition-colors ${!item.read ? 'border-[#f97316]/45 bg-[var(--accent-subtle)]/35' : ''}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="min-w-0 break-words text-sm font-bold">{item.title}</h2>
          <span className="text-xs opacity-65 font-mono">{item.timeAgo}</span>
        </div>
        <div className="flex flex-wrap gap-2 text-xs opacity-80">
          <span className={item.priority === 'HIGH' ? 'font-semibold text-orange-400' : undefined}>
            {item.priority === 'HIGH' ? 'Ưu tiên cao' : item.priority === 'NORMAL' ? 'Ưu tiên thường' : 'Chưa xác định ưu tiên'}
          </span>
          {!item.read && <span className="font-semibold text-orange-400">· Chưa đọc</span>}
          {item.projectName && <span className="break-words">· {item.projectName}</span>}
          {item.code && <span className="break-all font-mono font-semibold text-orange-400" title={item.code}>{codeLabels.get(item.code)}</span>}
          {item.sender && <span>· {item.sender}</span>}
        </div>
        {item.message !== item.title && <p className="whitespace-pre-wrap break-words text-xs opacity-80">{item.message}</p>}
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          {(!item.read || notificationService.hasPendingRead(item.id)) && (
            <ArcButton type="button" variant="secondary" size="sm" disabled={busy} onClick={() => onMarkAsRead(item.id)}>
              {notificationService.hasPendingRead(item.id) ? 'Đối soát trạng thái đọc' : 'Đánh dấu đã đọc'}
            </ArcButton>
          )}
          <ArcButton type="button" size="sm" variant={expanded === item.id ? 'secondary' : 'primary'} onClick={() => onNavigateAction(item)}>
            {expanded === item.id ? 'Đang mở' : 'Xem chi tiết'}
          </ArcButton>
        </div>
      </article>
    ))}
  </div>
)
