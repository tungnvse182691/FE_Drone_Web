import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/arc/button/button'
import { RgSelect } from '@/components/ui/FormControls'
import { ErrorState } from '@/components/ui/StateBlocks'
import { unifiedError, unifiedField, type PointEntry } from '@/api/services/unifiedFieldService'
import { fieldCode, fieldDate, fieldText, useFieldScope } from '../field-tasks/UnifiedFieldUi'

export function PointRecurrencePicker({ projectId, sourceId, selected, onSelect }: {
  projectId: string; sourceId: string; selected: string; onSelect: (id: string) => void
}) {
  const scope = useFieldScope()
  const [open, setOpen] = useState(false)
  const [cursor, setCursor] = useState<string>()
  const [pointId, setPoint] = useState('')
  const [historyCursor, setHistoryCursor] = useState<string>()
  const [used, setUsed] = useState<PointEntry>()
  const points = useQuery({
    queryKey: ['recurrence-confirmed-points', ...scope, projectId, cursor],
    queryFn: ({ signal }) => unifiedField.points(projectId, { state: 'CONFIRMED', cursor }, signal),
    enabled: open, retry: false,
  })
  const history = useQuery({
    queryKey: ['recurrence-confirmation-page', ...scope, projectId, pointId, historyCursor],
    queryFn: ({ signal }) => unifiedField.history(projectId, pointId, historyCursor, signal),
    enabled: open && !!pointId, retry: false,
  })
  const confirmation = history.data?.point.state === 'CONFIRMED' ? history.data.entries.find(entry => entry.kind === 'CONFIRMED') : undefined
  return <div className="space-y-2">
    <Button variant="secondary" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>Tham chiếu hư hỏng tái phát</Button>
    {selected && used && <div className={fieldText}>Đã chọn xác nhận ngày {fieldDate(used.serverRecordedAt)} <Button variant="secondary" size="sm" onClick={() => { setUsed(undefined); onSelect('') }}>Bỏ chọn</Button></div>}
    {open && <>
      <p className={fieldText}>Chọn xác nhận của lần sửa trước trong cùng dự án. Máy chủ đối chiếu loại lỗi, phạm vi và thời gian phát sinh.</p>
      {points.isError && <ErrorState message={unifiedError(points.error)} onRetry={() => void points.refetch()} />}
      {history.isError && <ErrorState message={unifiedError(history.error)} onRetry={() => void history.refetch()} />}
      <RgSelect label="Điểm trước đã xác nhận" value={pointId} onValueChange={id => { setPoint(id); setHistoryCursor(undefined) }}
        options={(points.data?.items ?? []).filter(point => point.id !== sourceId).map(point =>
          ({ value: point.id, label: 'Điểm ' + fieldCode(point.id) + ' · ' + fieldDate(point.createdAt) }))} />
      {points.isPending && <p role="status">Đang tải điểm đã xác nhận…</p>}
      {cursor && <Button variant="secondary" size="sm" onClick={() => setCursor(undefined)}>Trang đầu</Button>}
      {points.data?.nextCursor && points.data.nextCursor !== cursor && <Button variant="secondary" size="sm" onClick={() => setCursor(points.data?.nextCursor)}>Trang sau</Button>}
      {confirmation && <Button variant="secondary" size="sm" onClick={() => { setUsed(confirmation); onSelect(confirmation.id); setOpen(false) }}>
        Chọn xác nhận {fieldDate(confirmation.serverRecordedAt)}
      </Button>}
      {!confirmation && history.data?.nextAfterEntryId && history.data.nextAfterEntryId !== historyCursor &&
        <Button variant="secondary" size="sm" onClick={() => setHistoryCursor(history.data?.nextAfterEntryId)}>Đọc thêm lịch sử</Button>}
    </>}
  </div>
}
