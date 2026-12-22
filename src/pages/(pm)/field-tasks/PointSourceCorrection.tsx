import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RgSelect } from '@/components/ui/FormControls'
import { ErrorState } from '@/components/ui/StateBlocks'
import { fieldObservationService } from '@/api/services/fieldObservationService'
import { unifiedField, unifiedError, pointPath, type Point } from '@/api/services/unifiedFieldService'
import { FieldCommandDialog, fieldCode, useFieldScope } from './UnifiedFieldUi'

export function PointSourceCorrection({ projectId, point, etag, refresh, close }: {
  projectId: string; point: Point; etag: unknown; refresh: () => void; close: () => void
}) {
  const scope = useFieldScope()
  const sourceId = point.flowVersion === 3 ? point.subjectVersion!.id : point.id
  const [action, setAction] = useState('UNLINK')
  const [targetId, setTarget] = useState('')
  const source = useQuery({
    queryKey: ['field-observation-detail', ...scope, projectId, sourceId],
    queryFn: ({ signal }) => fieldObservationService.detail(projectId, sourceId, signal), retry: false,
  })
  const candidates = useQuery({
    queryKey: ['unified-correction-candidates', ...scope, projectId, sourceId, source.data?.version],
    queryFn: ({ signal }) => unifiedField.candidates(projectId, sourceId, undefined, signal),
    enabled: action === 'RELINK' && source.isSuccess, retry: false,
  })
  const choices = (candidates.data?.items ?? []).filter(candidate => candidate.defectId !== point.defectId && candidate.version)
  return <FieldCommandDialog title="Hiệu chỉnh liên kết nguồn Crew" path={pointPath(projectId, point.id) + '/source-corrections'}
    close={close} etag={etag} refresh={() => { refresh(); void source.refetch() }} completed={() => { close(); refresh(); void source.refetch() }}
    payload={reason => {
      const detail = source.data
      const decision = detail?.history.filter(entry => ['DECISION', 'CORRECTION'].includes(entry.kind ?? '')).at(-1)
      if (!detail || !decision || detail.version !== point.sourceVersion || detail.defectId !== point.defectId || detail.repair)
        throw new Error('Phiên bản nguồn hoặc quyết định hiện hành chưa khớp. Đọc lại hồ sơ.')
      const target = choices.find(entry => entry.defectId === targetId)
      if (action === 'RELINK' && !target?.version) throw new Error('Chọn khiếm khuyết đích có phiên bản hợp lệ.')
      return { originId: crypto.randomUUID(), supersedesDecisionId: decision.id, action, reason, sourceVersion: detail.version,
        ...(action === 'RELINK' && target ? { defectId: target.defectId, defectVersion: target.version } : {}) }
    }}>
    {source.isError && <ErrorState message={unifiedError(source.error)} onRetry={() => void source.refetch()} />}
    <RgSelect label="Cách hiệu chỉnh" value={action} onValueChange={value => { setAction(value); setTarget('') }}
      options={[{ label: 'Gỡ liên kết', value: 'UNLINK' }, { label: 'Đổi khiếm khuyết liên kết', value: 'RELINK' }, { label: 'Từ chối nguồn', value: 'REJECT' }]} />
    {action === 'RELINK' && <>
      {candidates.isError && <ErrorState message={unifiedError(candidates.error)} onRetry={() => void candidates.refetch()} />}
      <RgSelect label="Khiếm khuyết đích" value={targetId} onValueChange={setTarget} options={choices.map(candidate =>
        ({ value: candidate.defectId, label: 'Khiếm khuyết ' + fieldCode(candidate.defectId) }))} />
    </>}
    <p className="text-sm text-[var(--text-secondary)]">Ảnh và lịch sử trước hiệu chỉnh tiếp tục được lưu.</p>
  </FieldCommandDialog>
}
