import { useState } from 'react'
import { isAxiosError } from 'axios'
import { useQuery } from '@tanstack/react-query'
import { repairWorkflowService } from '../../../api/services/repairWorkflowService'
import { useAuthStore } from '../../../store/authStore'
import { mapConcurrent } from '../../../utils/mapConcurrent'
import { fastTrackTime } from '../fast-track/defectPresentation'

export function PackageExecutionTimes({ projectId, packageId }: { projectId: string; packageId: string }) {
  const [open, setOpen] = useState(false)
  const epoch = useAuthStore(state => state.authEpoch)
  const execution = useQuery({
    queryKey: ['package-execution-times', epoch, projectId, packageId],
    enabled: open,
    retry: false,
    queryFn: async ({ signal }) => {
      const items = await repairWorkflowService.items(projectId, packageId, signal)
      const histories = await mapConcurrent(
        items.map((item, index) => ({ item, index })),
        3,
        async ({ item, index }) => {
          const history = await repairWorkflowService.history(projectId, packageId, item.id, signal)
          return history.attempts
            .filter(attempt => attempt.performed && (attempt.startedAt || attempt.finishedAt))
            .map(attempt => ({ ...attempt, itemNumber: index + 1 }))
        },
        signal,
      )
      return histories.flat()
    },
  })
  return (
    <details onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-xs text-slate-700">Xem các lượt thi công</summary>
      {open && (execution.isPending ? <p>Đang tải thời gian thi công…</p>
        : execution.isError ? (isAxiosError(execution.error) && execution.error.response?.status === 403
          ? <p role="alert">Không có quyền xem lịch sử thi công.</p>
          : <p role="alert">Không tải được lịch sử thi công. <button type="button" className="underline" onClick={() => void execution.refetch()}>Thử lại</button></p>)
        : execution.data.length ? <ul className="space-y-1">
          {execution.data.map(attempt => <li key={attempt.id} className="text-xs">
            <strong>Hạng mục {attempt.itemNumber}</strong>
            {attempt.startedAt && <div>Bắt đầu {fastTrackTime(attempt.startedAt)}</div>}
            {attempt.finishedAt && <div>Kết thúc {fastTrackTime(attempt.finishedAt)}</div>}
          </li>)}
        </ul> : <p>Chưa ghi nhận thời điểm thi công.</p>)}
    </details>
  )
}
