import React, { useEffect, useState } from 'react'
import { acceptanceService, type CloseoutLineageSource, type SubmissionLineage, type SubmissionVersion } from '../../../api/services/acceptanceService'
import { UNVERIFIED_CLAIM_LABEL } from '../../../api/services/acceptanceExecutionTime'
import { EvidencePhoto } from './EvidencePhoto'
import { beErrorText, fmtTime, NO_DATA } from './acceptanceLabels'
import { formatMeasurementMethodInstrument } from './TechnicalCriteriaCard'
import { fieldMeasurementName } from '../../(pm)/field-tasks/FieldSubmissionBlock'

const DECISION_LABEL: Record<string, string> = { SUPPLEMENT: 'PM yêu cầu bổ sung', ACCEPT: 'PM chấp nhận hồ sơ', CONFIRM: 'Xác nhận kết quả đo', NO_DEFECT: 'Kết quả FIELD không có lỗi' }
const label = (v: SubmissionVersion) => `Bản nộp #${v.revision ?? '?'}${v.effective ? ' (hiện hành)' : ''}`

/**
 * Lịch sử các bản nộp của hạng mục: bản #1 vs #2…, lý do SUPPLEMENT, review GẮN THEO TỪNG BẢN (không lấy review bản cũ cho bản mới),
 * mốc thi công (lần thi công) tách khỏi thời điểm nộp. Dùng dữ liệu Backend từ cùng lượt mở chi tiết.
 */
export const SubmissionHistoryPanel: React.FC<{ projectId: string; packageId: string; itemId: string; source?: CloseoutLineageSource; reloadKey?: string }> = ({ projectId, packageId, itemId, source, reloadKey }) => {
  const [data, setData] = useState<SubmissionLineage | null>(null)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState<{ source: CloseoutLineageSource | undefined }>()
  const [left, setLeft] = useState('')
  const [right, setRight] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setData(null); setError('')
    const initialRead = refresh && refresh.source === source ? undefined : source
    acceptanceService.getSubmissionLineage(projectId, packageId, itemId, signal, true, initialRead)
      .then((d) => {
        if (signal.aborted) return
        setData(d)
        const vs = d.versions
        const cur = vs.find((v) => v.effective) || vs[vs.length - 1]
        const prev = vs.filter((v) => v !== cur).slice(-1)[0]
        setRight(cur?.submissionId || ''); setLeft(prev?.submissionId || '')
      })
      .catch((e) => { if (!signal.aborted) setError(beErrorText(e)) })
    return () => controller.abort()
  }, [projectId, packageId, itemId, reloadKey, source, refresh])

  const shell = (children: React.ReactNode) => (
    <section className="bg-[var(--surface-raised)] rounded-xl p-5 border border-[var(--border)] shadow-2xs space-y-3" data-testid="submission-history">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold text-base text-[var(--foreground)]">Lịch sử bản nộp và đánh giá hồ sơ</h2>
        <button type="button" onClick={() => setRefresh({ source })} className="text-xs font-medium text-[var(--accent-ink)] hover:underline cursor-pointer">Đọc lại</button>
      </div>
      {children}
    </section>
  )
  if (error) return shell(<p role="alert" className="text-xs text-[var(--danger)] break-words">Không đọc được lịch sử bản nộp: {error}</p>)
  if (!data) return shell(<p role="status" className="text-xs text-[var(--text-muted)]">Đang đọc lịch sử bản nộp…</p>)
  if (!data.versions.length) return shell(<><p className="text-xs text-[var(--text-secondary)]">Máy chủ chưa ghi nhận bản nộp nào cho hạng mục này.</p>{data.notes.map((n) => <p key={n} role="alert" className="text-xs text-[var(--danger)] break-words">{n}</p>)}</>)

  const lv = data.versions.find((v) => v.submissionId === left)
  const rv = data.versions.find((v) => v.submissionId === right)
  const afterOf = (v?: SubmissionVersion) => v ? [...v.evidence].reverse().find((e) => e.purpose === 'AFTER') ?? v.evidence[0] ?? null : null
  const pane = (v: SubmissionVersion | undefined, who: string) => (
    <div className="space-y-1.5 min-w-0">
      <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">{who}: {v ? label(v) : 'Chưa chọn'}</span>
      <div className="h-48 rounded-lg overflow-hidden border border-[var(--border)] bg-slate-950">
        <EvidencePhoto projectId={projectId} photo={afterOf(v)} alt={`Ảnh ${v ? label(v) : ''}`} emptyText="Bản nộp này không có ảnh" fit="contain" />
      </div>
      {v && <p className="text-[10px] text-[var(--text-muted)]">Nhận lúc {fmtTime(v.receivedAt)} · {v.evidence.length} ảnh</p>}
    </div>
  )
  return shell(
    <>
      {data.notes.map((n) => <p key={n} role="alert" className="text-xs text-[var(--danger)] break-words">{n}</p>)}
      <div className="space-y-2">
        {data.versions.map((v) => (
          <div key={v.submissionId} className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-xs space-y-1" data-testid="submission-version">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[var(--foreground)]">{label(v)}</span>
              <span className="text-[var(--text-muted)] font-mono">Nhận lúc {fmtTime(v.receivedAt)}</span>
            </div>
            {v.review ? (
              <p className="text-[var(--foreground)]">
                <span className="font-semibold">{DECISION_LABEL[v.review.decision] || v.review.decision}</span>
                {v.review.at ? ` · ${fmtTime(v.review.at)}` : ''}
                {v.review.current ? ' · đánh giá hiện hành' : ' · đánh giá của bản này'}
                {v.review.offline && <span className="block mt-0.5">
                  {v.review.offline.basis === 'NORMAL_OFFLINE_EVIDENCE_V1' ? 'Chứng cứ Normal Offline'
                    : v.review.offline.basis === 'FT_SIGNED_EVIDENCE_REVIEW_V1' ? 'Chứng cứ Fast Track ký Offline'
                    : 'Chứng cứ Fast Track đã đối soát mốc thời gian'}
                  {(v.review.offline.originalTimeVerified === false || v.review.offline.executionTimeCompliance === 'NOT_VERIFIED')
                    && ' · Thời gian thi công gốc chưa được xác minh'}
                </span>}
                <span className="block text-[var(--text-secondary)] mt-0.5">Lý do: {v.review.reason || NO_DATA}</span>
              </p>
            ) : (
              <p className="text-[var(--text-muted)]">{v.effective ? 'Bản hiện hành chưa được PM đánh giá.' : 'Bản này chưa có đánh giá riêng.'}</p>
            )}
            <p className="text-[var(--text-muted)]">{v.evidence.length} ảnh · {v.measurements.length} số đo</p>
            {v.measurements.length > 0 && (
              <ul className="mt-1 space-y-0.5 text-[11px] text-[var(--text-secondary)]">
                {v.measurements.map((m, idx) => (
                  <li key={m.sampleId || idx}>
                    <span className="font-medium text-[var(--foreground)]">{fieldMeasurementName(undefined, m.type)}:</span>{' '}
                    <span className="tabular-nums font-semibold text-[var(--foreground)]">
                      {m.value != null ? `${m.value}${m.unit ? ` ${m.unit}` : ''}` : m.unknownReason || 'Chưa có thông tin'}
                    </span>
                    {' · '}
                    <span>{formatMeasurementMethodInstrument(m.method, m.instrument)}</span>
                    {m.notes?.trim() ? ` · Ghi chú: ${m.notes.trim()}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      {data.versions.length > 1 && (
        <div className="space-y-2 pt-2.5 border-t border-[var(--border-subtle)]" data-testid="submission-compare">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select aria-label="Bản nộp bên trái" value={left} onChange={(e) => setLeft(e.target.value)} className="rg-field text-xs">{data.versions.map((v) => <option key={v.submissionId} value={v.submissionId}>{label(v)}</option>)}</select>
            <select aria-label="Bản nộp bên phải" value={right} onChange={(e) => setRight(e.target.value)} className="rg-field text-xs">{data.versions.map((v) => <option key={v.submissionId} value={v.submissionId}>{label(v)}</option>)}</select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{pane(lv, 'Trái')}{pane(rv, 'Phải')}</div>
        </div>
      )}
      <div className="pt-2.5 border-t border-[var(--border-subtle)] text-xs space-y-1.5" data-testid="submission-execution-time">
        <span className="font-semibold text-[var(--text-secondary)] block">Thời gian thi công</span>
        {data.attempts.length === 0 ? (
          <p className="text-[var(--text-muted)]">{NO_DATA}</p>
        ) : (
          data.attempts.map((a) => {
            const et = a.executionTime
            if (et && !et.performed) {
              return (
                <div key={a.id} className="space-y-0.5 text-[var(--text-secondary)]">
                  <p>
                    Lần thi công #{a.number}: Chưa thực hiện thi công
                    {et.unperformedReason ? ` (${et.unperformedReason})` : ''}
                  </p>
                </div>
              )
            }
            const startDisplay = et ? et.start.displayAt : a.startedAt
            const finishDisplay = et ? et.finish.displayAt : a.finishedAt
            const hasServerReceiptOnly =
              Boolean(et) &&
              ((et!.start.status === 'CLAIMED_UNVERIFIED' || et!.start.status === 'SERVER_ONLY') && et!.start.serverReceivedAt ||
                (et!.finish.status === 'CLAIMED_UNVERIFIED' || et!.finish.status === 'SERVER_ONLY') && et!.finish.serverReceivedAt)
            return (
              <div key={a.id} className="space-y-0.5 text-[var(--text-secondary)]">
                <p>
                  Lần thi công #{a.number}: bắt đầu {fmtTime(startDisplay)} · kết thúc {fmtTime(finishDisplay)}
                </p>
                {et?.hasUnverifiedClaim && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300">{UNVERIFIED_CLAIM_LABEL}</p>
                )}
                {hasServerReceiptOnly && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Máy chủ tiếp nhận: bắt đầu {fmtTime(et!.start.serverReceivedAt)} · kết thúc {fmtTime(et!.finish.serverReceivedAt)}
                  </p>
                )}
              </div>
            )
          })
        )}
      </div>
    </>
  )
}
export default SubmissionHistoryPanel
