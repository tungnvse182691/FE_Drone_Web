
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
import { ExecutionMode, type Mode } from './PolicySets'
import { batchReason, defectGroupService, groupError, type BatchInput, type BatchPreview, type PointChoice } from '@/api/services/defectGroupService'
import { triageGeometryService } from '@/api/services/triageGeometryService'
import { mapConcurrent } from '@/utils/mapConcurrent'
import { useAuthStore } from '@/store/authStore'
import { stationKmLabel } from '@/utils/proposalMapChainage'
import { serializeTaskLocation } from '@/utils/taskLocationInstructions'
import { TriageGeometryScope } from '../ai-review/TriageGeometryScope'
import { evaluateBatchPointLocation, readBatchPointGps } from './batchPointLocation'

const BatchPointLocationMap = lazy(() => import('./BatchPointLocationMap'))

const purposes = [
  { value: 'PRE_MEASUREMENT', label: 'Đo trước sửa chữa' },
  { value: 'POST_REPAIR', label: 'Đo sau sửa chữa' },
  { value: 'VERIFICATION', label: 'Đo kiểm tra' },
]
const measurementTypes = FIELD_MEASUREMENT_TYPES.map(item => ({ value: String(item.code), label: item.label }))
type PointOverrides = Partial<Pick<PointChoice, 'purpose' | 'requiredMeasurementType'>>
type DispatchPoint = PointChoice & { isDroneReference?: boolean }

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
  const [modeReady, setModeReady] = useState(false)
  const [mode, setMode] = useState<Mode>({})
  const [points, setPoints] = useState<DispatchPoint[]>(initial)
  const [purpose, setPurpose] = useState<PointChoice['purpose']>('PRE_MEASUREMENT')
  const [measurement, setMeasurement] = useState(0)
  const [overrides, setOverrides] = useState<Record<string, PointOverrides>>({})
  const effectivePoints = points.map(point => ({
    ...point,
    purpose: overrides[point.defectId]?.purpose ?? purpose,
    requiredMeasurementType: overrides[point.defectId]?.requiredMeasurementType ?? measurement,
  }))
  const [crew, setCrew] = useState('')
  const [due, setDue] = useState('')
  const [notes, setNotes] = useState('')
  const [editingDefectId, setEditingDefectId] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ body: BatchInput; result: BatchPreview; stamp: string }>()
  const [checking, setChecking] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [scopeErrors, setScopeErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const crews = useQuery({
    queryKey: ['field-create-crews', epoch, actor?.id, actor?.role, projectId],
    queryFn: ({ signal }) => fieldCreateCommands.crews(projectId, signal),
    retry: false,
  })
  const stamp = JSON.stringify([ifMatch, mode, effectivePoints, crew, due, notes, parent])
  const current = preview?.stamp === stamp ? preview : undefined
  const locked = busy || checking || pending || resolving
  const unresolved = points.filter(point => !point.pins || point.proposedLocation === undefined)
  const allEligible = current?.result.items.every(item => item.eligible)
  const editingPoint = editingDefectId ? effectivePoints.find(p => p.defectId === editingDefectId) ?? null : null

  function savePoint(id: string, values: Partial<DispatchPoint>, settings: PointOverrides) {
    setOverrides(previous => ({ ...previous, [id]: settings }))
    setPoints(previous => previous.map(point => point.defectId !== id ? point : { ...point, ...values }))
    setPreview(undefined)
    setError('')
    setEditingDefectId(null)
    if (values.pins) setScopeErrors(previous => ({ ...previous, [id]: '' }))
  }

  async function resolveScopes() {
    if (locked || controller.current) return
    if (!unresolved.length) return
    const request = new AbortController()
    const { signal } = request
    controller.current = request
    setResolving(true)
    setError('')
    setPreview(undefined)
    setScopeErrors({})
    try {
      const roads = await triageGeometryService.routes(projectId, signal)
      const packages = new Map<string, ReturnType<typeof triageGeometryService.package>>()
      const publishedSets = new Map<string, ReturnType<typeof triageGeometryService.sets>>()
      const results = await mapConcurrent(unresolved, 3, async point => {
        let values: Partial<DispatchPoint> = {}
        try {
          const { defect } = await surveyService.getDefectById(projectId, point.defectId, signal)
          if (defect.projectId !== projectId || defect.id !== point.defectId || defect.version !== point.defectVersion)
            throw new Error('Hồ sơ đã thay đổi. Tải lại nhóm để đọc phiên bản mới.')
          const matches = roads.filter(road => road.currentVersionId === defect.roadSectionVersionId)
          if (matches.length !== 1) throw new Error('Không xác định được tuyến hiện hành từ hồ sơ.')
          const road = matches[0]
          if (point.pins && point.pins.routeVersionId !== road.currentVersionId)
            throw new Error('Tuyến của hồ sơ đã thay đổi. Hãy chọn lại phạm vi.')
          let setId = point.pins?.segmentSetId
          if (!setId) {
            let read = publishedSets.get(road.currentVersionId)
            if (!read) {
              read = triageGeometryService.sets(projectId, road, signal)
              publishedSets.set(road.currentVersionId, read)
            }
            const sets = await read
            if (sets.length !== 1) throw new Error('Cần chọn bộ phân đoạn đã công bố cho điểm này.')
            setId = sets[0].id
          }
          const key = road.currentVersionId + ':' + setId
          let read = packages.get(key)
          if (!read) {
            read = triageGeometryService.package(projectId, road, setId, signal)
            packages.set(key, read)
          }
          const { routeVersionId, segmentSetId, geometryVersion, geometry, segments } = await read
          const pins = { routeVersionId, segmentSetId, geometryVersion }
          const pinKey = pinKeyOf(pins)
          if (point.pins && pinKey !== pinKeyOf(point.pins))
            throw new Error('Phạm vi tuyến đã thay đổi. Hãy chọn lại phạm vi.')
          values = { pins }
          if (point.proposedLocation === undefined) {
            const gps = await readBatchPointGps(projectId, defect, signal)
            if (!gps) throw new Error('Hồ sơ chưa có GPS hợp lệ để xác định lý trình.')
            const { candidate, reason } = evaluateBatchPointLocation(gps, geometry, segments ?? [])
            if (!candidate) throw new Error(reason)
            values = { pins, proposedLocation: candidate, proposedLocationPinKey: pinKey, isDroneReference: gps.isDroneReference }
          }
          return { id: point.defectId, values, error: '' }
        } catch (failure) {
          signal.throwIfAborted()
          return { id: point.defectId, values, error: groupError(failure) }
        }
      }, signal)
      if (useAuthStore.getState().authEpoch !== epoch) return
      const resolved = new Map(results.map(result => [result.id, result.values]))
      setPoints(previous => previous.map(point => ({ ...point, ...resolved.get(point.defectId) })))
      setScopeErrors(Object.fromEntries(results.filter(result => result.error).map(result => [result.id, result.error])))
    } catch (failure) {
      if (!signal.aborted) setError(groupError(failure))
    } finally {
      controller.current = null
      if (!signal.aborted) setResolving(false)
    }
  }

  async function check(event: React.FormEvent) {
    event.preventDefault()
    if (!modeReady || locked || controller.current) return
    setError('')
    setPreview(undefined)
    setChecking(true)
    const request = new AbortController()
    controller.current = request
    try {
      const body = await defectGroupService.prepareBatch(projectId, {
        ...mode, assignedToUserId: crew, dueAt: due, instructions: notes, parentBatchId: parent,
      }, effectivePoints, request.signal)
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
        <Button variant={allEligible ? 'secondary' : 'primary'} type="submit" form="field-batch-preview" disabled={locked || !modeReady || !points.length || !crew || !due ||
          effectivePoints.some(point => !point.pins || !point.requiredMeasurementType)}>{checking ? 'Đang kiểm tra…' : 'Xem trước'}</Button>
        {allEligible && <Button disabled={locked || !modeReady} onClick={async () => {
          if (current && !await onDispatch(current.body)) setPreview(undefined)
        }}>{busy ? 'Đang giao…' : 'Xác nhận giao lô'}</Button>}
      </>}>
      <form id="field-batch-preview" onSubmit={check} className="space-y-4">
        <ExecutionMode project={projectId} value={mode} change={setMode} ready={setModeReady} disabled={locked} />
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
        <div className="grid gap-3 sm:grid-cols-2">
          <RgSelect label="Mục đích đo chung" value={purpose} disabled={locked} options={purposes}
            onValueChange={value => { setPurpose(value as PointChoice['purpose']); setPreview(undefined) }} />
          <RgSelect label="Chỉ số đo chung" value={measurement ? String(measurement) : ''} disabled={locked} options={measurementTypes}
            onValueChange={value => { setMeasurement(Number(value)); setPreview(undefined) }} />
        </div>
        <label className="grid gap-1 text-sm font-medium">
          Hướng dẫn chung (tùy chọn)
          <textarea className="rg-field min-h-16" maxLength={2000} value={notes} disabled={locked}
            onChange={event => { setNotes(event.target.value); setPreview(undefined) }} />
        </label>
        {Boolean(unresolved.length) && <Button type="button" variant="secondary" disabled={locked}
          onClick={() => void resolveScopes()}>
          {resolving ? 'Đang xác định phạm vi và vị trí đo…' : 'Xác định phạm vi từ hồ sơ'}
        </Button>}
        <div className="rounded-xl border border-[var(--rg-list-divider)] overflow-hidden rg-list-divide">
          {effectivePoints.map(point => {
            const evaluation = current?.result.items.find(item => item.defectId === point.defectId)
            return <div key={point.defectId} className="p-3 space-y-1.5 bg-[var(--surface-raised)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-sm text-[var(--foreground)]">
                      Điểm {point.defectId.slice(0, 8).toUpperCase()}
                    </span>
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold border ${
                      point.pins
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                        : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                    }`}>
                      {point.pins ? 'Đã chọn phạm vi' : 'Cần chọn phạm vi'}
                    </span>
                    {point.proposedLocation && (
                      <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[var(--accent-subtle)] text-[var(--accent-ink)] border border-[var(--accent-border)] font-mono">
                        {point.isDroneReference ? 'Vị trí tham khảo từ GPS Drone' : 'Đã chọn vị trí'} · {stationKmLabel(point.proposedLocation.stationMeters)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {purposes.find(option => option.value === point.purpose)?.label} · {measurementTypes.find(option => option.value === String(point.requiredMeasurementType))?.label ?? 'Chưa chọn chỉ số'}
                    {Boolean(overrides[point.defectId]?.purpose || overrides[point.defectId]?.requiredMeasurementType) && ' · Có cấu hình riêng'}
                  </p>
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
              {scopeErrors[point.defectId] && <p role="status" className="text-xs text-[var(--danger)]">
                {scopeErrors[point.defectId]}
              </p>}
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
        overrides={overrides[editingPoint.defectId]}
        common={{ purpose, requiredMeasurementType: measurement }}
        onSave={(values, settings) => savePoint(editingPoint.defectId, values, settings)}
      />
    )}
  </>
}

function PointEditorDialog({ projectId, point, overrides, common, disabled, onCancel, onSave }: {
  projectId: string
  point: DispatchPoint
  disabled: boolean
  onCancel: () => void
  overrides?: PointOverrides
  common: Required<PointOverrides>
  onSave: (values: Partial<DispatchPoint>, settings: PointOverrides) => void
}) {
  const epoch = useAuthStore(state => state.authEpoch)
  const actor = useAuthStore(state => state.user)
  const [draft, setDraft] = useState<DispatchPoint>(() => ({ ...point }))
  const [settings, setSettings] = useState<PointOverrides>(overrides ?? {})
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

  const handlePinsChange = (nextPins?: PointChoice['pins'], changedByUser?: boolean) => {
    // The scope control emits empty pins while reading. An explicit change invalidates the previous selection.
    if (!nextPins && !changedByUser) return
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
        ...(invalidated ? { proposedLocation: null, proposedLocationPinKey: undefined, isDroneReference: undefined } : {}),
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
            instructions: draft.instructions,
            proposedLocation: draft.proposedLocation,
            isDroneReference: draft.isDroneReference,
            proposedLocationPinKey: draft.proposedLocation ? pinKeyOf(draft.pins) : undefined,
          }, settings)}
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
            initialSource={{ routeVersionId: defect.roadSectionVersionId, segmentSetId: point.pins?.segmentSetId }}
            disabled={disabled}
            onChange={(_, pins, changedByUser) => handlePinsChange(pins, changedByUser)}
          />
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <RgSelect
            label="Mục đích đo"
            value={settings.purpose ?? 'common'}
            disabled={disabled}
            options={[{ value: 'common', label: 'Dùng chung · ' + purposes.find(option => option.value === common.purpose)?.label }, ...purposes]}
            onValueChange={purpose => setSettings(old => ({ ...old, purpose: purpose === 'common' ? undefined : purpose as PointChoice['purpose'] }))}
          />
          <RgSelect
            label="Chỉ số đo"
            value={settings.requiredMeasurementType ? String(settings.requiredMeasurementType) : 'common'}
            disabled={disabled}
            options={[{ value: 'common', label: 'Dùng chung · ' + (measurementTypes.find(option => option.value === String(common.requiredMeasurementType))?.label ?? 'Chưa chọn chỉ số') }, ...measurementTypes]}
            onValueChange={value => setSettings(old => ({ ...old, requiredMeasurementType: value === 'common' ? undefined : Number(value) }))}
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
                onSelect={(location, isDroneReference) => {
                  setStaleNotice('')
                  setDraft(old => ({
                    ...old,
                    proposedLocation: location,
                    isDroneReference,
                    proposedLocationPinKey: location ? pinKeyOf(old.pins) : undefined,
                  }))
                }}
              />
            </Suspense>
          </div>
        )}

        <label className="grid gap-1 text-sm font-medium">
          Hướng dẫn riêng cho điểm đo (tùy chọn)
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
