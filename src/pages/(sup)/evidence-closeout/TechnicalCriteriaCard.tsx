import React from 'react'
import { CaseItem } from './types'
import { Icon } from '../../../components/ui/Icon'
import { fmtTime, missingReasonText, NO_DATA } from './acceptanceLabels'
import { UNVERIFIED_CLAIM_LABEL } from '../../../api/services/acceptanceExecutionTime'
import { fieldMeasurementName } from '../../(pm)/field-tasks/FieldSubmissionBlock'

const KNOWN_METHOD_OR_INSTRUMENT_LABELS: Record<string, string> = {
  MANUAL: 'Đo thủ công',
  VISUAL: 'Quan sát trực quan',
  ESTIMATE: 'Ước lượng',
  LASER: 'Máy đo laser',
  LASER_SCAN: 'Quét laser',
  RULER: 'Thước đo',
  TAPE: 'Thước dây',
  TAPE_MEASURE: 'Thước dây',
  MEASURING_TAPE: 'Thước dây',
  STRAIGHTEDGE: 'Thước thẳng 3m',
  CALIPER: 'Thước kẹp',
  DEPTH_GAUGE: 'Thước đo độ sâu',
  LEVEL: 'Máy thủy bình',
  TOTAL_STATION: 'Máy toàn đạc',
}

export function formatMeasurementDetailLabel(raw?: string | null): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  const key = trimmed.toUpperCase().replace(/[\s-]+/g, '_')
  return KNOWN_METHOD_OR_INSTRUMENT_LABELS[key] || trimmed
}

export function formatMeasurementMethodInstrument(method?: string | null, instrument?: string | null): string {
  const parts = [formatMeasurementDetailLabel(method), formatMeasurementDetailLabel(instrument)].filter(
    (v): v is string => Boolean(v),
  )
  return [...new Set(parts)].join(' · ') || 'Chưa có thông tin'
}

export interface TechnicalCriteriaCardProps {
  currentItem: CaseItem
  isSupervisorView: boolean
  onAcceptItem: () => void
}

/**
 * Hiển thị đầy đủ thông tin thi công, số đo bản nộp, cảnh báo bằng chứng theo đúng contract
 * (phân biệt snapshot tiếp nhận `readiness`/`missing_reasons` với trạng thái hiện hành `current_repair`).
 */
export const TechnicalCriteriaCard: React.FC<TechnicalCriteriaCardProps> = ({
  currentItem,
}) => {
  const supplement = currentItem.pending_step === 'SUPPLEMENT'
  const rework = currentItem.status === 'REWORK_REQUIRED'
  const hasNotes = Boolean(currentItem.load_notes && currentItem.load_notes.length > 0)
  const measurements = currentItem.measurements || []
  const missingReasons = (currentItem.missing_reasons || []).filter(
    (code) => code !== 'AFTER_ATTEMPT_BINDING_UNAVAILABLE',
  )
  const hasCurrentDecision = Boolean(currentItem.current_repair?.reviewId && currentItem.current_repair?.reviewDecision)

  const execDisplay = currentItem.execution_time_display
  const startDisplayAt = execDisplay ? execDisplay.start.displayAt : currentItem.construction_start
  const finishDisplayAt = execDisplay ? execDisplay.finish.displayAt : currentItem.construction_end
  const hasExecutionMeta = Boolean(
    currentItem.crew_display ||
      currentItem.task_code ||
      currentItem.route_name ||
      currentItem.execution_pattern?.determinable ||
      startDisplayAt ||
      finishDisplayAt ||
      execDisplay?.performed === false ||
      currentItem.submitted_at,
  )

  if (!supplement && !rework && !hasNotes && !hasExecutionMeta && measurements.length === 0 && missingReasons.length === 0) {
    return null
  }

  return (
    <section className="space-y-3 text-xs" aria-label="Thông tin thi công, số đo và lưu ý nghiệm thu" data-testid="acceptance-technical-card">
      {supplement && (
        <div className="p-3 bg-sky-500/10 border border-sky-500/25 rounded-xl space-y-1" role="status">
          <div className="flex items-center gap-1.5 text-sky-800 dark:text-sky-300 font-semibold">
            <Icon name="upload_file" size={15} className="shrink-0" />
            <span>Đang chờ đội hiện trường bổ sung hồ sơ</span>
          </div>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            Bản nộp #{currentItem.submission_revision ?? '—'} (lần thi công #{currentItem.attempts_count ?? '—'}) đã được PM yêu cầu bổ sung.
          </p>
        </div>
      )}

      {rework && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-xl space-y-1">
          <div className="flex items-center gap-1.5 text-[var(--danger)] font-semibold">
            <Icon name="error" size={15} className="shrink-0" />
            <span>Hạng mục cần sửa lại</span>
          </div>
          {currentItem.rework_reason && (
            <p className="text-[var(--text-secondary)] leading-relaxed">
              <strong className="text-[var(--foreground)]">Lý do:</strong> {currentItem.rework_reason}
            </p>
          )}
        </div>
      )}

      {hasExecutionMeta && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-sm text-[var(--foreground)]">Thông tin thi công &amp; bản nộp</h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--foreground)]">
                {currentItem.track_type === 'FAST_TRACK' ? 'Xử lý nhanh (Fast Track)' : 'Sửa chữa thông thường (Normal)'}
              </span>
              {currentItem.execution_pattern?.determinable && (
                <span
                  data-testid="acceptance-execution-pattern"
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                    currentItem.execution_pattern.code === 'ONLINE'
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                      : currentItem.execution_pattern.code === 'HYBRID'
                        ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25'
                        : 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/25'
                  }`}
                >
                  {currentItem.execution_pattern.label}
                </span>
              )}
            </div>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
            {currentItem.task_code && (
              <div>
                <dt className="text-[var(--text-muted)]">Mã nhiệm vụ</dt>
                <dd className="font-mono font-semibold text-[var(--foreground)] break-all">{currentItem.task_code}</dd>
              </div>
            )}
            {currentItem.crew_display && (
              <div>
                <dt className="text-[var(--text-muted)]">Đội thi công</dt>
                <dd className="font-semibold text-[var(--foreground)]">{currentItem.crew_display}</dd>
              </div>
            )}
            {currentItem.route_name && (
              <div>
                <dt className="text-[var(--text-muted)]">Tuyến đường</dt>
                <dd className="font-semibold text-[var(--foreground)]">{currentItem.route_name}</dd>
              </div>
            )}
            {currentItem.chainage && currentItem.chainage !== NO_DATA && (
              <div>
                <dt className="text-[var(--text-muted)]">Lý trình quan sát</dt>
                <dd className="font-semibold text-[var(--foreground)]">{currentItem.chainage}</dd>
              </div>
            )}
            {currentItem.submitted_at && (
              <div>
                <dt className="text-[var(--text-muted)]">Thời điểm nộp hồ sơ</dt>
                <dd className="font-semibold text-[var(--foreground)]">{fmtTime(currentItem.submitted_at)}</dd>
              </div>
            )}
            {execDisplay?.performed === false ? (
              <div className="sm:col-span-2">
                <dt className="text-[var(--text-muted)]">Thời gian thi công</dt>
                <dd className="font-semibold text-[var(--foreground)]">
                  Chưa thực hiện thi công{execDisplay.unperformedReason ? ` (${execDisplay.unperformedReason})` : ''}
                </dd>
              </div>
            ) : (
              <>
                <div>
                  <dt className="text-[var(--text-muted)]">Bắt đầu thi công</dt>
                  <dd className="font-semibold text-[var(--foreground)]">{startDisplayAt ? fmtTime(startDisplayAt) : NO_DATA}</dd>
                  {execDisplay?.start.status === 'CLAIMED_UNVERIFIED' && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">{UNVERIFIED_CLAIM_LABEL}</p>
                  )}
                  {(execDisplay?.start.status === 'CLAIMED_UNVERIFIED' || execDisplay?.start.status === 'SERVER_ONLY') &&
                    execDisplay.start.serverReceivedAt && (
                      <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        Máy chủ tiếp nhận: {fmtTime(execDisplay.start.serverReceivedAt)}
                      </p>
                    )}
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Kết thúc thi công</dt>
                  <dd className="font-semibold text-[var(--foreground)]">{finishDisplayAt ? fmtTime(finishDisplayAt) : NO_DATA}</dd>
                  {execDisplay?.finish.status === 'CLAIMED_UNVERIFIED' && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">{UNVERIFIED_CLAIM_LABEL}</p>
                  )}
                  {(execDisplay?.finish.status === 'CLAIMED_UNVERIFIED' || execDisplay?.finish.status === 'SERVER_ONLY') &&
                    execDisplay.finish.serverReceivedAt && (
                      <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        Máy chủ tiếp nhận: {fmtTime(execDisplay.finish.serverReceivedAt)}
                      </p>
                    )}
                </div>
              </>
            )}
          </dl>
        </div>
      )}

      {measurements.length > 0 && (() => {
        const hasAnyNotes = measurements.some((m) => Boolean(m.notes?.trim()))
        return (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-2" data-testid="acceptance-measurements">
            <h3 className="font-bold text-sm text-[var(--foreground)]">Số đo bản nộp ({measurements.length})</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                    <th className="py-1.5 pr-3 font-semibold">Loại đo</th>
                    <th className="py-1.5 pr-3 font-semibold">Giá trị</th>
                    <th className={`py-1.5 ${hasAnyNotes ? 'pr-3 ' : ''}font-semibold`}>Phương pháp / Dụng cụ</th>
                    {hasAnyNotes && <th className="py-1.5 font-semibold">Ghi chú</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {measurements.map((m, idx) => (
                    <tr key={m.sampleId || idx}>
                      <td className="py-1.5 pr-3 font-medium text-[var(--foreground)]">
                        {fieldMeasurementName(undefined, m.type)}
                      </td>
                      <td className="py-1.5 pr-3 tabular-nums font-semibold text-[var(--foreground)]">
                        {m.value != null ? `${m.value}${m.unit ? ` ${m.unit}` : ''}` : m.unknownReason || 'Chưa có thông tin'}
                      </td>
                      <td className={`py-1.5 ${hasAnyNotes ? 'pr-3 ' : ''}text-[var(--text-secondary)]`}>
                        {formatMeasurementMethodInstrument(m.method, m.instrument)}
                      </td>
                      {hasAnyNotes && (
                        <td className="py-1.5 text-[var(--text-secondary)] whitespace-pre-wrap">
                          {m.notes?.trim() || 'Chưa có thông tin'}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      })()}

      {missingReasons.length > 0 && (
        hasCurrentDecision ? (
          <details className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs">
            <summary className="cursor-pointer font-semibold text-[var(--text-secondary)]">
              Thông tin kiểm tra lúc tiếp nhận (lịch sử · {missingReasons.length} mục)
            </summary>
            <ul className="mt-2 list-disc pl-4 space-y-1 text-[var(--text-secondary)]">
              {missingReasons.map((code) => (
                <li key={code}>{missingReasonText(code)}</li>
              ))}
            </ul>
          </details>
        ) : (
          <div
            className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-1.5 text-amber-900 dark:text-amber-200"
            role="status"
          >
            <p className="font-semibold">
              Cảnh báo bằng chứng tại thời điểm tiếp nhận
            </p>
            <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
              {missingReasons.map((code) => (
                <li key={code}>{missingReasonText(code)}</li>
              ))}
            </ul>
          </div>
        )
      )}

      {hasNotes && (
        <div role="alert" className="p-2.5 text-[11px] text-[var(--danger)] bg-rose-500/10 border border-rose-500/25 rounded-xl space-y-0.5">
          {currentItem.load_notes!.map((n, i) => (<div key={i}>{n}</div>))}
        </div>
      )}
    </section>
  )
}
export default TechnicalCriteriaCard
