import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/arc/button/button'
import { RgInput, RgSelect } from '@/components/ui/FormControls'
import { ErrorState } from '@/components/ui/StateBlocks'
import { apiClient } from '@/api/client'
import { fieldTaskService } from '@/api/services/fieldTaskService'
import { fieldTaskReadService } from '@/api/services/fieldTaskReadService'
import { unifiedError, type GroupCandidate } from '@/api/services/unifiedFieldService'
import { FieldCommandDialog, fieldDate, fieldText, useFieldScope } from '../field-tasks/UnifiedFieldUi'

export function NormalGroupingContextForm({ projectId, row, batchPoint, close, completed }: {
  batchPoint?: { label: string; taskId: string }
  projectId: string; row: GroupCandidate; close: () => void; completed: () => void
}) {
  const scope = useFieldScope()
  const context = row.context
  const measuredSource = context?.measuredSourceId && context.measuredSourceVersion && context.sourceHash
    ? { kind: 'POINT_MEASUREMENT', id: context.measuredSourceId, version: context.measuredSourceVersion, contentHash: context.sourceHash } : undefined
  const [code, setCode] = useState('')
  const [search, setSearch] = useState('')
  const [taskId, setTask] = useState(batchPoint?.taskId ?? '')
  const task = useQuery({
    queryKey: ['normal-context-batch-task', ...scope, projectId, taskId],
    queryFn: ({ signal }) => fieldTaskReadService.detail(projectId, taskId, signal),
    enabled: !measuredSource && !!batchPoint && !!taskId, retry: false,
  })
  const [submissionId, setSubmission] = useState('')
  const [roadPart, setRoadPart] = useState(row.context?.roadPart ?? '')
  const [methodCode, setMethodCode] = useState(row.context?.methodCode ?? '')
  const [isUrgent, setUrgent] = useState(false)
  const itemPath = '/projects/' + projectId + '/repair-packages/' + row.packageId + '/items/' + row.itemId
  const item = useQuery({
    queryKey: ['normal-context-item', ...scope, projectId, row.itemId],
    queryFn: ({ signal }) => apiClient.get<{ id: string; mode: string; state: string; defectId: string }>(itemPath, { signal }), retry: false,
  })
  const tasks = useQuery({
    queryKey: ['normal-context-task-search', ...scope, projectId, search],
    queryFn: ({ signal }) => fieldTaskService.getTaskPage({ id: projectId, name: '' }, { search }, signal),
    enabled: !!search, retry: false,
  })
  const history = useQuery({
    queryKey: ['normal-context-native-history', ...scope, projectId, taskId],
    queryFn: ({ signal }) => fieldTaskReadService.history(projectId, taskId, signal),
    enabled: !measuredSource && !!taskId, retry: false,
  })
  const taskOptions = (tasks.data?.items ?? []).filter(task => task.defect_id === row.grouping.defectId)
  const submissions = history.data?.details?.submissions.filter(submission =>
    submission.readiness === 'READY' && submission.contentHash &&
    history.data?.details?.reviews.some(review => review.submissionId === submission.id && review.decision === 'CONFIRM')) ?? []
  const chosenId = batchPoint && submissions.length === 1 ? submissions[0].id : submissionId
  const validTask = batchPoint ? task.isSuccess && task.data.defectId === row.grouping.defectId && taskId === batchPoint.taskId
    : taskOptions.some(entry => entry.id === taskId)
  return <FieldCommandDialog title="Khai báo căn cứ gom nhóm" path={itemPath + '/grouping-contexts'}
    etag={item.data?.headers.etag ?? null} close={close} refresh={() => void item.refetch()} completed={completed}
    payload={reason => {
      const submission = submissions.find(entry => entry.id === chosenId)
      const native = item.data?.data
      const codes = [roadPart.trim(), methodCode.trim()]
      if (!native || native.id !== row.itemId || native.defectId !== row.grouping.defectId || native.mode !== 'Normal' || native.state !== 'ReadyToAssign')
        throw new Error('Hạng mục chưa đủ điều kiện NORMAL đã duyệt.')
      if (context && !context.sourceSubmissionId && !measuredSource) throw new Error('Thiếu phiên bản hoặc mã đối chiếu hồ sơ đo từ máy chủ.')
      if (!measuredSource && (!submission || !validTask || !history.isSuccess)) throw new Error('Chọn bản đo native sẵn sàng và đã được PM xác nhận.')
      if (!codes.every(value => /^[A-Z0-9_.-]{1,80}$/.test(value))) throw new Error('Mã phần đường và phương pháp dùng chữ in hoa, số, dấu _, . hoặc -.')
      return { expectedLatestContextId: row.context?.id ?? null, ...(measuredSource
          ? { measuredSource, sourceSubmissionId: '00000000-0000-0000-0000-000000000000', sourceHash: '' }
          : { sourceSubmissionId: submission!.id, sourceHash: submission!.contentHash }),
        roadPart: codes[0], methodCode: codes[1], isUrgent, reason }
    }}>
    <p className={fieldText}>Chỉ dùng bản đo hiện trường đã được PM xác nhận và thuộc cùng khiếm khuyết.</p>
    {measuredSource ? <p>Hồ sơ đo đã xác nhận · Lý trình {context?.chainageMeters} m</p> : <>
    {batchPoint && <p className="text-sm font-semibold">{batchPoint.label} · {task.data?.taskCode || 'Nhiệm vụ đo trong lô'}</p>}
    {batchPoint && task.isError && <ErrorState message={unifiedError(task.error)} onRetry={() => void task.refetch()} />}
    {batchPoint && task.isSuccess && !validTask && <p role="alert">Nhiệm vụ đo không khớp điểm lỗi.</p>}
    {!batchPoint && <><RgInput label="Mã nhiệm vụ đo" value={code} onValueChange={setCode} maxLength={80} />
    <Button variant="secondary" disabled={!code.trim()} onClick={() => { setSearch(code.trim()); setTask(''); setSubmission('') }}>Tìm nhiệm vụ</Button></>}
    {item.isError && <ErrorState message={unifiedError(item.error)} onRetry={() => void item.refetch()} />}
    {tasks.isError && <ErrorState message={unifiedError(tasks.error)} onRetry={() => void tasks.refetch()} />}
    {history.isError && <ErrorState message={unifiedError(history.error)} onRetry={() => void history.refetch()} />}
    {tasks.isFetching || history.isFetching ? <p role="status">Đang đọc hồ sơ đo…</p> : null}
    {tasks.data && !taskOptions.length && <p className={fieldText}>Trang kết quả chưa có nhiệm vụ của khiếm khuyết này. Tìm theo mã nhiệm vụ đầy đủ.</p>}
    {taskOptions.length > 0 && <RgSelect label="Nhiệm vụ đo" value={taskId} onValueChange={id => { setTask(id); setSubmission('') }}
      options={taskOptions.map(task => ({ label: task.taskCode || task.code, value: task.id }))} />}
    {history.data && !submissions.length && <p className={fieldText}>Chưa có bản đo READY có quyết định xác nhận của PM trong lịch sử nhiệm vụ.</p>}
    {submissions.length > 0 && <RgSelect label="Bản đo được PM xác nhận" value={chosenId} onValueChange={setSubmission}
      options={submissions.map(submission => ({ label: 'Bản ' + submission.revision + ' · ' + fieldDate(submission.serverReceivedAt), value: submission.id }))} />}
    </>}
    {measuredSource && item.isError && <ErrorState message={unifiedError(item.error)} onRetry={() => void item.refetch()} />}
    <RgInput label="Mã phần đường" value={roadPart} onValueChange={setRoadPart} maxLength={80} />
    <RgInput label="Mã phương pháp sửa chữa" value={methodCode} onValueChange={setMethodCode} maxLength={80} />
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={isUrgent} onChange={event => setUrgent(event.target.checked)} />Cần xử lý khẩn cấp</label>
  </FieldCommandDialog>
}
