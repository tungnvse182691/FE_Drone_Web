
import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { RgSelect } from '@/components/ui/FormControls'
import { AppDialog } from '@/components/ui/OverlayKit'
import { ErrorState, SkeletonLayout } from '@/components/ui/StateBlocks'
import { fieldCreateCommands } from '@/api/services/fieldCreateCommands'
import { FIELD_MEASUREMENT_TYPES } from '@/api/services/fieldMeasurementTypes'
import { DEFECT_TYPE_LABELS, surveyService } from '@/api/services/surveyService'
import { batchReason, defectGroupService, groupError, type BatchInput, type BatchPreview, type PointChoice } from '@/api/services/defectGroupService'
import { useAuthStore } from '@/store/authStore'
import { TriageGeometryScope } from '../ai-review/TriageGeometryScope'

export function BatchDispatchDialog({ projectId, groupId, ifMatch, initial, parent, busy, pending, errorMessage, onClose, onDispatch }: {
  projectId: string
  groupId: string
  ifMatch: string
  initial: PointChoice[]
  parent: string | null
  busy: boolean
  pending: boolean
  errorMessage: string
  onClose: () => void
  onDispatch: (body: BatchInput) => Promise<boolean>
}) {
  const epoch = useAuthStore(state => state.authEpoch)
  const actor = useAuthStore(state => state.user)
  const [points, setPoints] = useState(initial)
  const [crew, setCrew] = useState('')
  const [due, setDue] = useState('')
  const [notes, setNotes] = useState('')
  const [expanded, setExpanded] = useState<string | undefined>(initial[0]?.defectId)
  const [visited, setVisited] = useState(() => new Set([initial[0]?.defectId]))
  const [preview, setPreview] = useState<{ body: BatchInput; result: BatchPreview; stamp: string }>()
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const crews = useQuery({
    queryKey: ['field-create-crews', epoch, actor?.id, actor?.role, projectId],
    queryFn: ({ signal }) => fieldCreateCommands.crews(projectId, signal),
    retry: false,
  })
  const stamp = JSON.stringify([ifMatch, points, crew, due, notes, parent])
  const current = preview?.stamp === stamp ? preview : undefined
  const locked = busy || checking || pending
  const allEligible = current?.result.items.every(item => item.eligible)

  function patch(id: string, values: Partial<PointChoice>) {
    setPoints(previous => previous.map(point => point.defectId !== id ? point : { ...point, ...values }))
    setPreview(undefined)
    setError('')
  }

  async function check(event: React.FormEvent) {
    event.preventDefault()
    if (locked || controller.current) return
    setError('')
    setPreview(undefined)
    setChecking(true)
    const request = new AbortController()
    controller.current = request
    try {
      const body = await defectGroupService.prepareBatch(projectId, {
        assignedToUserId: crew, dueAt: due, instructions: notes, parentBatchId: parent,
      }, points, request.signal)
      const result = await defectGroupService.preview(projectId, groupId, ifMatch, body, request.signal)
      if (!request.signal.aborted) setPreview({ body, result, stamp })
    } catch (failure) {
      if (!request.signal.aborted) setError(groupError(failure))
    } finally {
      controller.current = null
      if (!request.signal.aborted) setChecking(false)
    }
  }

  return <AppDialog open title={parent ? 'Giao lô đo bổ sung' : 'Giao lô đo đạc'}
    description={parent ? 'Lô gốc ' + parent.slice(0, 8) : undefined} size="xl" preventClose={busy}
    onOpenChange={open => { if (!open) onClose() }}
    footer={<>
      <Button variant="secondary" disabled={busy} onClick={onClose}>Đóng</Button>
      <Button variant={allEligible ? 'secondary' : 'primary'} type="submit" form="field-batch-preview" disabled={locked || !points.length || !crew || !due ||
        points.some(point => !point.pins || !point.requiredMeasurementType)}>{checking ? 'Đang kiểm tra…' : 'Xem trước'}</Button>
      {allEligible && <Button disabled={locked} onClick={async () => {
        if (current && !await onDispatch(current.body)) setPreview(undefined)
      }}>{busy ? 'Đang giao…' : 'Xác nhận giao lô'}</Button>}
    </>}>
    <form id="field-batch-preview" onSubmit={check} className="space-y-4">
      {crews.isPending && <SkeletonLayout />}
      {crews.isError && <ErrorState message={groupError(crews.error)} onRetry={() => void crews.refetch()} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <RgSelect label="Tổ đo đạc" disabled={locked || !crews.isSuccess} value={crew}
          options={(crews.data ?? []).map(option => ({ value: option.id, label: option.name }))} onValueChange={value => { setCrew(value); setPreview(undefined) }} />
        <label className="grid content-start gap-1 text-sm font-medium">
          Hạn đo (UTC+07:00)
          <input type="datetime-local" required className="rg-field min-w-0" value={due} disabled={locked}
            onChange={event => { setDue(event.target.value); setPreview(undefined) }} />
        </label>
      </div>
      <label className="grid gap-1 text-sm font-medium">
        Hướng dẫn chung
        <textarea className="rg-field min-h-16" maxLength={2000} value={notes} disabled={locked}
          onChange={event => { setNotes(event.target.value); setPreview(undefined) }} />
      </label>
      <div className="space-y-2">
        {points.map(point => {
          const evaluation = current?.result.items.find(item => item.defectId === point.defectId)
          return <div key={point.defectId} className="rounded-lg border border-[var(--border)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" className="font-semibold hover:underline" aria-expanded={expanded === point.defectId}
                onClick={() => { setVisited(old => new Set([...old, point.defectId])); setExpanded(expanded === point.defectId ? undefined : point.defectId) }}>
                Điểm {point.defectId.slice(0, 8).toUpperCase()}{point.pins && point.requiredMeasurementType ? ' · Đã chọn phạm vi' : ' · Cần cấu hình'}
              </button>
              <Button variant="secondary" disabled={locked} onClick={() => {
                setPoints(previous => previous.filter(item => item.defectId !== point.defectId))
                setPreview(undefined)
              }}>Bỏ khỏi lô</Button>
            </div>
            {evaluation && <p className={evaluation.eligible ? 'text-sm text-[var(--text-secondary)]' : 'text-sm text-[var(--danger)]'}>
              {evaluation.eligible ? 'Đủ điều kiện giao' : batchReason(evaluation.reasonCode)}
              {!evaluation.eligible && <> <Link className="rg-link" to={'/pm/defect-stock/' + encodeURIComponent(point.defectId) + '?' + new URLSearchParams({ projectId })}>Mở hồ sơ lỗi</Link></>}
            </p>}
            {visited.has(point.defectId) && <div hidden={expanded !== point.defectId}><PointFields projectId={projectId} point={point}
              disabled={locked} patch={values => patch(point.defectId, values)} /></div>}
          </div>
        })}
      </div>
      {!points.length && <p className="text-sm">Hãy đóng form và chọn lại điểm đo.</p>}
      {(error || errorMessage) && <p role="alert" className="text-sm text-[var(--danger)]">{error || errorMessage}</p>}
    </form>
  </AppDialog>
}

function PointFields({ projectId, point, disabled, patch }: {
  projectId: string
  point: PointChoice
  disabled: boolean
  patch: (values: Partial<PointChoice>) => void
}) {
  const epoch = useAuthStore(state => state.authEpoch)
  const actor = useAuthStore(state => state.user)
  const record = useQuery({
    queryKey: ['defect-group-point', epoch, actor?.id, actor?.role, projectId, point.defectId],
    queryFn: ({ signal }) => surveyService.getDefectById(projectId, point.defectId, signal),
    retry: false,
  })
  const defect = record.data?.defect
  return <div className="mt-3 space-y-3">
    {record.isPending && <SkeletonLayout />}
    {record.isError && <ErrorState message={groupError(record.error)} onRetry={() => void record.refetch()} />}
    {defect && <>
      <p className="text-sm text-[var(--text-secondary)]">{DEFECT_TYPE_LABELS[defect.defectTypeCode] || defect.defectTypeCode}</p>
      <TriageGeometryScope forField projectId={projectId} caseId={point.defectId}
        initialSource={{ routeVersionId: defect.roadSectionVersionId, segmentSetId: point.pins?.segmentSetId }}
        disabled={disabled} onChange={(_, pins) => {
          if (pins && pins.routeVersionId !== defect.roadSectionVersionId) pins = undefined
          if (pins?.routeVersionId !== point.pins?.routeVersionId || pins?.segmentSetId !== point.pins?.segmentSetId ||
            pins?.geometryVersion !== point.pins?.geometryVersion) patch({ pins })
        }} />
    </>}
    <div className="grid gap-3 sm:grid-cols-2">
      <RgSelect label="Mục đích đo" value={point.purpose} disabled={disabled}
        options={[{ value: 'PRE_MEASUREMENT', label: 'Đo trước sửa chữa' }, { value: 'POST_REPAIR', label: 'Đo sau sửa chữa' },
          { value: 'VERIFICATION', label: 'Đo kiểm tra' }]}
        onValueChange={purpose => patch({ purpose: purpose as PointChoice['purpose'] })} />
      <RgSelect label="Chỉ số đo" value={point.requiredMeasurementType ? String(point.requiredMeasurementType) : ''}
        disabled={disabled} options={FIELD_MEASUREMENT_TYPES.map(item => ({ value: String(item.code), label: item.label }))}
        onValueChange={value => patch({ requiredMeasurementType: Number(value) })} />
    </div>
    <label className="grid gap-1 text-sm font-medium">
      Hướng dẫn riêng cho điểm đo
      <textarea className="rg-field min-h-16" value={point.instructions} maxLength={1000} disabled={disabled}
        onChange={event => patch({ instructions: event.target.value })} />
    </label>
  </div>
}
