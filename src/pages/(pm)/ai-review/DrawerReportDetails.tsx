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
  const { located, lat, lng } = evidenceGps(evidence)
  return <section className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-200 p-2 text-xs">
    <p>{evidence.supplementId ? 'Ảnh bổ sung' : 'Ảnh gốc'}{evidence.capturedAt && Number.isFinite(Date.parse(evidence.capturedAt)) ? ` · Chụp: ${new Date(evidence.capturedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}` : ''}</p>
    {located && <p data-testid="evidence-gps-detail">GPS ảnh/bằng chứng: {lat}, {lng}</p>}
    {!located && <p className="text-slate-500">Ảnh chưa có tọa độ.</p>}
    {located && <a href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}`} target="_blank" rel="noreferrer">Xem vị trí ảnh</a>}
    <button type="button" disabled={media?.reportSelectionLocked && media.activeReportId !== reportId} onClick={() => media?.select(reportId, evidence)} className="rg-btn ml-auto text-[#8C6D1F]">{selected ? 'Đang xem ảnh' : 'Xem ảnh'}</button>
  </section>
}

export function DrawerReportDetails({ caseId, caseStatus, onSplit }: { caseId: string; caseStatus?: string; onSplit?: (reportId: string) => Promise<void> }) {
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
    } catch (error) { if (alive.current && active.current.caseId === selectedCase && useAuthStore.getState().authEpoch === actorEpoch) setError(reportError(error)) }
    finally { if (alive.current && active.current.caseId === selectedCase && useAuthStore.getState().authEpoch === actorEpoch) setSplitting(false) }
  }
  return <section className="bg-slate-50 rounded-xl border border-slate-200 p-3 space-y-2">
    <header className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-xs font-bold text-brand-dark">Chi tiết từng phản ánh{!loading && !readError && ` (${reports.length})`}</h3><button type="button" disabled={loading || splitting} onClick={() => media?.retry()} className="rg-btn text-xs">Tải lại phản ánh</button></header>
    {loading && <p role="status" className="text-xs">Đang tải chi tiết phản ánh...</p>}
    {(error || readError) && <p role="alert" className="text-xs text-rose-700">{error || readError}</p>}
    {!loading && !error && !readError && reports.length === 0 && <p className="text-xs text-slate-500">{caseStatus === 'LINKED' ? 'Hồ sơ nguồn đã chuyển hết phản ánh. Hồ sơ này lưu lịch sử chuyển phản ánh.' : 'Không có phản ánh trong hồ sơ.'}</p>}
    {reports.map(report => {
      const phone = drawerReportPhone(report)
      return <article key={report.reportId} data-report-id={report.reportId} className="min-w-0 break-words border-t border-slate-200 pt-3 space-y-2 text-xs">
      <p className="font-mono text-slate-500 break-all">{drawerReportLabel(reports, report.reportId)}</p>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <div><p className="text-slate-400">Người phản ánh</p><p className="font-semibold">{drawerName(report.reporterDisplayName)}</p></div>
        {phone && <div>
          <p className="text-slate-400">Liên hệ</p>
          <p>{phone}</p>
        </div>}
        <div><p className="text-slate-400">Tiếp nhận</p><p>{report.receivedAt && Number.isFinite(Date.parse(report.receivedAt)) ? new Date(report.receivedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'Chưa có thời gian tiếp nhận'}</p></div>
      </div>
      {report.description?.trim() && <p className="whitespace-pre-wrap">{report.description}</p>}
      {!report.originalEvidence.length && <p className="text-slate-500">Chưa có bằng chứng gốc trong dữ liệu đã đọc.</p>}
      {report.originalEvidence.map(evidence => <ReportEvidence key={evidence.evidenceId} caseId={caseId} reportId={report.reportId} evidence={evidence} />)}
      {report.supplements.map(supplement => {
        const receivedAt = formatCaseDate(supplement.receivedAt)
        return <section key={supplement.id} className="border-t pt-3 space-y-2">
          <h4 className="font-semibold">Bổ sung phản ánh{receivedAt && ` · ${receivedAt}`}</h4>
          {supplement.description?.trim() && <p className="whitespace-pre-wrap">{supplement.description}</p>}
          {supplement.evidence.map(evidence => <ReportEvidence key={evidence.evidenceId} caseId={caseId} reportId={report.reportId} evidence={evidence} />)}
        </section>
      })}
      {role === 'PROJECT_MANAGER' && onSplit && reports.length > 1 && <button type="button" disabled={splitting} onClick={() => setSelectedReport(report.reportId)} className="rg-btn">Tách phản ánh này</button>}
    </article>
    })}
    {recoveryReport && role === 'PROJECT_MANAGER' && <div className="p-3 border rounded-lg bg-amber-50 space-y-2 text-xs"><p>Lệnh tách {drawerReportLabel(reports, recoveryReport).toLowerCase()} đang chờ đối chiếu.</p><button type="button" disabled={splitting} onClick={() => setSelectedReport(recoveryReport)}>Đối chiếu lệnh tách đang chờ</button></div>}
    {selectedReport && <div className="p-3 border rounded-lg bg-amber-50 space-y-2 text-xs"><p>Chuyển phản ánh đã chọn sang hồ sơ riêng qua máy chủ.</p><button type="button" disabled={splitting} onClick={split} className="bg-brand-gold text-white rounded-lg px-3 py-2">Xác nhận tách phản ánh</button><button type="button" disabled={splitting} onClick={() => setSelectedReport('')}>Hủy</button></div>}
  </section>
}
