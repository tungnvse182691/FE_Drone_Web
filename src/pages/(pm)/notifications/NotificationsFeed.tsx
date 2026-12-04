import React from 'react'
import { Link } from 'react-router-dom'
import { PanelButton } from '../../../components/ui/PanelKit'
import { notificationClockLink, notificationSourceLabel, notificationTime } from './notificationLabels'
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
  onMarkAsRead: (id: string, e?: React.MouseEvent) => void
  onNavigateAction: (item: NotificationItem) => void
}

export const NotificationsFeed: React.FC<NotificationsFeedProps> = ({
  loading, error, detailLoading, detailError, busy, basePath, expanded, filteredNotifications, onMarkAsRead, onNavigateAction,
}) => (
  <div className="min-w-0 divide-y divide-brand-border rounded-xl border border-brand-border bg-brand-surface">
    {(loading || error) && <p className="px-4 py-3 text-sm" role={error ? 'alert' : 'status'}>
      {error || 'Đang tải thông báo…'}
    </p>}
    {!loading && !error && !filteredNotifications.length && <p className="px-4 py-3 text-sm">Chưa có thông báo phù hợp.</p>}
    {filteredNotifications.map(item => (
      <article key={item.id} className={`min-w-0 space-y-2 px-4 py-3 first:rounded-t-xl last:rounded-b-xl ${!item.read ? 'bg-brand-surfaceAlt/70' : ''}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="min-w-0 break-words text-sm font-bold text-brand-dark">{item.title}</h2>
          <span className="text-xs text-slate-500">{item.timeAgo}</span>
        </div>
        <div className="flex flex-wrap gap-2 text-xs text-slate-600">
          <span className={item.priority === 'HIGH' ? 'font-semibold text-amber-800' : undefined}>
            {item.priority === 'HIGH' ? 'Ưu tiên cao' : item.priority === 'NORMAL' ? 'Ưu tiên thường' : 'Chưa xác định ưu tiên'}
          </span>
          {!item.read && <span className="font-semibold text-amber-800">Chưa đọc</span>}
          {item.projectName && <span className="break-words">{item.projectName}</span>}
          {item.code && <span className="break-all font-semibold">{item.code}</span>}
          {item.sender && <span>{item.sender}</span>}
        </div>
        {item.message !== item.title && <p className="whitespace-pre-wrap break-words text-xs text-slate-700">{item.message}</p>}
        {expanded === item.id && <div className="space-y-1 border-t border-brand-border pt-2 text-xs">
          {detailLoading === item.id && <p role="status">Đang tải hồ sơ nguồn…</p>}
          {detailError && <p role="alert" className="text-rose-700">{detailError}</p>}
          {item.sourceNotes?.map(note => <p key={note} className="text-slate-600">{note}</p>)}
          {notificationSourceLabel(item.scope) && <p>{notificationSourceLabel(item.scope)}</p>}
          {item.safetyMeasure && <details className="rounded-lg border border-brand-border p-2">
            <summary className="cursor-pointer font-semibold">Xem biện pháp an toàn</summary>
            <div className="mt-2 space-y-1">
              {item.safetyMeasure.installedAt && <p>Lắp đặt · {notificationTime(item.safetyMeasure.installedAt)}</p>}
              {item.safetyMeasure.firstCheckDueAt && <p>Hạn kiểm tra đầu · {notificationTime(item.safetyMeasure.firstCheckDueAt)}</p>}
              {item.safetyMeasure.checks?.map(check => <p key={check.id} className="whitespace-pre-wrap break-words">Kiểm tra · {notificationTime(check.at)}{check.findings ? ` · ${check.findings}` : ''}</p>)}
              {item.safetyMeasure.warnings?.map(warning => <p key={warning.id} className="whitespace-pre-wrap break-words">Cảnh báo{warning.originalDueAt ? ` · Hạn gốc ${notificationTime(warning.originalDueAt)}` : ''}{warning.reason ? ` · ${warning.reason}` : ''}</p>)}
            </div>
          </details>}
          {item.scope?.deadlines?.map((deadline, index) => (
            <p key={deadline.clockId || index}>{deadline.completedAt ? 'Hoàn tất' : 'Hạn xử lý'} · {notificationTime(deadline.completedAt || deadline.dueAt)}
              {item.scope?.sourceKind === 'TemporarySafetyMeasure' && item.scope.projectId && deadline.clockId &&
                <> · <Link className="font-semibold text-[#8F7212] underline" to={notificationClockLink(basePath, item.scope.projectId, deadline.clockId)}>Xem thời hạn</Link></>}
            </p>
          ))}
          {item.actionUrl && detailLoading !== item.id ? <Link className="font-semibold text-[#8F7212] underline" to={item.actionUrl}>{item.actionLabel || 'Mở hồ sơ nguồn'}</Link>
            : !detailError && !item.safetyMeasure && !item.sourceNotes?.length && detailLoading !== item.id && <p className="text-slate-600">Chưa có liên kết hồ sơ nguồn.</p>}
        </div>}
        <div className="flex flex-wrap justify-end gap-2">
          {(!item.read || notificationService.hasPendingRead(item.id)) && <PanelButton disabled={busy} onClick={() => onMarkAsRead(item.id)}>
            {notificationService.hasPendingRead(item.id) ? 'Đối soát trạng thái đọc' : 'Đánh dấu đã đọc'}
          </PanelButton>}
          <PanelButton aria-expanded={expanded === item.id} onClick={() => onNavigateAction(item)}>
            {expanded === item.id ? 'Thu gọn' : 'Xem chi tiết'}
          </PanelButton>
        </div>
      </article>
    ))}
  </div>
)
