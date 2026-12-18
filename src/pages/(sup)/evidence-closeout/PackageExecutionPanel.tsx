import type { PackageEvidence, PackageExecution, PackagePlan } from '../../../api/services/supervisorPackageService'
import { ResultPhotoGallery } from '../../(pm)/fast-track/CrewResultEvidence'
import { fmtTime } from './acceptanceLabels'

export function PackagePhotos({ project, evidence, label }: { project: string; evidence: PackageEvidence[]; label: string }) {
  return (
    <div className="repair-evidence">
      <h3>{label}</h3>
      {evidence.length > 0 ? <div className="pm-crew">
        <ResultPhotoGallery projectId={project} groups={[{
          label,
          photos: evidence.map((photo, index) => ({ photo, label: label + ' · Ảnh ' + (index + 1) })),
        }]} />
      </div> : <p className="repair-muted">Chưa có ảnh.</p>}
    </div>
  )
}

const attemptStates: Record<string, string> = {
  PENDING: 'Chưa nộp', RECEIVED: 'Đã đồng bộ', SUBMITTED: 'Đã nộp',
  ACCEPTED: 'PM đã duyệt', REWORK: 'Làm lại', VERIFY_AGAIN: 'Xác minh lại',
}

type Round = PackageExecution['rounds'][number]

function RoundDates({ round }: { round?: Round }) {
  const late = round?.timing?.workLate || round?.timing?.syncLate
  const overdue = !round?.submittedAt && !!round?.dueAt && Date.parse(round.dueAt) < Date.now()
  return <>
    <div className="repair-date-grid">
      <div><p className="repair-muted">Hạn nộp</p><p>{fmtTime(round?.dueAt)}</p></div>
      <div><p className="repair-muted">Đã nộp</p><p>{fmtTime(round?.submittedAt)}{late ? ' · Đã nộp trễ' : overdue ? ' · Trễ hạn' : ''}</p></div>
    </div>
    {round?.timing?.lateReason && <p className="text-sm">Lý do trễ {round.timing.lateReason}</p>}
  </>
}

export function PackageExecutionPanel({ project, execution, defects }: {
  project: string
  execution: PackageExecution
  defects: PackagePlan['defects']
}) {
  const round = execution.rounds.find(item => item.round === execution.round)
  const earlierRounds = [...new Set([
    ...execution.rounds.map(item => item.round),
    ...execution.history.map(item => item.round),
  ])].filter(item => item < execution.round).sort((a, b) => b - a)
  const received = 'currentRoundReceivedCount' in execution ? execution.currentRoundReceivedCount : undefined
  const required = 'currentRoundRequiredCount' in execution ? execution.currentRoundRequiredCount : undefined
  const roundProgress = typeof received === 'number' && typeof required === 'number' &&
    Number.isSafeInteger(received) && Number.isSafeInteger(required) && received >= 0 && received <= required
    ? { received, required } : undefined
  const nextDue = round?.nextDueAt ?? execution.nextEndsAt

  return (
    <section className="repair-stack" aria-label="Vòng thi công">
      <div className="repair-panel repair-pad repair-stack">
        <div className="repair-between">
          <h2>Thi công và hậu kiểm</h2>
          <strong>Vòng {execution.round}</strong>
        </div>
        <div className="repair-progress">
          <div><span className="repair-muted">Lỗi sửa thường PM đã duyệt</span><strong>{execution.acceptedCount}/{execution.total}</strong>
            <progress className="repair-meter" aria-label="Lỗi sửa thường PM đã duyệt" value={execution.acceptedCount} max={Math.max(1, execution.total)} /></div>
          {roundProgress && <div><span className="repair-muted">Đã nhận vòng hiện hành</span>
            <strong>{roundProgress.received}/{roundProgress.required}</strong>
            <progress className="repair-meter repair-meter-received" aria-label="Đã nhận vòng hiện hành"
              value={roundProgress.received} max={Math.max(1, roundProgress.required)} />
          </div>}
        </div>
        <RoundDates round={round} />
        {nextDue && <p className="text-sm">Hạn vòng tiếp theo {fmtTime(nextDue)}</p>}
        {execution.state === 'CLOSED' && execution.routeReleased && <p>Đã nhả tuyến thi công.</p>}
      </div>
      <ExecutionRows project={project} rows={execution.rows} defects={defects} />
      {earlierRounds.length > 0 && <div className="repair-panel repair-pad repair-stack">
        <h3>Lịch sử các vòng</h3>
        {earlierRounds.map(previous => <details className="repair-round" key={previous}>
          <summary>Vòng {previous}</summary>
          <div className="repair-stack">
            <RoundDates round={execution.rounds.find(item => item.round === previous)} />
            <ExecutionRows project={project} rows={execution.history.filter(row => row.round === previous)} defects={defects} />
          </div>
        </details>)}
      </div>}
    </section>
  )
}

function ExecutionRows({ project, rows, defects }: {
  project: string; rows: PackageExecution['rows']; defects: PackagePlan['defects']
}) {
  return <>
    {rows.length === 0 && <p className="repair-panel repair-pad repair-muted">Chưa có hạng mục trong vòng này.</p>}
    {rows.map((row, index) => {
      const before = row.evidenceRefs.filter(ref => row.beforeFileIds.includes(ref.fileId))
      const after = row.evidenceRefs.filter(ref => row.afterFileIds.includes(ref.fileId))
      return (
        <article key={row.attemptId ?? row.defectId} className="repair-panel">
          <div className="repair-section-head">
            <h3 className="repair-row-title"><span className="repair-stt pm-stt-col">{String(index + 1).padStart(2, '0')}</span><span>{defects.find(defect => defect.defectId === row.defectId)?.code ?? 'Lỗi hiện trạng'}</span></h3>
            <span className="repair-badge" data-tone={row.state === 'ACCEPTED' ? 'good' : row.state === 'REWORK' || row.state === 'VERIFY_AGAIN' ? 'warn' : 'info'}>{attemptStates[row.state] ?? row.state}</span>
          </div>
          <div className="repair-pad repair-stack">
            {row.inherited && <p className="repair-muted">Kết quả giữ từ vòng {row.round}</p>}
            {row.kind === 'VERIFICATION' && <p className="repair-muted">Xác minh hiện trạng</p>}
            {row.reason && <p className="whitespace-pre-wrap break-words text-sm">{row.reason}</p>}
            {row.gpsStatus && <p className="text-sm">GPS {row.gpsStatus}{row.distanceM != null ? ` · ${row.distanceM} m` : ''}</p>}
            <div className="proof-pair repair-evidence-grid">
              <PackagePhotos project={project} evidence={before} label="Ảnh trước sửa" />
              <PackagePhotos project={project} evidence={after} label="Ảnh sau sửa" />
            </div>
          </div>
        </article>
      )
    })}
  </>
}
