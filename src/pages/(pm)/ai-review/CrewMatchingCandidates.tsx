import { useState } from 'react'
import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { Button } from '@/components/arc/button/button'
import { ErrorState, EmptyState } from '@/components/ui/StateBlocks'
import { surveyService } from '@/api/services/surveyService'
import { unifiedField, unifiedError } from '@/api/services/unifiedFieldService'
import { FieldPhotoButton, fieldCode, fieldPanel, fieldText, useFieldScope } from '../field-tasks/UnifiedFieldUi'

const reasons: Record<string, string> = {
  FIELD_POSITION_UNCONFIRMED: 'Vị trí hiện trường chưa xác minh',
  GEOMETRY_METADATA_UNAVAILABLE_MANUAL_REVIEW: 'Thiếu dữ liệu hình học, cần kiểm tra thủ công',
  MANUAL_SOURCE_DECISION_REQUIRED: 'PM cần đối chiếu và quyết định',
  TARGET_REPAIRED_REVIEW_RECURRENCE: 'Đích đã sửa, cần xem xét hư hỏng tái phát',
}

export function CrewMatchingCandidates({ projectId, sourceId, matching, selected, select }: {
  projectId: string
  sourceId: string
  matching: UseQueryResult<Awaited<ReturnType<typeof unifiedField.candidates>>>
  selected: string
  select: (id: string, version?: string) => void
}) {
  const scope = useFieldScope()
  const [inspected, setInspected] = useState('')
  const detail = useQuery({
    queryKey: ['unified-candidate-defect', ...scope, projectId, inspected],
    queryFn: ({ signal }) => surveyService.getDefectById(projectId, inspected, signal),
    enabled: !!inspected, retry: false,
  })
  const [cursor, setCursor] = useState<string>()
  const next = useQuery({
    queryKey: ['unified-candidate-page', ...scope, projectId, sourceId, cursor],
    queryFn: ({ signal }) => unifiedField.candidates(projectId, sourceId, cursor, signal),
    enabled: !!cursor, retry: false,
  })
  const result = cursor ? next : matching
  return <section className={fieldPanel}>
    <h3 className="font-semibold">Gợi ý liên kết khiếm khuyết</h3>
    {result.isPending && <p role="status" className={fieldText}>Đang tìm ứng viên…</p>}
    {result.isError && <ErrorState message={unifiedError(result.error)} onRetry={() => {
      if (cursor) setCursor(undefined)
      void matching.refetch()
    }} />}
    {result.data?.matchingLocationStatus && result.data.items.every(candidate => candidate.distanceMeters == null) &&
      <p className={fieldText}>Chưa có vị trí đủ căn cứ để tính khoảng cách. Hãy đối chiếu hồ sơ và ảnh nguồn.</p>}
    {result.data?.sourceEvidenceRefs?.map((fileId, index) =>
      <FieldPhotoButton key={fileId} projectId={projectId} fileId={fileId} name={'Ảnh nguồn ' + (index + 1)} />)}
    {result.data && !result.data.items.length && <EmptyState title="Chưa có khiếm khuyết được đề xuất" />}
    {result.data?.items.map(candidate => <div key={candidate.defectId} className="space-y-2 border-t border-[var(--border)] pt-3">
      <p className="font-medium">Khiếm khuyết {fieldCode(candidate.defectId)}</p>
      <p className={fieldText}>{candidate.distanceMeters == null ? 'Chưa đo được khoảng cách' : 'Khoảng cách ' + candidate.distanceMeters.toLocaleString('vi-VN') + ' m'}</p>
      {inspected === candidate.defectId && <div className={fieldText}>
        {detail.isPending && <p role="status">Đang đọc khiếm khuyết…</p>}
        {detail.isError && <ErrorState message={unifiedError(detail.error)} onRetry={() => void detail.refetch()} />}
        {detail.data && <p>Trạng thái khiếm khuyết · {detail.data.defect.status}</p>}
        {detail.data && candidate.version && candidate.version !== detail.data.defect.version &&
          <p role="alert">Ứng viên đã thay đổi. Tải lại đề xuất trước khi xác nhận.</p>}
      </div>}
      {!!candidate.reasonCodes?.length && <ul className={fieldText}>{candidate.reasonCodes.map(reason =>
        <li key={reason} title={reason}>{reasons[reason] ?? reason}</li>)}</ul>}
      <div className="flex flex-wrap gap-2">{candidate.evidenceRefs?.map((fileId, index) =>
        <FieldPhotoButton key={fileId} projectId={projectId} fileId={fileId} name={'Ảnh ứng viên ' + (index + 1)} />)}
      <Button variant="secondary" size="sm" onClick={() => setInspected(candidate.defectId)}>Xem trạng thái</Button>
      <Button variant="secondary" size="sm" aria-pressed={selected === candidate.defectId} onClick={() => {
        const nextId = selected === candidate.defectId ? '' : candidate.defectId
        select(nextId, nextId ? candidate.version : undefined)
      }}>{selected === candidate.defectId ? 'Bỏ chọn' : 'Chọn khiếm khuyết'}</Button></div>
    </div>)}
    <div className="flex gap-2">
      {cursor && <Button variant="secondary" size="sm" onClick={() => setCursor(undefined)}>Trang đầu</Button>}
      {result.data?.nextCursor && result.data.nextCursor !== cursor &&
        <Button variant="secondary" size="sm" onClick={() => setCursor(result.data?.nextCursor)}>Trang sau</Button>}
    </div>
  </section>
}
