import React, { useEffect, useRef, useState } from 'react'
import { Check, X, Undo2, Info } from 'lucide-react'
import { SegmentItem } from './types'
import { formatQuantity } from '../../../utils/formatQuantity'
import { displayRouteDistance } from '../../../utils/projectDistanceDisplay'
import { stationKmLabel } from '../../../utils/proposalMapChainage'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/arc/popover/popover'
import { AppDialog } from '../../../components/ui/OverlayKit'
import type { useInteractiveWidthEdit } from './useInteractiveWidthEdit'
import {
  deriveInitialDefaultRoadWidth,
  needsReplaceAllConfirmation,
  SURVEY_CORRIDOR_EXCEEDED_ERROR,
} from './widthProfileEditorHelpers'

const widthField = 'h-8 min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2 text-sm tabular-nums focus-visible:ring-1 focus-visible:ring-[var(--accent)]'

export interface SidebarWidthProfileTabProps {
  segments: SegmentItem[]
  routeLengthKm: number
  routeStartKm?: number
  geometryConfirmed: boolean
  selectedSegmentId: string | null
  onSelectSegment?: (seg: SegmentItem) => void
  onUpdateSegmentWidth: (id: string, width: number) => void
  onUpdateAllWidths: (width: number) => void
  isReadOnly?: boolean
  surveyWidthMeters?: number | null
  surveyWidthInput?: string
  surveyWidthError?: string
  onUpdateSurveyWidth?: (value: string) => void
  widthResetKey?: string
  stationOriginMeters: number
  widthEdit?: ReturnType<typeof useInteractiveWidthEdit>
}

export const SidebarWidthProfileTab: React.FC<SidebarWidthProfileTabProps> = ({
  segments,
  routeLengthKm,
  routeStartKm,
  geometryConfirmed,
  selectedSegmentId,
  onSelectSegment,
  onUpdateSegmentWidth,
  onUpdateAllWidths,
  isReadOnly = false,
  surveyWidthMeters = null,
  surveyWidthInput = '',
  surveyWidthError = '',
  onUpdateSurveyWidth,
  widthResetKey = '',
  widthEdit,
  stationOriginMeters,
}) => {
  const [defaultRoadWidthInput, setDefaultRoadWidthInput] = useState<string>('')
  const [defaultWidthError, setDefaultWidthError] = useState<string>('')
  const [confirmApplyAllOpen, setConfirmApplyAllOpen] = useState(false)
  const [pendingApplyWidth, setPendingApplyWidth] = useState<number | null>(null)
  const [batchWidth, setBatchWidth] = useState<string>('')
  const [batchError, setBatchError] = useState<string>('')
  const [rowDrafts, setRowDrafts] = useState<Record<string, string>>({})
  const [rowError, setRowError] = useState<{ index: number; message: string } | null>(null)
  const [widthPage, setWidthPage] = useState(1)
  const hydratedResetKeyRef = useRef<string | null>(null)

  const hasSurveyLimit =
    typeof surveyWidthMeters === 'number' && Number.isFinite(surveyWidthMeters) && surveyWidthMeters > 0
  const canEdit = !isReadOnly && (widthEdit ? widthEdit.canEditWidth : true)

  const originMeters = Number.isFinite(stationOriginMeters) ? stationOriginMeters : 0
  const rangeInput = (offset: number | null) => {
    if (offset === null) return ''
    return widthEdit?.unit === 'km'
      ? Number(((originMeters + offset) / 1000).toFixed(3))
      : Number(offset.toFixed(1))
  }
  const displayStation = (offset: number | null) => offset === null ? '—' : stationKmLabel(originMeters + offset)

  const incompleteRange = widthEdit?.fromOffsetMeters == null || widthEdit.toOffsetMeters == null
  const equalEndpoints = !incompleteRange && Math.abs(widthEdit!.toOffsetMeters! - widthEdit!.fromOffsetMeters!) <= 1e-3
  const ordered = [...segments].sort((a, b) => a.startKm - b.startKm)
  const widthPageSize = 4
  const widthPageCount = Math.max(1, Math.ceil(ordered.length / widthPageSize))
  const visibleWidths = ordered.slice((widthPage - 1) * widthPageSize, widthPage * widthPageSize)
  const validWidths = ordered.map(s => s.roadWidthM).filter(width => Number.isFinite(width) && width > 0)
  const activeIntervals = widthEdit?.currentIntervals ?? ordered.map((seg) => ({
    fromOffsetMeters: seg.fromOffsetMeters ?? Math.round(seg.startKm * 1000 - originMeters),
    toOffsetMeters: seg.toOffsetMeters ?? Math.round(seg.endKm * 1000 - originMeters),
    widthMeters: seg.roadWidthM,
  }))

  useEffect(() => {
    setWidthPage(page => Math.min(page, widthPageCount))
  }, [widthPageCount])

  // Sync FE default road width input only when opening a new draft/project or after Discard (never mutating widthProfile).
  useEffect(() => {
    const scopeSignature = `${widthResetKey}:${activeIntervals.length > 0 ? 'loaded' : 'empty'}`
    if (hydratedResetKeyRef.current === scopeSignature) return
    hydratedResetKeyRef.current = scopeSignature
    setDefaultRoadWidthInput(deriveInitialDefaultRoadWidth(activeIntervals))
    setDefaultWidthError('')
    setConfirmApplyAllOpen(false)
    setPendingApplyWidth(null)
    setRowDrafts({})
    setRowError(null)
  }, [widthResetKey, activeIntervals])

  const applyRowWidth = (idx: number, segId: string, rawText: string) => {
    if (!canEdit) return
    setRowDrafts((prev) => ({ ...prev, [segId]: rawText }))
    const trimmed = rawText.trim()
    if (!trimmed) {
      setRowError({ index: idx, message: 'Bề rộng phải lớn hơn 0 m.' })
      return
    }
    const rawVal = Number(trimmed)
    if (!Number.isFinite(rawVal) || rawVal <= 0) {
      setRowError({ index: idx, message: 'Bề rộng phải lớn hơn 0 m.' })
      return
    }
    if (hasSurveyLimit && rawVal > surveyWidthMeters! + 1e-6) {
      setRowError({
        index: idx,
        message: SURVEY_CORRIDOR_EXCEEDED_ERROR,
      })
      return
    }
    if (widthEdit) {
      const res = widthEdit.updateSingleIntervalWidth(idx, rawVal)
      if (!res.ok) {
        setRowError({ index: idx, message: res.error || 'Bề rộng không hợp lệ.' })
        return
      }
    } else {
      onUpdateSegmentWidth(segId, rawVal)
    }
    setRowDrafts((prev) => {
      if (!(segId in prev)) return prev
      const next = { ...prev }
      delete next[segId]
      return next
    })
    setRowError(null)
  }

  const executeApplyDefaultWidth = (wVal: number) => {
    if (!canEdit) return
    if (widthEdit) {
      const res = widthEdit.updateAllIntervalsWidth(wVal)
      if (!res.ok) setDefaultWidthError(res.error || 'Bề rộng không hợp lệ.')
      else {
        setDefaultWidthError('')
        setRowDrafts({})
        setRowError(null)
      }
      return
    }
    onUpdateAllWidths(wVal)
    setDefaultWidthError('')
    setRowDrafts({})
    setRowError(null)
  }

  const handleRequestApplyDefaultWidth = () => {
    if (!canEdit) return
    const trimmed = defaultRoadWidthInput.trim()
    if (!trimmed) {
      setDefaultWidthError('Vui lòng nhập bề rộng mặc định (> 0 m).')
      return
    }
    const wVal = Number(trimmed)
    if (!Number.isFinite(wVal) || wVal <= 0) {
      setDefaultWidthError('Bề rộng mặt đường phải lớn hơn 0 m.')
      return
    }
    if (hasSurveyLimit && wVal > surveyWidthMeters! + 1e-6) {
      setDefaultWidthError(SURVEY_CORRIDOR_EXCEEDED_ERROR)
      return
    }
    setDefaultWidthError('')
    if (needsReplaceAllConfirmation(activeIntervals)) {
      setPendingApplyWidth(wVal)
      setConfirmApplyAllOpen(true)
      return
    }
    executeApplyDefaultWidth(wVal)
  }

  return (
    <div className="flex flex-col gap-2.5">
      {canEdit && widthEdit && (
        <div className="space-y-1.5">
          <div role="group" aria-label="Phương thức chỉnh bề rộng" className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-1">
            {([{ id: 'map', label: 'Chỉnh trên bản đồ' }, { id: 'manual', label: 'Nhập thủ công' }] as const).map(({ id, label }) => (
              <button key={id} type="button" data-testid={id === 'map' ? 'sidebar-interactive-width-btn' : undefined}
                aria-pressed={widthEdit.active && widthEdit.method === id}
                className={`rounded-md px-2 py-1.5 text-xs font-semibold ${widthEdit.active && widthEdit.method === id ? 'bg-[var(--accent-subtle)] text-[var(--accent-ink)]' : 'hover:bg-[var(--hover-bg)]'}`}
                onClick={() => { if (!widthEdit.active) widthEdit.startWidthEdit(); widthEdit.setMethod(id) }}>
                {label}
              </button>
            ))}
          </div>

          {widthEdit.active && (
            <div data-testid="interactive-width-panel" className="space-y-1.5">
              {widthEdit.method === 'map' ? (
                <div className="space-y-1 text-xs">
                  <p className="text-[var(--text-secondary)]">
                    {widthEdit.step === 'PICK_START' ? 'Chọn điểm đầu trên tuyến' : widthEdit.step === 'PICK_END' ? 'Chọn điểm cuối trên tuyến' : 'Kéo tay nắm ở mép đường'}
                  </p>
                  <p className="font-semibold tabular-nums">
                    {displayStation(widthEdit.fromOffsetMeters)} – {displayStation(widthEdit.toOffsetMeters)}
                    {' · '}{Number.isFinite(widthEdit.previewWidthMeters) ? `${formatQuantity(widthEdit.previewWidthMeters)} m` : 'Chưa nhập bề rộng'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium">Đơn vị lý trình</span>
                    <div role="group" aria-label="Đơn vị lý trình" className="flex gap-1">
                      {(['m', 'km'] as const).map(unit => <button type="button" key={unit}
                        aria-pressed={widthEdit.unit === unit}
                        className={`rounded-md px-2 py-1 text-xs ${widthEdit.unit === unit ? 'bg-[var(--accent-subtle)] text-[var(--accent-ink)]' : 'hover:bg-[var(--hover-bg)]'}`}
                        onClick={() => widthEdit.setUnit(unit)}>{unit === 'km' ? 'Km' : 'm'}</button>)}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {([{ id: 'from', label: 'Lý trình bắt đầu', offset: widthEdit.fromOffsetMeters }, { id: 'to', label: 'Lý trình kết thúc', offset: widthEdit.toOffsetMeters }] as const).map(({ id, label, offset }) => (
                      <label key={id} className="grid min-w-0 gap-1 text-xs">
                        {label}
                        <input type="number" step={widthEdit.unit === 'km' ? '0.001' : '0.1'}
                          className={widthField} value={rangeInput(offset)}
                          onChange={event => widthEdit.updateRangeFromInput(id, event.currentTarget.valueAsNumber)} />
                      </label>
                    ))}
                  </div>
                  <label className="grid gap-1 text-xs">
                    Bề rộng mặt đường (m)
                    <input type="number" step="0.1" min="0.1"
                      className={widthField} value={Number.isFinite(widthEdit.previewWidthMeters) ? widthEdit.previewWidthMeters : ''}
                      onChange={event => widthEdit.updatePreviewWidth(event.currentTarget.valueAsNumber)} />
                  </label>
                </>
              )}
              {(widthEdit.validationError || equalEndpoints) && <p role="alert" className="text-xs text-[var(--danger)]">{widthEdit.validationError || 'Lý trình bắt đầu và kết thúc phải khác nhau.'}</p>}
              <div className="flex flex-wrap items-center gap-1.5">
                <ArcButton size="sm" variant="secondary" data-testid="cancel-interactive-width-btn" onClick={widthEdit.cancelWidthEdit}>Hủy</ArcButton>
                <ArcButton size="sm" variant="primary" data-testid="confirm-interactive-width-btn"
                  disabled={incompleteRange || equalEndpoints || Boolean(widthEdit.validationError) || !Number.isFinite(widthEdit.previewWidthMeters) || widthEdit.previewWidthMeters <= 0}
                  onClick={widthEdit.confirmWidthEdit}>Áp dụng</ArcButton>
                <ArcButton size="sm" variant="ghost" data-testid="finish-interactive-width-btn" onClick={widthEdit.requestFinishWidthEdit}>Kết thúc</ArcButton>
              </div>
            </div>
          )}
        </div>
      )}
      {/* Khối thông số bề rộng khảo sát & bề rộng mặc định mặt đường */}
      <div className="bg-[var(--surface-raised)] p-2.5 rounded-xl border border-[var(--border)] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-[var(--foreground)]">Hồ sơ bề rộng</h3>
          <div className="flex items-center gap-1.5">
            {canEdit && widthEdit?.canUndo && (
              <button
                type="button"
                onClick={widthEdit.undoLastWidthChange}
                title="Hoàn tác thao tác gần nhất"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border border-[var(--border)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-muted)] text-[var(--foreground)] cursor-pointer"
              >
                <Undo2 className="w-3 h-3" />
                <span>Hoàn tác</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 border-t border-[var(--border-subtle)] pt-2 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1">
            <label
              htmlFor="rg-survey-width-input"
              title="Bề rộng hành lang khảo sát theo hồ sơ kỹ thuật; là giới hạn tối đa cho từng khoảng mặt đường."
              className="text-[11px] font-semibold text-[var(--text-secondary)]"
            >
              Bề rộng khảo sát (m)
            </label>
            {onUpdateSurveyWidth ? (
              <input
                id="rg-survey-width-input"
                data-testid="survey-width-input"
                type="number"
                step="0.5"
                min="0.5"
                disabled={!canEdit}
                value={surveyWidthInput}
                onChange={(e) => onUpdateSurveyWidth(e.target.value)}
                placeholder="Nhập số mét"
                className="h-8 w-full min-w-0 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 text-right font-mono text-xs font-medium tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] disabled:opacity-60"
              />
            ) : (
              <span className="flex h-8 items-center font-mono text-xs font-medium tabular-nums text-[var(--foreground)]">
                {hasSurveyLimit ? `${formatQuantity(surveyWidthMeters!)} m` : 'Chưa có dữ liệu'}
              </span>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-1">
            <label
              htmlFor="rg-default-road-width-input"
              title="Bề rộng mặt đường khởi tạo toàn tuyến; không giới hạn việc chỉnh riêng từng khoảng trong hành lang khảo sát."
              className="text-[11px] font-semibold text-[var(--text-secondary)]"
            >
              Bề rộng mặc định (m)
            </label>
            {canEdit ? (
              <input
                id="rg-default-road-width-input"
                data-testid="default-road-width-input"
                type="number"
                step="0.1"
                min="0.1"
                value={defaultRoadWidthInput}
                onChange={(e) => {
                  setDefaultRoadWidthInput(e.target.value)
                  if (defaultWidthError) setDefaultWidthError('')
                }}
                placeholder="Nhập số mét"
                className="h-8 w-full min-w-0 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 text-right font-mono text-xs font-medium tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            ) : (
              <span className="flex h-8 items-center font-mono text-xs font-medium tabular-nums text-[var(--foreground)]">
                {defaultRoadWidthInput ? `${formatQuantity(Number(defaultRoadWidthInput))} m` : 'Theo từng khoảng'}
              </span>
            )}
          </div>
        </div>

        {canEdit && (
          <div className="flex flex-col gap-1">
            <button
              type="button"
              data-testid="apply-default-width-btn"
              onClick={handleRequestApplyDefaultWidth}
              className="inline-flex h-8 w-full items-center justify-center rounded-lg px-3 text-xs font-semibold [background:var(--cta-bg)] text-[var(--cta-fg)] transition-colors hover:[background:var(--cta-hover-bg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] cursor-pointer"
            >
              Áp dụng toàn tuyến
            </button>
          </div>
        )}

        {surveyWidthError && (
          <p role="alert" data-testid="survey-width-error" className="text-[11px] font-medium text-[var(--danger)]">
            {surveyWidthError}
          </p>
        )}
        {defaultWidthError && (
          <p role="alert" data-testid="default-road-width-error" className="text-[11px] font-medium text-[var(--danger)]">
            {defaultWidthError}
          </p>
        )}
        {widthEdit?.statusMessage && !defaultWidthError && !surveyWidthError && (
          <p role="status" data-testid="width-edit-status" className="text-[11px] font-medium text-[var(--success)]">
            {widthEdit.statusMessage}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
          <span className="text-xs text-[var(--text-secondary)]">
            {geometryConfirmed ? 'Hình học đã xác nhận' : 'Hình học chưa xác nhận'}
          </span>
          <Popover>
            <PopoverTrigger type="button" className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--hover-bg)] hover:text-[var(--foreground)]">
              <Info aria-hidden size={14} />
              <span>Thông tin hình học</span>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[min(20rem,calc(100vw-20px))]">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                {[
                  ['Chiều dài tuyến', routeLengthKm > 0 ? displayRouteDistance(routeLengthKm) : 'Chưa có dữ liệu'],
                  ['Số khoảng bề rộng', segments.length],
                  ['Bề rộng nhỏ nhất', validWidths.length ? `${formatQuantity(Math.min(...validWidths))} m` : 'Chưa có dữ liệu'],
                  ['Bề rộng lớn nhất', validWidths.length ? `${formatQuantity(Math.max(...validWidths))} m` : 'Chưa có dữ liệu'],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-[var(--text-secondary)]">{label}</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--foreground)] tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Thanh chỉnh đồng loạt nhiều khoảng đã chọn */}
      {canEdit && widthEdit && widthEdit.selectedIntervalIndices.length > 0 && (
        <div
          data-testid="width-batch-edit-bar"
          className="p-2.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] space-y-2 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[var(--foreground)]">
              Đã chọn {widthEdit.selectedIntervalIndices.length} khoảng
            </span>
            <button
              type="button"
              onClick={() => {
                widthEdit.clearIntervalSelection()
                setBatchError('')
              }}
              className="text-[11px] text-[var(--text-secondary)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>Bỏ chọn</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              step="0.1"
              min="0.1"
              aria-label="Bề rộng áp dụng cho các khoảng đã chọn (m)"
              value={batchWidth}
              onChange={(e) => {
                setBatchWidth(e.target.value)
                setBatchError('')
              }}
              placeholder={hasSurveyLimit ? `Bề rộng (≤ ${formatQuantity(surveyWidthMeters!)} m)` : 'Nhập bề rộng (m)'}
              className="flex-1 h-7 px-2 rounded-md bg-[var(--surface-raised)] border border-[var(--border)] text-xs tabular-nums font-medium text-[var(--foreground)]"
            />
            <button
              type="button"
              onClick={() => {
                const res = widthEdit.applyBatchSelectedWidth(parseFloat(batchWidth))
                if (!res.ok) setBatchError(res.error || 'Giá trị bề rộng không hợp lệ.')
                else {
                  setBatchWidth('')
                  setBatchError('')
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 h-7 rounded-md [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] font-semibold text-xs cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Áp dụng</span>
            </button>
          </div>
          {batchError && <p role="alert" className="text-[11px] font-medium text-[var(--danger)]">{batchError}</p>}
        </div>
      )}

      {/* Danh sách các khoảng bề rộng đã thiết lập */}
      <section>
        <h3 className="text-sm font-semibold text-[var(--foreground)]">Các khoảng bề rộng</h3>
        <div className="mt-2 flex flex-col gap-1.5">
        {visibleWidths.map((seg) => {
          const idx = ordered.findIndex(item => item.id === seg.id)
          const width = seg.roadWidthM
          const isChecked = widthEdit?.selectedIntervalIndices.includes(idx) ?? false
          const isActiveOnMap = widthEdit?.active && widthEdit.activeIntervalIndex === idx
          const isSelected = seg.id === selectedSegmentId || isChecked || isActiveOnMap
          const currentRowErr = rowError?.index === idx ? rowError.message : ''

          return (
            <div
              key={seg.id}
              data-testid={`width-interval-card-${idx}`}
              onClick={() => {
                onSelectSegment?.(seg)
                if (canEdit && widthEdit) {
                  widthEdit.selectIntervalForEdit(idx)
                }
              }}
              className={`p-2.5 rounded-xl border transition-colors flex flex-col gap-2 cursor-pointer ${
                isSelected
                  ? 'bg-[var(--selected-bg)] border-[var(--accent-border)]'
                  : 'bg-[var(--surface-raised)] border-[var(--border)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {canEdit && widthEdit && (
                    <input
                      type="checkbox"
                      aria-label={`Chọn ${seg.code}`}
                      checked={isChecked}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => widthEdit.toggleIntervalSelection(idx)}
                      className="w-3.5 h-3.5 accent-[var(--accent)] cursor-pointer shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="tabular-nums text-xs font-bold text-[var(--foreground)]">
                      {stationKmLabel(Math.round(seg.startKm * 1000))} – {stationKmLabel(Math.round(seg.endKm * 1000))}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      Dài {displayRouteDistance(seg.lengthKm)}
                    </div>
                  </div>
                </div>

                <div
                  className="flex items-center gap-1.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  {canEdit ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        aria-label={`Bề rộng ${seg.code} (m)`}
                        value={seg.id in rowDrafts ? rowDrafts[seg.id] : (Number.isFinite(width) ? String(width) : '')}
                        onChange={(e) => applyRowWidth(idx, seg.id, e.target.value)}
                        className="w-16 h-7 px-2 rounded-md bg-[var(--surface-subtle)] border border-[var(--border)] font-mono text-xs tabular-nums font-medium text-[var(--foreground)] text-right focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                      />
                      <span className="text-[11px] text-[var(--text-muted)]">m</span>
                    </div>
                  ) : (
                    <span className="text-xs tabular-nums font-medium text-[var(--foreground)]">
                      {Number.isFinite(width) && width > 0 ? `${formatQuantity(width)} m` : '—'}
                    </span>
                  )}
                </div>
              </div>


              {currentRowErr && (
                <p role="alert" className="text-[11px] font-medium text-[var(--danger)]">
                  {currentRowErr}
                </p>
              )}
            </div>
          )
        })}
        </div>
        {widthPageCount > 1 && (
          <div className="mt-2 flex items-center justify-between gap-2 text-xs">
            <button type="button" className="rounded-md px-2 py-1 border border-[var(--border)] disabled:opacity-50" disabled={widthPage === 1} onClick={() => setWidthPage(page => Math.max(1, page - 1))}>Trang trước</button>
            <span className="text-[var(--text-secondary)]">Trang {widthPage}/{widthPageCount}</span>
            <button type="button" className="rounded-md px-2 py-1 border border-[var(--border)] disabled:opacity-50" disabled={widthPage === widthPageCount} onClick={() => setWidthPage(page => Math.min(widthPageCount, page + 1))}>Trang sau</button>
          </div>
        )}
      </section>

      <AppDialog
        open={confirmApplyAllOpen}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmApplyAllOpen(false)
            setPendingApplyWidth(null)
          }
        }}
        title="Áp dụng bề rộng mặc định toàn tuyến?"
        size="sm"
        footer={
          <>
            <ArcButton
              type="button"
              variant="secondary"
              size="sm"
              data-testid="cancel-apply-default-width-btn"
              onClick={() => {
                setConfirmApplyAllOpen(false)
                setPendingApplyWidth(null)
              }}
            >
              Hủy
            </ArcButton>
            <button
              type="button"
              data-testid="confirm-apply-default-width-btn"
              onClick={() => {
                const targetWidth = pendingApplyWidth
                setConfirmApplyAllOpen(false)
                setPendingApplyWidth(null)
                if (targetWidth !== null) executeApplyDefaultWidth(targetWidth)
              }}
              className="inline-flex h-8 items-center justify-center rounded-lg px-3 text-xs font-semibold [background:var(--cta-bg)] text-[var(--cta-fg)] transition-colors hover:[background:var(--cta-hover-bg)] cursor-pointer"
            >
              Áp dụng toàn tuyến
            </button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)]">
          Áp dụng bề rộng mới cho toàn tuyến sẽ thay thế các khoảng bề rộng đã chỉnh.
        </p>
      </AppDialog>
    </div>
  )
}
