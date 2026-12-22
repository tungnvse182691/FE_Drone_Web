import { drawerName, drawerReportPhone, drawerReportLabel, formatCaseDate } from './drawerPresentation'
import React, { useEffect, useState, useRef } from 'react'
import { type CaseReportEvidence } from '../../../api/services/caseReportService'
import { triageService } from '../../../api/services/triageService'
import { useAuthStore } from '../../../store/authStore'
import { useCaseReportMedia, evidenceGps, reportError } from './useCaseReportMedia'
import { useCaseNavigationState } from './CaseNavigationGuard'

export function ReportEvidence({ reportId, evidence }: { caseId: string; reportId: string; evidence: CaseReportEvidence }) {
  const media = useCaseReportMedia()
  const selected = media?.selected?.reportId === reportId && media.selected.evidence.evidenceId === evidence.evidenceId
  const { located } = evidenceGps(evidence)
  return (
    <section className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border p-2 text-xs text-[var(--foreground)] transition-colors ${
      selected
        ? 'border-[var(--accent-border)] bg-[var(--accent-subtle)]/50'
        : 'border-[var(--border)] bg-[var(--surface-raised)]'
    }`}>
      <p className="min-w-0">
        <span className="font-medium">{evidence.supplementId ? 'Ảnh bổ sung' : 'Ảnh gốc'}</span>
        {evidence.capturedAt && Number.isFinite(Date.parse(evidence.capturedAt))
          ? ` · ${new Date(evidence.capturedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`
          : ''}
      </p>
      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
        located
          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
          : 'bg-[var(--surface-subtle)] text-[var(--text-muted)] border-[var(--border)]'
      }`}>
        {located ? 'Có GPS' : 'Chưa có GPS'}
      </span>
      <button
        type="button"
        disabled={media?.reportSelectionLocked && media.activeReportId !== reportId}
        onClick={() => media?.select(reportId, evidence)}
        className="rg-btn ml-auto text-[var(--accent-ink)]"
      >
        {selected ? 'Đang xem ảnh' : 'Xem ảnh'}
      </button>
    </section>
  )
}

export function DrawerReportDetails({
  caseId,
  caseStatus,
  onSplit,
  embedded = false,
}: {
  caseId: string
  caseStatus?: string
  onSplit?: (reportId: string) => Promise<void>
  embedded?: boolean
}) {
  const epoch = useAuthStore(state => state.authEpoch)
  const role = useAuthStore(state => state.user?.role)
  const media = useCaseReportMedia()
  const [error, setError] = useState('')
  const loading = media?.reportsLoading || false
  const readError = media?.reportsError || ''
  const [recoveryReport, setRecoveryReport] = useState('')
  const [selectedReport, setSelectedReport] = useState(''), [splitting, setSplitting] = useState(false)
  useCaseNavigationState(!!selectedReport && !recoveryReport, splitting)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const active = useRef({ caseId, epoch })
  active.current = { caseId, epoch }
  const reports = media?.caseId === caseId ? media.reports.filter(report => report.caseId === caseId) : []
  useEffect(() => { setError(''); setSelectedReport(''); setSplitting(false) }, [caseId, epoch])
  useEffect(() => {
    try { setRecoveryReport(onSplit ? triageService.pendingD2(caseId, 'report-splits')?.body.reportIds?.[0] || '' : '') }
    catch (e) { setError((e as Error).message) }
  }, [caseId, epoch, splitting, !!onSplit])
  const split = async () => {
    if (!onSplit || !selectedReport || splitting) return
    const actorEpoch = epoch, selectedCase = caseId
    setSplitting(true); setError('')
    try {
      await onSplit(selectedReport)
      if (!alive.current || useAuthStore.getState().authEpoch !== actorEpoch || active.current.caseId !== selectedCase) return
      setSelectedReport('')
    } catch (error) {
      if (alive.current && active.current.caseId === selectedCase && useAuthStore.getState().authEpoch === actorEpoch) {
        setError(reportError(error))
      }
    } finally {
      if (alive.current && active.current.caseId === selectedCase && useAuthStore.getState().authEpoch === actorEpoch) {
        setSplitting(false)
      }
    }
  }
  return (
    <section
      data-testid="case-report-details"
      className={
        embedded
          ? 'border-t border-[var(--border-subtle)] pt-3 space-y-2 text-[var(--foreground)]'
          : 'bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)] p-3 space-y-2 text-[var(--foreground)]'
      }
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold text-[var(--foreground)]">
          Phản ánh trong hồ sơ{!loading && !readError && ` (${reports.length})`}
        </h3>
        <button type="button" disabled={loading || splitting} onClick={() => media?.retry()} className="rg-btn text-xs">
          Tải lại phản ánh
        </button>
      </header>
      {loading && <p role="status" className="text-xs text-[var(--text-secondary)]">Đang tải chi tiết phản ánh...</p>}
      {(error || readError) && <p role="alert" className="text-xs text-[var(--danger)]">{error || readError}</p>}
      {!loading && !error && !readError && reports.length === 0 && (
        <p className="text-xs text-[var(--text-muted)]">
          {caseStatus === 'LINKED'
            ? 'Hồ sơ nguồn đã chuyển hết phản ánh. Hồ sơ này lưu lịch sử chuyển phản ánh.'
            : 'Không có phản ánh trong hồ sơ.'}
        </p>
      )}
      {reports.map(report => {
        const phone = drawerReportPhone(report)
        return (
          <article key={report.reportId} data-report-id={report.reportId} className="min-w-0 break-words border-t border-[var(--border-subtle)] pt-3 space-y-2 text-xs">
            <p className="font-mono text-[var(--text-muted)] break-all">{drawerReportLabel(reports, report.reportId)}</p>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <div>
                <p className="text-[var(--text-muted)]">Người phản ánh</p>
                <p className="font-semibold text-[var(--foreground)]">{drawerName(report.reporterDisplayName)}</p>
              </div>
              <div>
                <p className="text-[var(--text-muted)]">Số điện thoại</p>
                <p data-testid="report-phone" className={phone ? 'font-mono text-[var(--foreground)]' : 'text-[var(--text-muted)]'}>
                  {phone || 'Chưa có số điện thoại'}
                </p>
              </div>
              <div>
                <p className="text-[var(--text-muted)]">Tiếp nhận</p>
                <p>
                  {report.receivedAt && Number.isFinite(Date.parse(report.receivedAt))
                    ? new Date(report.receivedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
                    : 'Chưa có thời gian tiếp nhận'}
                </p>
              </div>
            </div>
            {report.description?.trim() && <p className="whitespace-pre-wrap">{report.description}</p>}
            {!report.originalEvidence.length && <p className="text-[var(--text-muted)]">Chưa có bằng chứng gốc trong dữ liệu đã đọc.</p>}
            {report.originalEvidence.map(evidence => <ReportEvidence key={evidence.evidenceId} caseId={caseId} reportId={report.reportId} evidence={evidence} />)}
            {report.supplements.map(supplement => {
              const receivedAt = formatCaseDate(supplement.receivedAt)
              return (
                <section key={supplement.id} className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
                  <h4 className="font-semibold">Bổ sung phản ánh{receivedAt && ` · ${receivedAt}`}</h4>
                  {supplement.description?.trim() && <p className="whitespace-pre-wrap">{supplement.description}</p>}
                  {supplement.evidence.map(evidence => <ReportEvidence key={evidence.evidenceId} caseId={caseId} reportId={report.reportId} evidence={evidence} />)}
                </section>
              )
            })}
            {role === 'PROJECT_MANAGER' && onSplit && reports.length > 1 && (
              <button type="button" disabled={splitting} onClick={() => setSelectedReport(report.reportId)} className="rg-btn">
                Tách phản ánh này
              </button>
            )}
          </article>
        )
      })}
      {recoveryReport && role === 'PROJECT_MANAGER' && (
        <div className="p-3 border border-[var(--warning-border)] rounded-lg bg-[var(--warning-subtle)] space-y-2 text-xs">
          <p>Lệnh tách {drawerReportLabel(reports, recoveryReport).toLowerCase()} đang chờ đối chiếu.</p>
          <button type="button" disabled={splitting} onClick={() => setSelectedReport(recoveryReport)} className="underline text-[var(--accent-ink)]">
            Đối chiếu lệnh tách đang chờ
          </button>
        </div>
      )}
      {selectedReport && (
        <div className="p-3 border border-[var(--warning-border)] rounded-lg bg-[var(--warning-subtle)] space-y-2 text-xs">
          <p>Chuyển phản ánh đã chọn sang hồ sơ riêng qua máy chủ.</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={splitting}
              onClick={split}
              className="[background:var(--cta-bg)] text-[var(--cta-fg)] rounded-lg px-3 py-2 font-semibold cursor-pointer"
            >
              Xác nhận tách phản ánh
            </button>
            <button type="button" disabled={splitting} onClick={() => setSelectedReport('')} className="rg-btn">
              Hủy
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
