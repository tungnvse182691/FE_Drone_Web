
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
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
import { stationKmLabel } from '@/utils/proposalMapChainage'
import { serializeTaskLocation } from '@/utils/taskLocationInstructions'
import { TriageGeometryScope } from '../ai-review/TriageGeometryScope'

const BatchPointLocationMap = lazy(() => import('./BatchPointLocationMap'))

function pinKeyOf(pins?: PointChoice['pins']) {
  return pins ? `${pins.routeVersionId}:${pins.segmentSetId}:${pins.geometryVersion}` : ''
}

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
  const [editingDefectId, setEditingDefectId] = useState<string | null>(null)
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
  const editingPoint = editingDefectId ? points.find(p => p.defectId === editingDefectId) ?? null : null

  function savePoint(id: string, values: Partial<PointChoice>) {
    setPoints(previous => previous.map(point => point.defectId !== id ? point : { ...point, ...values }))
    setPreview(undefined)
    setError('')
    setEditingDefectId(null)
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

  return <>
    <AppDialog open title={parent ? 'Giao lô đo bổ sung' : 'Giao lô đo đạc'}
      description={parent ? 'Lô gốc ' + parent.slice(0, 8) : undefined} size="xl" preventClose={busy || Boolean(editingPoint)}
      onOpenChange={open => { if (!open && !editingPoint) onClose() }}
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
        <div className="rounded-xl border border-[var(--rg-list-divider)] overflow-hidden rg-list-divide">
          {points.map(point => {
            const evaluation = current?.result.items.find(item => item.defectId === point.defectId)
            return <div key={point.defectId} className="p-3 space-y-1.5 bg-[var(--surface-raised)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-sm text-[var(--foreground)]">
                      Điểm {point.defectId.slice(0, 8).toUpperCase()}
                    </span>
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold border ${
                      point.pins && point.requiredMeasurementType
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                        : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                    }`}>
                      {point.pins && point.requiredMeasurementType ? 'Đã chọn phạm vi' : 'Cần cấu hình'}
                    </span>
                    {point.proposedLocation && (
                      <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[var(--accent-subtle)] text-[var(--accent-ink)] border border-[var(--accent-border)] font-mono">
                        Đã chọn vị trí · {stationKmLabel(point.proposedLocation.stationMeters)}
                      </span>
                    )}
                  </div>
                  {point.instructions.trim() && (
                    <p className="text-xs text-[var(--text-secondary)] truncate max-w-md">{point.instructions.trim()}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={locked}
                    onClick={() => setEditingDefectId(point.defectId)}
                  >
                    Chỉnh điểm đo
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={locked}
                    onClick={() => {
                      if (editingDefectId === point.defectId) setEditingDefectId(null)
                      setPoints(previous => previous.filter(item => item.defectId !== point.defectId))
                      setPreview(undefined)
                    }}
                  >
                    Bỏ khỏi lô
                  </Button>
                </div>
              </div>
              {evaluation && <p className={evaluation.eligible ? 'text-xs text-[var(--text-secondary)]' : 'text-xs text-[var(--danger)]'}>
                {evaluation.eligible ? 'Đủ điều kiện giao' : batchReason(evaluation.reasonCode)}
                {!evaluation.eligible && <> <Link className="rg-link" to={'/pm/defect-stock/' + encodeURIComponent(point.defectId) + '?' + new URLSearchParams({ projectId })}>Mở hồ sơ lỗi</Link></>}
              </p>}
            </div>
          })}
        </div>
        {!points.length && <p className="text-sm">Hãy đóng form và chọn lại điểm đo.</p>}
        {(error || errorMessage) && <p role="alert" className="text-sm text-[var(--danger)]">{error || errorMessage}</p>}
      </form>
    </AppDialog>

    {editingPoint && (
      <PointEditorDialog
        key={`${projectId}:${groupId}:${editingPoint.defectId}:${editingPoint.defectVersion}`}
        projectId={projectId}
        point={editingPoint}
        disabled={locked}
        onCancel={() => setEditingDefectId(null)}
        onSave={values => savePoint(editingPoint.defectId, values)}
      />
    )}
  </>
}

function PointEditorDialog({ projectId, point, disabled, onCancel, onSave }: {
  projectId: string
  point: PointChoice
  disabled: boolean
  onCancel: () => void
  onSave: (values: Partial<PointChoice>) => void
}) {
  const epoch = useAuthStore(state => state.authEpoch)
  const actor = useAuthStore(state => state.user)
  const [draft, setDraft] = useState<PointChoice>(() => ({ ...point }))
  const [staleNotice, setStaleNotice] = useState('')
  const record = useQuery({
    queryKey: ['defect-group-point', epoch, actor?.id, actor?.role, projectId, point.defectId],
    queryFn: ({ signal }) => surveyService.getDefectById(projectId, point.defectId, signal),
    retry: false,
  })
  const defect = record.data?.defect

  const serializationCheck = useMemo(() => {
    try {
      const text = serializeTaskLocation(draft.proposedLocation ?? null, draft.instructions.trim())
      return { length: text.length, error: '' }
    } catch (e) {
      return { length: 0, error: e instanceof Error ? e.message : 'Chỉ dẫn không hợp lệ.' }
    }
  }, [draft.proposedLocation, draft.instructions])

  const handlePinsChange = (nextPins?: PointChoice['pins']) => {
    setDraft(old => {
      const validPins = nextPins && defect && nextPins.routeVersionId !== defect.roadSectionVersionId ? undefined : nextPins
      if (
        validPins?.routeVersionId === old.pins?.routeVersionId &&
        validPins?.segmentSetId === old.pins?.segmentSetId &&
        validPins?.geometryVersion === old.pins?.geometryVersion
      ) {
        return old
      }
      const nextKey = pinKeyOf(validPins)
      const invalidated = Boolean(old.proposedLocation && old.proposedLocationPinKey && old.proposedLocationPinKey !== nextKey)
      if (invalidated) {
        setStaleNotice('Phạm vi tuyến/phân đoạn đã thay đổi nên vị trí đề xuất trước đó đã bị xóa. Vui lòng chọn lại nếu cần.')
      }
      return {
        ...old,
        pins: validPins,
        ...(invalidated ? { proposedLocation: null, proposedLocationPinKey: undefined } : {}),
      }
    })
  }

  return (
    <AppDialog
      open
      title={`Chỉnh điểm đo · ${point.defectId.slice(0, 8).toUpperCase()}`}
      description={defect ? (DEFECT_TYPE_LABELS[defect.defectTypeCode] || defect.defectTypeCode) : undefined}
      size="xl"
      preventClose={disabled}
      onOpenChange={open => { if (!open) onCancel() }}
      footer={<>
        <Button type="button" variant="secondary" disabled={disabled} onClick={onCancel}>Hủy</Button>
        <Button
          type="button"
          variant="primary"
          disabled={disabled || Boolean(serializationCheck.error)}
          onClick={() => onSave({
            pins: draft.pins,
            purpose: draft.purpose,
            requiredMeasurementType: draft.requiredMeasurementType,
            instructions: draft.instructions,
            proposedLocation: draft.proposedLocation ?? null,
            proposedLocationPinKey: draft.proposedLocation ? pinKeyOf(draft.pins) : undefined,
          })}
        >
          Lưu điểm đo
        </Button>
      </>}
    >
      <div className="space-y-4">
        {record.isPending && <SkeletonLayout />}
        {record.isError && <ErrorState message={groupError(record.error)} onRetry={() => void record.refetch()} />}
        {defect && (
          <TriageGeometryScope
            forField
            projectId={projectId}
            caseId={point.defectId}
            initialSource={{ routeVersionId: defect.roadSectionVersionId, segmentSetId: draft.pins?.segmentSetId }}
            disabled={disabled}
            onChange={(_, pins) => handlePinsChange(pins)}
          />
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <RgSelect
            label="Mục đích đo"
            value={draft.purpose}
            disabled={disabled}
            options={[
              { value: 'PRE_MEASUREMENT', label: 'Đo trước sửa chữa' },
              { value: 'POST_REPAIR', label: 'Đo sau sửa chữa' },
              { value: 'VERIFICATION', label: 'Đo kiểm tra' },
            ]}
            onValueChange={purpose => setDraft(old => ({ ...old, purpose: purpose as PointChoice['purpose'] }))}
          />
          <RgSelect
            label="Chỉ số đo"
            value={draft.requiredMeasurementType ? String(draft.requiredMeasurementType) : ''}
            disabled={disabled}
            options={FIELD_MEASUREMENT_TYPES.map(item => ({ value: String(item.code), label: item.label }))}
            onValueChange={value => setDraft(old => ({ ...old, requiredMeasurementType: Number(value) }))}
          />
        </div>

        {staleNotice && (
          <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            {staleNotice}
          </p>
        )}

        {draft.pins && defect && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
            <Suspense fallback={<p role="status" className="text-xs text-[var(--text-secondary)]">Đang mở bản đồ vị trí đề xuất…</p>}>
              <BatchPointLocationMap
                key={`${projectId}:${point.defectId}:${pinKeyOf(draft.pins)}`}
                projectId={projectId}
                defectId={point.defectId}
                defect={defect}
                routeVersionId={draft.pins.routeVersionId}
                segmentSetId={draft.pins.segmentSetId}
                selected={draft.proposedLocation ?? null}
                disabled={disabled}
                onSelect={location => {
                  setStaleNotice('')
                  setDraft(old => ({
                    ...old,
                    proposedLocation: location,
                    proposedLocationPinKey: location ? pinKeyOf(old.pins) : undefined,
                  }))
                }}
              />
            </Suspense>
          </div>
        )}

        <label className="grid gap-1 text-sm font-medium">
          Hướng dẫn riêng cho điểm đo
          <textarea
            className="rg-field min-h-20"
            value={draft.instructions}
            maxLength={1000}
            disabled={disabled}
            onChange={event => setDraft(old => ({ ...old, instructions: event.target.value }))}
          />
          <span className="text-xs font-normal text-[var(--text-muted)]">
            {serializationCheck.error
              ? <span role="alert" className="text-[var(--danger)]">{serializationCheck.error}</span>
              : `Tổng độ dài gửi hiện trường (gồm khối vị trí nếu chọn): ${serializationCheck.length}/1000 ký tự.`}
          </span>
        </label>
      </div>
    </AppDialog>
  )
}
