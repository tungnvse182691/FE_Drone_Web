import { ArrowRight, ClipboardCheck, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { crewTaskService, resultETag, type CrewResult, type ReviewCrewResult } from '../../../api/services/crewTaskService'
import { CrewError, crewInput, crewPanel, crewPolicyUrl, crewTaskUrl, crewTime, useCrewCommand, useCrewProjects } from '../field-tasks/crewWorkflow'
import { CrewEvidence } from './CrewResultEvidence'

const resultStates: Record<string, string> = {
  PENDING_PM: 'Chờ hậu kiểm', ACCEPTED: 'Đã xác nhận', VERIFICATION_REQUIRED: 'Cần xác minh lại', TO_NORMAL: 'Chuyển sang kế hoạch',
}
const resultKinds: Record<string, string> = { FAST_TRACK: 'Sửa nhanh', OBSERVATION: 'Chỉ đo', VERIFICATION: 'Xác minh' }
const severities: Record<string, string> = { LOW: 'Nhẹ', MEDIUM: 'Trung bình', HIGH: 'Nặng', CRITICAL: 'Nghiêm trọng' }
const decisions = { ACCEPT: 'Xác nhận kết quả', VERIFY_AGAIN: 'Xác minh lại', TO_NORMAL: 'Chuyển sang kế hoạch' } as const

export function CrewResults() {
  const [params, setParams] = useSearchParams()
  const projectId = params.get('projectId') ?? ''
  const selectedTask = params.get('taskId') ?? ''
  const resultId = params.get('resultId') ?? ''
  const resultTask = params.get('resultTaskId') ?? selectedTask
  const cursor = params.get('cursor') ?? undefined
  const fastOnly = params.get('view') !== 'results'
  const { catalog, allowed, scope } = useCrewProjects(projectId)
  const list = useQuery({
    queryKey: ['crew-workflow', scope, projectId, 'result-list', fastOnly, selectedTask, cursor],
    queryFn: ({ signal }) => crewTaskService.resultList(projectId, {
      kind: fastOnly ? 'FAST_TRACK' : undefined, taskId: selectedTask || undefined, cursor,
    }, signal),
    enabled: allowed && !resultId, retry: false,
  })
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next)
  }
  const state = params.get('resultState') ?? ''
  const rows = list.data?.items.filter(row => !state || row.state === state) ?? []
  const detail = !!resultId && !!resultTask
  const backToList = () => update({ resultId: '', resultTaskId: '' })
  const listPanel = <section className="panel">
    <div className="section-head crew-toolbar">
      <h2>{fastOnly ? 'Kết quả sửa nhanh' : list.isSuccess ? rows.length + ' kết quả' : 'Kết quả'}</h2>
      <div className="line">
        {fastOnly && list.isSuccess && <span className="crew-label">{rows.length} hồ sơ</span>}
        <select className={crewInput} aria-label="Lọc trạng thái trong trang hiện tại" value={state} onChange={event => update({ resultState: event.target.value })}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(resultStates).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
        </select>
      </div>
    </div>
    <CrewError error={list.error} retry={() => void list.refetch()} />
    {resultId && !resultTask && <p className="pad" role="alert">Liên kết thiếu mã nhiệm vụ của kết quả.</p>}
    {!resultId && list.isPending && <p className="empty" role="status">Đang đọc kết quả…</p>}
    {list.isSuccess && !rows.length && <p className="empty">{state ? 'Không có kết quả khớp trong trang hiện tại.' : 'Chưa có kết quả đồng bộ phù hợp.'}</p>}
    {!!rows.length && <div className="crew-results">
      <div className="crew-stt-head crew-result-head"><span>STT</span><span>Hồ sơ</span></div>
      {rows.map((row, index) => {
        const next = new URLSearchParams(params)
        next.set('resultId', row.resultId)
        next.set('resultTaskId', row.taskId)
        return <article key={row.resultId} className="item crew-result-card">
          <span className="pm-stt" aria-label={'STT ' + (index + 1)}>{index + 1}</span>
          <div className="crew-summary">
            <div className="crew-result-title"><h3 className="mono">{row.code || row.resultId}</h3><span className="muted">{resultKinds[row.kind] ?? row.kind}</span></div>
            <span className={'pill ' + resultTone(row.state)}>{resultStates[row.state] ?? row.state}</span>
            <dl className="crew-result-facts">
              <div><dt>Nhiệm vụ</dt><dd className="mono">{row.taskId}</dd></div>
              {row.defectId && <div><dt>Hư hỏng</dt><dd className="mono">{row.defectId}</dd></div>}
            </dl>
            <Link className="crew-result-action" to={'/pm/fast-track?' + next} aria-label={'Mở kết quả ' + (row.code || row.resultId)}>
              Mở kết quả <ArrowRight aria-hidden="true" />
            </Link>
          </div>
        </article>
      })}
    </div>}
    {(cursor || list.data?.nextCursor) && <nav className="line crew-page-links" aria-label="Trang kết quả">
      {cursor && <button type="button" className="rg-btn" onClick={() => update({ cursor: '' })}>Trang đầu</button>}
      {list.data?.nextCursor && <button type="button" className="rg-btn" onClick={() => update({ cursor: list.data?.nextCursor ?? '' })}>Trang tiếp</button>}
    </nav>}
  </section>
  return <div className="pm-crew stack">
    {!detail && <header className="page-head">
      <h1>Kết quả hiện trường</h1>
      <nav className="line" aria-label="Hồ sơ liên quan">
        <Link className="rg-btn" to={crewTaskUrl(projectId, selectedTask)}>Công việc hiện trường</Link>
        <Link className="rg-btn" to={crewPolicyUrl(projectId)} state={{ crewPolicyBack: '/pm/fast-track?' + params }}>
          <SlidersHorizontal aria-hidden="true" /> Chính sách sửa nhanh
        </Link>
      </nav>
    </header>}
    <CrewError error={catalog.error} retry={() => void catalog.refetch()} />
    {catalog.isPending && <p role="status">Đang đọc dự án…</p>}
    {!allowed && !catalog.isPending && <p>{projectId && projectId !== 'ALL' ? 'Dự án không khả dụng trong phiên hiện tại.' : 'Chọn một dự án trên thanh đầu trang để xem kết quả.'}</p>}
    {allowed && !detail && <nav className="segment" aria-label="Loại kết quả">
      <button type="button" aria-pressed={!fastOnly}
        onClick={() => update({ view: 'results', cursor: '', resultId: '', resultTaskId: '', resultState: '' })}>Tất cả kết quả</button>
      <button type="button" aria-pressed={fastOnly}
        onClick={() => update({ view: 'fast', cursor: '', resultId: '', resultTaskId: '', resultState: '' })}>Sửa nhanh</button>
    </nav>}
    {allowed && (detail ? <ResultDetail key={[scope, projectId, resultTask, resultId].join(':')} projectId={projectId}
      taskId={resultTask} resultId={resultId} scope={scope} fastOnly={fastOnly} onBack={backToList} />
      : fastOnly ? <div className="split crew-layout crew-fasttrack-list">
        {listPanel}
        <aside className="stack">
          {list.isSuccess && <section className="panel">
            <div className="section-head"><h2>Trạng thái xử lý</h2><span className="crew-label">Trang hiện tại</span></div>
            {Object.entries(resultStates).map(([key, label]) => <div key={key} className="item between">
              <span>{label}</span><strong>{list.data.items.filter(row => row.state === key).length}</strong>
            </div>)}
          </section>}
          <section className={crewPanel}>
            <h2>Chính sách áp dụng</h2>
            <p className="muted">Phiên bản ghim khi giao việc nằm trong chi tiết từng kết quả.</p>
          </section>
        </aside>
      </div> : listPanel)}
  </div>
}

const resultTone = (state: string) => state === 'ACCEPTED' ? 'good'
  : state === 'PENDING_PM' || state === 'VERIFICATION_REQUIRED' ? 'warn' : 'info'

type ReviewReceipt = Awaited<ReturnType<typeof crewTaskService.review>>

function ResultDetail({ projectId, taskId, resultId, scope, fastOnly, onBack }: {
  projectId: string; taskId: string; resultId: string; scope: string; fastOnly: boolean; onBack: () => void
}) {
  const client = useQueryClient()
  const { pathname, search } = useLocation()
  const prefix = ['crew-workflow', scope, projectId]
  const queryKey = [...prefix, 'result', taskId, resultId]
  const result = useQuery({
    queryKey, queryFn: ({ signal }) => crewTaskService.result(projectId, taskId, resultId, signal), retry: false,
  })
  const row = result.data
  const back = <button type="button" className="rg-btn" onClick={onBack}>{fastOnly ? 'Về kết quả sửa nhanh' : 'Danh sách kết quả'}</button>
  if (!row) return <>
    <header className="page-head"><h1>Kết quả hiện trường</h1>{back}</header>
    {result.isPending && <p>Đang đọc kết quả…</p>}
    <CrewError error={result.error} retry={() => void result.refetch()} />
  </>
  if (fastOnly && row.kind !== 'FAST_TRACK') return <>
    <header className="page-head"><h1>Kết quả hiện trường</h1>{back}</header>
    <p role="alert">Kết quả này không thuộc danh sách sửa nhanh.</p>
  </>
  const measurements = row.measurements
  const followUp = row.state === 'VERIFICATION_REQUIRED' && row.pointId
    ? { sourceResultId: row.resultId, pointId: row.pointId }
    : null
  const checklist: Record<string, string> = {
    LOCALIZED: 'Hư hỏng cục bộ', BASE_SOUND: 'Nền ổn định', NO_JOINT_DAMAGE: 'Khe nối nguyên vẹn',
    SAFE: 'An toàn', METHOD_READY: 'Sẵn sàng biện pháp',
  }
  return <>
    <header className="page-head"><h1>{row.code || row.resultId} – {resultKinds[row.kind] ?? row.kind}</h1>{back}</header>
    <div className="split crew-layout">
      <div className="stack">
        <section className="panel">
          <div className="section-head">
            <h2>{row.defectId ? 'Hư hỏng – ' + row.defectId : 'Thông tin kết quả'}</h2>
            <span className={'pill ' + resultTone(row.state)}>{resultStates[row.state] ?? row.state}</span>
          </div>
          <dl className="crew-facts">
            <div><dt>Nhiệm vụ</dt><dd className="mono">{row.taskId}</dd></div>
            <div><dt>Kích thước (dài × rộng × sâu)</dt><dd>{measurements
              ? [measurements.lengthMm, measurements.widthMm, measurements.depthMm].map(value => value ?? '—').join(' × ') + ' mm'
              : 'Chưa có số đo'}</dd></div>
            <div><dt>Thể tích</dt><dd>{measurements?.volumeM3 ? measurements.volumeM3.replace('.', ',') + ' m³' : 'Chưa ghi nhận'}</dd></div>
            <div><dt>Mức độ</dt><dd>{severities[row.severity ?? ''] ?? (row.severity || 'Chưa đánh giá')}</dd></div>
            <div><dt>GPS hiện trạng</dt><dd>{row.point ? row.point.latitude + ', ' + row.point.longitude + ' ±' + row.point.accuracyMeters + ' m' : 'Chưa ghi nhận'}</dd></div>
          </dl>
          {measurements?.checklist && <div className="pad stack"><h3>Điều kiện sửa tại chỗ</h3><ul className="space-y-1">
            {Object.entries(measurements.checklist).map(([code, passed]) => <li key={code}>{checklist[code] || code} · {passed == null ? 'Chưa ghi nhận' : passed ? 'Đạt' : 'Chưa đạt'}</li>)}
          </ul></div>}
        </section>
        <section className="panel">
          <div className="section-head"><h2>Ảnh hiện trường</h2><span className="crew-label">{row.before.length + row.after.length} ảnh</span></div>
          <div className={'pad crew-proof' + (row.kind === 'FAST_TRACK' ? ' grid-cols-2' : '')}>
            <section aria-label={row.kind === 'FAST_TRACK' ? 'Trước sửa' : 'Hiện trạng'} className="stack">
              <h3 className="crew-proof-label">{row.kind === 'FAST_TRACK' ? 'Trước sửa' : 'Hiện trạng'}</h3>
              {row.before.length ? row.before.map((photo, index) => <CrewEvidence key={photo.fileId} projectId={projectId}
                taskId={taskId} fileId={photo.fileId} preview={index === 0}
                label={(row.kind === 'FAST_TRACK' ? 'Trước sửa ' : 'Hiện trạng ') + (index + 1) + ' · ' + crewTime(photo.capture?.capturedAt)} />) : <p>Chưa có ảnh.</p>}
            </section>
            {row.kind === 'FAST_TRACK' && <section aria-label="Sau sửa" className="stack">
              <h3 className="crew-proof-label">Sau sửa</h3>
              {row.after.length ? row.after.map((photo, index) => <CrewEvidence key={photo.fileId} projectId={projectId}
                taskId={taskId} fileId={photo.fileId} preview={index === 0}
                label={'Sau sửa ' + (index + 1) + ' · ' + crewTime(photo.capturedAt)} />) : <p>Chưa có ảnh.</p>}
            </section>}
          </div>
        </section>
      </div>
      <aside className="stack">
        <CrewError error={result.error} retry={() => void result.refetch()} />
        <ReviewForm row={row} projectId={projectId} scope={scope} fresh={!result.isError && !result.isFetching} onReceipt={async receipt => {
          const current = await crewTaskService.result(projectId, taskId, resultId)
          if (receipt) {
            if (receipt.resultId !== resultId || current.state !== receipt.state) throw new Error('Chưa đối soát được quyết định của kết quả.')
          }
          client.setQueryData(queryKey, current)
          await Promise.all(['result-list', 'detail', 'worklist'].map(key => client.invalidateQueries({ queryKey: [...prefix, key] })))
        }} />
        {followUp && <Link className="rg-btn" to={'/pm/field-tasks?' + new URLSearchParams({
          projectId, view: 'create', sourceTaskId: taskId, ...followUp,
        })}>Lập chuyến xác minh</Link>}
        <section className="panel">
          <div className="section-head"><h2>Nguồn đồng bộ</h2></div>
          <div className="item between"><span>Công việc</span><Link className="rg-btn" to={crewTaskUrl(projectId, taskId)}>Xem công việc</Link></div>
          <div className="item between"><span>Chính sách ghim</span>{row.revisionId ? <Link className="rg-btn mono" to={crewPolicyUrl(projectId, { revisionId: row.revisionId })}
            state={{ crewPolicyBack: pathname + search }}>{row.revisionId}</Link> : 'Chưa ghi nhận'}</div>
          <div className="item between"><span>Hạn nộp</span><strong>{crewTime(row.timing?.dueAt)}</strong></div>
          <div className="item between"><span>Đồng bộ</span><strong>{crewTime(row.timing?.receivedAt)}</strong>{row.timing?.syncLate && <span className="pill warn">Nộp trễ</span>}</div>
        </section>
      </aside>
    </div>
  </>
}

function ReviewForm({ row, projectId, scope, fresh, onReceipt }: {
  row: CrewResult; projectId: string; scope: string; fresh: boolean; onReceipt: (receipt?: ReviewReceipt) => Promise<void>
}) {
  const submit = useCrewCommand<ReviewCrewResult, ReviewReceipt>([scope, projectId, row.resultId, 'review'].join(':'))
  const [decision, setDecision] = useState<ReviewCrewResult['decision']>('ACCEPT')
  const [reason, setReason] = useState('')
  const [severity, setSeverity] = useState('')
  const canReview = row.canReview && row.state === 'PENDING_PM'
  const canVerify = !!row.pointId && !!row.point && Number.isFinite(row.point.latitude) && Number.isFinite(row.point.longitude)
  const canNormal = row.kind === 'FAST_TRACK' && !!row.defectId
  const pending = submit.entry?.command.body
  const chosen = pending?.decision ?? decision
  const valid = (decision !== 'VERIFY_AGAIN' || canVerify) && (decision !== 'TO_NORMAL' || canNormal)
    && (decision === 'ACCEPT' || !!reason.trim()) && reason.trim().length <= 2000
    && (decision !== 'ACCEPT' || !row.defectId || !!severities[severity || row.severity || ''])

  return <section className={crewPanel}>
    <div className="crew-title"><ClipboardCheck aria-hidden="true" size={18} /><h2>Hậu kiểm kết quả</h2></div>
    <CrewError error={submit.error} />
    {row.kind === 'OBSERVATION' && <p>Xác nhận phép đo đã nộp.</p>}
    {row.kind === 'FAST_TRACK' && <p>Quyết định hậu kiểm được lưu nội bộ. Kết quả được công bố theo đợt nghiệm thu.</p>}
    {(canReview || pending) ? <form className="grid gap-3" onSubmit={async event => {
      event.preventDefault()
      if (!pending && (!canReview || !fresh || !valid)) return
      const body = pending ?? { decision, reason: reason.trim(), ...(severity && decision === 'ACCEPT' && { severity }) }
      try {
        await submit.run({ body, etag: pending ? submit.entry?.command.etag : resultETag(row.version) },
          command => crewTaskService.review(projectId, row.resultId, command), onReceipt)
      } catch { await onReceipt().catch(() => undefined) }
    }}>
      <label className="grid gap-1">Quyết định<select className={crewInput} value={chosen} disabled={submit.busy || !!pending}
        onChange={event => setDecision(event.target.value as typeof decision)}>
        <option value="ACCEPT">{decisions.ACCEPT}</option>
        {(canVerify || chosen === 'VERIFY_AGAIN') && <option value="VERIFY_AGAIN">{decisions.VERIFY_AGAIN}</option>}
        {(canNormal || chosen === 'TO_NORMAL') && <option value="TO_NORMAL">{decisions.TO_NORMAL}</option>}
      </select></label>
      {chosen === 'ACCEPT' && row.defectId && <label className="grid gap-1">Mức độ
        <select className={crewInput} value={pending?.severity ?? (severity || row.severity || '')} disabled={submit.busy || !!pending}
          onChange={event => setSeverity(event.target.value)}>
          <option value="">Chọn mức độ</option>
          {Object.entries(severities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>}
      <label className="grid gap-1">Lý do<textarea className={crewInput} maxLength={2000} required={chosen !== 'ACCEPT'}
        value={pending?.reason ?? reason} disabled={submit.busy || !!pending} onChange={event => setReason(event.target.value)} /></label>
      <button type="submit" className="rg-btn rg-btn-primary" disabled={submit.busy || (!pending && (!valid || !fresh))}>
        {pending ? 'Kiểm tra lại quyết định' : decisions[decision]}
      </button>
    </form> : <p>{resultStates[row.state] ?? 'Chưa đủ điều kiện hậu kiểm.'}</p>}
  </section>
}
