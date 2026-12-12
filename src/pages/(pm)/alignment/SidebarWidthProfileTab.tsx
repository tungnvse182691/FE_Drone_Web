import React, { useState } from 'react'
import { Sliders, SlidersHorizontal, Check, X, Undo2 } from 'lucide-react'
import { SegmentItem } from './types'
import { formatQuantity } from '../../../utils/formatQuantity'
import { displayRouteDistance } from '../../../utils/projectDistanceDisplay'
import { stationKmLabel } from '../../../utils/proposalMapChainage'
import type { useInteractiveWidthEdit } from './useInteractiveWidthEdit'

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
  widthEdit,
}) => {
  const [batchWidth, setBatchWidth] = useState<string>('')
  const [batchError, setBatchError] = useState<string>('')
  const [rowError, setRowError] = useState<{ index: number; message: string } | null>(null)

  const hasSurveyLimit =
    typeof surveyWidthMeters === 'number' && Number.isFinite(surveyWidthMeters) && surveyWidthMeters > 0
  const maxWidth = hasSurveyLimit ? surveyWidthMeters! : 60
  const canEdit = !isReadOnly && (widthEdit ? widthEdit.canEditWidth : true)

  const ordered = [...segments].sort((a, b) => a.startKm - b.startKm)
  const validWidths = ordered.map(s => s.roadWidthM).filter(width => Number.isFinite(width) && width > 0)
  const complete = ordered.length > 0 && validWidths.length === ordered.length
    && routeStartKm !== undefined && Math.abs(ordered[0].startKm - routeStartKm) < 1e-8
    && Math.abs(ordered.at(-1)!.endKm - ordered[0].startKm - routeLengthKm) < 1e-8
    && ordered.every((s, index) => s.lengthKm > 0 && Math.abs(s.endKm - s.startKm - s.lengthKm) < 1e-8
      && (!index || Math.abs(ordered[index - 1].endKm - s.startKm) < 1e-8))
  const area = complete ? ordered.reduce((sum, s) => sum + s.lengthKm * 1000 * s.roadWidthM, 0) : null

  const applyRowWidth = (idx: number, segId: string, rawVal: number) => {
    if (!canEdit) return
    if (!Number.isFinite(rawVal) || rawVal <= 0) {
      setRowError({ index: idx, message: 'Bề rộng phải lớn hơn 0 m.' })
      return
    }
    if (hasSurveyLimit && rawVal > surveyWidthMeters! + 1e-6) {
      setRowError({
        index: idx,
        message: `Vượt bề rộng khảo sát (${formatQuantity(surveyWidthMeters!)} m).`,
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
    setRowError(null)
  }

  const applyAllWidth = (wVal: number) => {
    if (!canEdit) return
    if (hasSurveyLimit && wVal > surveyWidthMeters! + 1e-6) return
    if (widthEdit) {
      const res = widthEdit.updateAllIntervalsWidth(wVal)
      if (!res.ok) setBatchError(res.error || 'Bề rộng không hợp lệ.')
      else setBatchError('')
      return
    }
    onUpdateAllWidths(wVal)
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Khối thông số bề rộng khảo sát + tóm tắt diện tích */}
      <div className="bg-[var(--surface-raised)] p-3 rounded-xl border border-[var(--border)] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[var(--foreground)] flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
            <span>Hồ sơ bề rộng</span>
          </span>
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
            {canEdit && widthEdit?.canEditWidth && (
              <button
                type="button"
                data-testid="sidebar-interactive-width-btn"
                onClick={() => (widthEdit.active ? widthEdit.requestFinishWidthEdit() : widthEdit.startWidthEdit())}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  widthEdit.active
                    ? 'border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-ink)]'
                    : '[background:var(--cta-bg)] text-[var(--cta-fg)]'
                }`}
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>{widthEdit.active ? 'Xong' : 'Chỉnh trên bản đồ'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Bề rộng khảo sát — phân biệt rõ với bề rộng mặt đường từng khoảng */}
        <div className="flex flex-col gap-1 pt-1 border-t border-[var(--border-subtle)]">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="rg-survey-width-input" className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Bề rộng khảo sát (m)
            </label>
            {onUpdateSurveyWidth ? (
              <div className="flex items-center gap-1">
                <input
                  id="rg-survey-width-input"
                  data-testid="survey-width-input"
                  type="number"
                  step="0.5"
                  min="0.5"
                  disabled={!canEdit}
                  value={surveyWidthInput}
                  onChange={(e) => onUpdateSurveyWidth(e.target.value)}
                  placeholder="VD: 20"
                  className="w-20 h-7 px-2 rounded-md bg-[var(--surface-subtle)] disabled:opacity-60 border border-[var(--border)] text-xs tabular-nums font-medium text-[var(--foreground)] text-right focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                />
                <span className="text-[11px] text-[var(--text-muted)]">m</span>
              </div>
            ) : (
              <span className="text-xs tabular-nums font-medium text-[var(--foreground)]">
                {hasSurveyLimit ? `${formatQuantity(surveyWidthMeters!)} m` : 'Chưa có dữ liệu'}
              </span>
            )}
          </div>
          <p className="text-[10px] text-[var(--text-muted)]">
            Phạm vi khảo sát toàn hành lang — giới hạn tối đa cho bề rộng mặt đường.
          </p>
          {surveyWidthError && (
            <p role="alert" data-testid="survey-width-error" className="text-[11px] font-medium text-[var(--danger)]">
              {surveyWidthError}
            </p>
          )}
        </div>

        <p className="text-xs text-[var(--text-secondary)]">
          {geometryConfirmed ? 'Hình học đã xác nhận' : 'Hình học chưa xác nhận'}
        </p>
        <dl className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-subtle)]">
          {[
            ['Chiều dài tuyến', routeLengthKm > 0 ? displayRouteDistance(routeLengthKm) : '—'],
            ['Số khoảng bề rộng', segments.length],
            ['Bề rộng nhỏ nhất', validWidths.length ? `${formatQuantity(Math.min(...validWidths))} m` : '—'],
            ['Bề rộng lớn nhất', validWidths.length ? `${formatQuantity(Math.max(...validWidths))} m` : '—'],
            ...(area === null ? [] : [['Diện tích mặt đường', `${formatQuantity(area)} m²`]]),
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-[var(--text-secondary)]">{label}</dt>
              <dd className="text-sm font-semibold text-[var(--foreground)]">{value}</dd>
            </div>
          ))}
        </dl>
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
              max={maxWidth}
              aria-label="Bề rộng áp dụng cho các khoảng đã chọn (m)"
              value={batchWidth}
              onChange={(e) => {
                setBatchWidth(e.target.value)
                setBatchError('')
              }}
              placeholder={`Bề rộng (≤ ${formatQuantity(maxWidth)} m)`}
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
              className="inline-flex items-center gap-1 px-2.5 h-7 rounded-md [background:var(--cta-bg)] text-[var(--cta-fg)] font-semibold text-xs cursor-pointer"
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
        {ordered.map((seg, idx) => {
          const width = seg.roadWidthM
          const areaM2 = seg.lengthKm * 1000 * width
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
                      {Number.isFinite(areaM2) && areaM2 > 0 && width > 0 ? ` · ${formatQuantity(areaM2)} m²` : ''}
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
                        max={maxWidth}
                        aria-label={`Bề rộng ${seg.code} (m)`}
                        value={Number.isFinite(width) ? width : ''}
                        onChange={(e) => applyRowWidth(idx, seg.id, parseFloat(e.target.value))}
                        className="w-16 h-7 px-2 rounded-md bg-[var(--surface-subtle)] border border-[var(--border)] text-xs tabular-nums font-medium text-[var(--foreground)] text-right focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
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
      </section>

      {/* Đặt nhanh toàn tuyến — ẩn/khóa nút vượt surveyWidthMeters */}
      {canEdit && (
        <div className="bg-[var(--surface-subtle)] p-2.5 rounded-xl border border-[var(--border)] flex flex-col gap-1.5 text-xs">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">Đặt nhanh toàn tuyến:</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {[3.0, 4.0, 6.0, 8.0, 10.0].map((wVal) => {
              const exceeds = hasSurveyLimit && wVal > surveyWidthMeters! + 1e-6
              return (
                <button
                  key={wVal}
                  type="button"
                  disabled={exceeds}
                  onClick={() => applyAllWidth(wVal)}
                  title={
                    exceeds
                      ? `Vượt bề rộng khảo sát (${formatQuantity(surveyWidthMeters!)} m)`
                      : `Đặt toàn tuyến rộng ${wVal} m`
                  }
                  className="px-2.5 py-1 rounded-md bg-[var(--surface-raised)] border border-[var(--border)] hover:border-[var(--accent)] disabled:opacity-40 disabled:cursor-not-allowed text-[var(--foreground)] text-[11px] tabular-nums font-semibold transition-colors cursor-pointer"
                >
                  {wVal}m
                </button>
              )
            })}
          </div>
          {batchError && !widthEdit?.selectedIntervalIndices.length && (
            <p role="alert" className="text-[11px] font-medium text-[var(--danger)]">{batchError}</p>
          )}
        </div>
      )}
    </div>
  )
}
