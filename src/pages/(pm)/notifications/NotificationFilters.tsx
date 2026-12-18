import { useEffect, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { ControlDialog } from '../../(sup)/system-control/ControlDialog'
import { RgCheckbox } from '../../../components/ui/FormControls'
import type { NotificationPriorityFilter } from './types'

export interface NotificationFilterValues {
  priority: NotificationPriorityFilter
  unreadOnly: boolean
  period: string
}

const defaults: NotificationFilterValues = { priority: 'ALL', unreadOnly: false, period: 'ALL' }

export function NotificationFilters({ value, onApply }: {
  value: NotificationFilterValues
  onApply: (value: NotificationFilterValues) => void
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const open = location.state?.notificationFilters === true
  const [draft, setDraft] = useState<{ visit: string; value: NotificationFilterValues } | null>(null)
  const current = draft?.visit === location.key ? draft.value : value
  const updateDraft = (value: NotificationFilterValues) => setDraft({ visit: location.key, value })
  useEffect(() => {
    if (!open) setDraft(null)
  }, [open])
  const close = () => {
    setDraft(null)
    navigate(-1)
  }
  const count = Number(value.priority !== 'ALL') + Number(value.unreadOnly) + Number(value.period !== 'ALL')

  return (
    <>
      <Button type="button" variant="secondary" size="sm" aria-haspopup="dialog" aria-expanded={open} onClick={() => {
        setDraft(null)
        navigate({ pathname: location.pathname, search: location.search }, { state: { notificationFilters: true } })
      }}>
        <SlidersHorizontal size={16} aria-hidden="true" />
        Bộ lọc{count > 0 ? ' (' + count + ')' : ''}
      </Button>
      <ControlDialog open={open} title="Bộ lọc thông báo" closeLabel="Quay lại" onClose={close}>
        <form className="office-support-filter-form" onSubmit={event => {
          event.preventDefault()
          onApply(current)
          close()
        }}>
          <label>
            Mức ưu tiên
            <select className="ux-input" value={current.priority}
              onChange={event => updateDraft({ ...current, priority: event.target.value as NotificationPriorityFilter })}>
              <option value="ALL">Mọi mức ưu tiên</option>
              <option value="HIGH">Cao</option>
              <option value="NORMAL">Thường</option>
              <option value="UNKNOWN">Chưa xác định</option>
            </select>
          </label>
          <label>
            Khoảng thời gian
            <select className="ux-input" value={current.period}
              onChange={event => updateDraft({ ...current, period: event.target.value })}>
              <option value="ALL">Mọi thời điểm</option>
              <option value="24">24 giờ qua</option>
              <option value="168">7 ngày qua</option>
              <option value="720">30 ngày qua</option>
            </select>
          </label>
          <RgCheckbox checked={current.unreadOnly} label="Chỉ chưa đọc"
            onCheckedChange={checked => updateDraft({ ...current, unreadOnly: checked === true })} />
          <div className="office-support-actions">
            <Button type="button" variant="secondary" size="sm" onClick={() => updateDraft(defaults)}>Xóa bộ lọc</Button>
            <Button type="submit" variant="primary" size="sm">Áp dụng</Button>
          </div>
        </form>
      </ControlDialog>
    </>
  )
}
