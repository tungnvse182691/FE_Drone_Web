import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '../../../components/arc/button/button'
import { useBlobUrl } from '../../../hooks/useBlobUrl'
import { useAuthStore } from '../../../store/authStore'
import { supervisorPackageService, type PackageEvidence, type PackageExecution, type PackagePlan } from '../../../api/services/supervisorPackageService'
import { control } from '../../(pm)/repair-proposals/pmRepairControls'
import { beErrorText, fmtTime } from './acceptanceLabels'

function PackagePhoto({ project, evidence, label }: { project: string; evidence: PackageEvidence; label: string }) {
  const epoch = useAuthStore(state => state.authEpoch)
  const photo = useQuery({
    queryKey: ['supervisor-package-evidence', epoch, project, evidence.sourceId, evidence.fileId],
    queryFn: ({ signal }) => supervisorPackageService.evidence(project, evidence, signal),
    retry: false, meta: { image: true },
  })
  const url = useBlobUrl(photo.data)
  if (photo.error) return <div role="alert" className="text-sm">{beErrorText(photo.error)} <Button size="sm" variant="secondary" onClick={() => void photo.refetch()}>Thử lại</Button></div>
  return url ? <img src={url} alt={label} className="max-h-80 w-full rounded-lg object-contain" /> : <p role="status">Đang tải ảnh…</p>
}

export function PackagePhotos({ project, evidence, label }: { project: string; evidence: PackageEvidence[]; label: string }) {
  const [selected, setSelected] = useState('')
  const ref = evidence.find(row => `${row.sourceId}:${row.fileId}` === selected)
  return (
    <div className="min-w-0 space-y-2 text-sm">
      <label className="grid gap-1">{label}
        <select className={control} value={ref ? selected : ''} disabled={!evidence.length} onChange={e => setSelected(e.target.value)}>
          <option value="">{evidence.length ? `Chọn ảnh (${evidence.length})` : 'Chưa có ảnh có thể xem'}</option>
          {evidence.map((row, index) => <option key={`${row.sourceId}:${row.fileId}`} value={`${row.sourceId}:${row.fileId}`}>Ảnh {index + 1}</option>)}
        </select>
      </label>
      {ref && <PackagePhoto project={project} evidence={ref} label={label} />}
    </div>
  )
}

const attemptStates: Record<string, string> = {
  PENDING: 'Chưa nộp', RECEIVED: 'Đã đồng bộ', SUBMITTED: 'Đã nộp',
  ACCEPTED: 'PM đã duyệt', REWORK: 'Làm lại', VERIFY_AGAIN: 'Xác minh lại',
}

export function PackageExecutionPanel({ project, execution, defects }: {
  project: string
  execution: PackageExecution
  defects: PackagePlan['defects']
}) {
  const [selectedRound, setRound] = useState<number>()
  const round = execution.rounds.find(item => item.round === selectedRound) ?? execution.rounds.find(item => item.round === execution.round)
  const current = !round || round.round === execution.round
  const rows = current ? execution.rows : execution.history.filter(row => row.round === round?.round)
  const nextDue = round?.nextDueAt ?? (current ? execution.nextEndsAt : undefined)
  const late = round?.timing?.workLate || round?.timing?.syncLate
  const overdue = !round?.submittedAt && !!round?.dueAt && Date.parse(round.dueAt) < Date.now()

  return (
    <section className="repair-stack" aria-label="Vòng thi công">
      <div className="repair-panel repair-pad repair-stack">
        <div className="repair-between">
          <h2>Thi công và hậu kiểm</h2>
          {execution.rounds.length > 0 && <label className="flex flex-wrap items-center gap-2 text-sm">Xem vòng
            <select value={round?.round ?? ''} onChange={e => setRound(Number(e.target.value))} className={control}>
              {execution.rounds.map(item => <option key={item.round} value={item.round}>Vòng {item.round}{item.round === execution.round ? ' · Hiện hành' : ''}</option>)}
            </select>
          </label>}
        </div>
        <div className="repair-progress">
          <div><span className="repair-muted">Lỗi sửa thường PM đã duyệt</span><strong>{execution.acceptedCount}/{execution.total}</strong>
            <progress className="repair-meter" aria-label="Lỗi sửa thường PM đã duyệt" value={execution.acceptedCount} max={Math.max(1, execution.total)} /></div>
          <div><span className="repair-muted">Vòng hiện hành</span><strong>{execution.round}</strong></div>
        </div>
        <div className="repair-date-grid">
          <div><p className="repair-muted">Hạn nộp</p><p>{fmtTime(round?.dueAt)}</p></div>
          <div><p className="repair-muted">Đã nộp</p><p>{fmtTime(round?.submittedAt)}{late ? ' · Đã nộp trễ' : overdue ? ' · Trễ hạn' : ''}</p></div>
        </div>
        {round?.timing?.lateReason && <p className="text-sm">Lý do trễ {round.timing.lateReason}</p>}
        {nextDue && <p className="text-sm">Hạn vòng tiếp theo {fmtTime(nextDue)}</p>}
        {execution.state === 'CLOSED' && execution.routeReleased && <p>Đã nhả tuyến thi công.</p>}
      </div>
      {rows.map((row, index) => {
        const before = row.evidenceRefs.filter(ref => row.beforeFileIds.includes(ref.fileId))
        const after = row.evidenceRefs.filter(ref => row.afterFileIds.includes(ref.fileId))
        return (
          <article key={row.attemptId ?? row.defectId} className="repair-panel">
            <div className="repair-section-head">
              <h3 className="repair-row-title"><span className="repair-stt">{String(index + 1).padStart(2, '0')}</span><span>{defects.find(defect => defect.defectId === row.defectId)?.code ?? 'Lỗi hiện trạng'}</span></h3>
              <span className="repair-badge" data-tone={row.state === 'ACCEPTED' ? 'good' : row.state === 'REWORK' || row.state === 'VERIFY_AGAIN' ? 'warn' : 'info'}>{attemptStates[row.state] ?? row.state}</span>
            </div>
            <div className="repair-pad repair-stack">
              {row.inherited && <p className="repair-muted">Kết quả giữ từ vòng {row.round}</p>}
              {row.kind === 'VERIFICATION' && <p className="repair-muted">Xác minh hiện trạng</p>}
              {row.reason && <p className="whitespace-pre-wrap break-words text-sm">{row.reason}</p>}
              {row.gpsStatus && <p className="text-sm">GPS {row.gpsStatus}{row.distanceM != null ? ` · ${row.distanceM} m` : ''}</p>}
              <div className="repair-progress">
                <PackagePhotos project={project} evidence={before} label="Ảnh trước" />
                <PackagePhotos project={project} evidence={after} label="Ảnh sau" />
              </div>
            </div>
          </article>
        )
      })}
    </section>
  )
}
