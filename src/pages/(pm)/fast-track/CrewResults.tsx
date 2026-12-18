import { projectFastTrackPolicyService } from '../../../api/services/projectFastTrackPolicyService'
import { DEFECT_TYPE_LABELS } from '../../../api/services/surveyService'
import { policyModes } from '../policy/fastTrackPolicyForm'
import { businessLabel } from '../../../lib/businessLabel'
import { ArrowRight, ClipboardCheck, SlidersHorizontal } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { crewTaskService, resultDetailPhoto, resultETag, type CrewMeasurements, type CrewResult, type CrewResultSort, type ReviewCrewResult } from '../../../api/services/crewTaskService'
import { CrewError, crewInput, crewPolicyUrl, crewTaskUrl, crewTime, useCrewCommand, useCrewProjects } from '../field-tasks/crewWorkflow'
import { CrewActionDialog, CrewDialogActions } from '../field-tasks/CrewActionDialog'
import { CrewPinnedPolicy } from '../policy/FastTrackPolicy'
import { ResultPhotoGallery } from './CrewResultEvidence'

const resultStates: Record<string, string> = {
  PENDING_PM: 'Chờ hậu kiểm', ACCEPTED: 'Đã xác nhận', VERIFICATION_REQUIRED: 'Cần xác minh lại', TO_NORMAL: 'Chuyển sang kế hoạch',
}
const resultSorts: Record<CrewResultSort, string> = {
  codeAsc: 'Mã kết quả tăng dần',
  codeDesc: 'Mã kết quả giảm dần',
  receivedAtDesc: 'Vừa nộp',
  receivedAtAsc: 'Nộp sớm nhất',
  acceptedAtDesc: 'Vừa chấp nhận',
  acceptedAtAsc: 'Chấp nhận sớm nhất',
}

const resultKinds: Record<string, string> = { FAST_TRACK: 'Sửa nhanh', OBSERVATION: 'Chỉ đo', VERIFICATION: 'Xác minh' }
const severities: Record<string, string> = { LOW: 'Nhẹ', MEDIUM: 'Trung bình', HIGH: 'Nặng', CRITICAL: 'Nghiêm trọng' }
const decisions = { ACCEPT: 'Xác nhận kết quả', VERIFY_AGAIN: 'Xác minh lại', TO_NORMAL: 'Chuyển sang kế hoạch' } as const

const measurementFields = [
  ['lengthMm', 'Dài', 'mm'], ['widthMm', 'Rộng', 'mm'], ['depthMm', 'Sâu', 'mm'],
  ['lengthM', 'Dài', 'm'], ['maxOpeningMm', 'Độ mở', 'mm'], ['areaM2', 'Diện tích', 'm²'], ['volumeM3', 'Thể tích', 'm³'],
] as const

function measurementValues(measurements?: CrewMeasurements | null) {
  return measurementFields.flatMap(([field, label, unit]) => {
    const value = measurements?.[field]
    return value == null || value === '' ? [] : [{ field, label, text: String(value) + ' ' + unit }]
  })
}

function AppliedPolicy({ projectId, scope }: { projectId: string; scope: string }) {
  const policy = useQuery({
    queryKey: ['project-fast-track-policy', scope, projectId, 'current'],
    queryFn: ({ signal }) => projectFastTrackPolicyService.current(projectId, signal),
    retry: false,
  })
  const revision = policy.data?.current
  return <aside className="panel pad stack result-policy">
    <div className="between"><h2>Chính sách áp dụng</h2>
      {revision && <span className="pill">V{revision.revisionNo}</span>}</div>
    <CrewError error={policy.error} retry={() => void policy.refetch()} />
    {policy.isPending && <p role="status">Đang đọc chính sách…</p>}
    {policy.isSuccess && (!policy.data.ready || !revision
      ? <p>Chưa có chính sách đủ điều kiện áp dụng.</p>
      : <dl>{revision.rules.map(rule => <div key={rule.code}>
        <dt>{DEFECT_TYPE_LABELS[rule.code] ?? rule.code}</dt><dd>{policyModes[rule.mode]}</dd>
      </div>)}</dl>)}
    <Link className="btn" to={crewPolicyUrl(projectId)}>Xem chính sách</Link>
  </aside>
}

function ResultSearch({ search, onSearch }: { search: string; onSearch: (value: string) => void }) {
  const [text, setText] = useState(search)
  return <form role="search" onSubmit={event => { event.preventDefault(); onSearch(text.trim()) }}>
    <input type="search" aria-label="Tìm mã kết quả, nhiệm vụ hoặc lỗi" placeholder="Tìm mã kết quả…"
      className={crewInput} maxLength={255} value={text} onChange={event => setText(event.target.value)} />
    <button className="btn" type="submit">Tìm</button>
  </form>
}

function ResultFilters({ state, canReview, apply }: {
  state: string; canReview: boolean; apply: (state: string, review: boolean) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  return <>
    <button type="button" className="btn" aria-haspopup="dialog" onClick={() => { dialog.current?.querySelector('form')?.reset(); dialog.current?.showModal() }}>
      <SlidersHorizontal aria-hidden="true" /> Bộ lọc
    </button>
    <dialog ref={dialog} className="ux-filter" aria-label="Lọc kết quả">
      <form className="stack" onSubmit={event => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        apply(String(form.get('state') ?? ''), form.has('review'))
        dialog.current?.close()
      }}>
        <h2>Lọc kết quả</h2>
        <label className="line"><input type="checkbox" name="review" defaultChecked={canReview} /> Chờ hậu kiểm</label>
        <label>Trạng thái trong trang hiện tại
          <select name="state" className={crewInput} defaultValue={state}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(resultStates).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
        <div className="line">
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>Hủy</button>
          <button type="submit" className="btn primary">Áp dụng</button>
        </div>
      </form>
    </dialog>
  </>
}

export function CrewResults({ readOnly = false, basePath = '/pm' }: { readOnly?: boolean; basePath?: '/pm' | '/sup' } = {}) {
  const [params, setParams] = useSearchParams()
  const projectId = params.get('projectId') ?? ''
  const selectedTask = params.get('taskId') ?? ''
  const resultId = params.get('resultId') ?? ''
  const resultTask = params.get('resultTaskId') ?? selectedTask
  const cursor = params.get('cursor') ?? undefined
  const sortParam = params.get('sort') ?? ''
  const sort = Object.prototype.hasOwnProperty.call(resultSorts, sortParam) ? sortParam as CrewResultSort : undefined
  const search = params.get('search')?.trim() ?? ''
  const canReview = !readOnly && params.get('canReview') === 'true'
  const view = params.get('view')
  const fastOnly = readOnly || view === 'fast' || (view !== 'results' && !canReview)
  const { catalog, allowed, scope } = useCrewProjects(projectId)
  const list = useQuery({
    queryKey: ['crew-workflow', scope, projectId, 'result-list', fastOnly, selectedTask, search, canReview, readOnly, sort, cursor],
    queryFn: ({ signal }) => crewTaskService.resultList(projectId, {
      kind: fastOnly ? 'FAST_TRACK' : undefined, taskId: selectedTask || undefined, ...(sort && { sort }), cursor,
      search: search || undefined, canReview: canReview ? true : (readOnly ? false : undefined),
    }, signal),
    enabled: allowed && !resultId, retry: false,
  })
  const update = (changes: Record<string, string>, replace = false) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace })
  }
  const state = readOnly ? '' : params.get('resultState') ?? ''
  const rows = list.isSuccess ? list.data.items.filter(row => (!state || row.state === state) && (!readOnly || (row.kind === 'FAST_TRACK' && row.state === 'ACCEPTED'))) : []
  const nextCursor = list.isSuccess ? list.data.nextCursor : null
  const detail = !!resultId && !!resultTask
  const listParams = new URLSearchParams(params)
  listParams.delete('resultId')
  listParams.delete('resultTaskId')
  const backToList = () => update({ resultId: '', resultTaskId: '' }, true)
  const listPanel = <section className={readOnly ? 'stack' : 'panel'}>
    <div className={readOnly ? 'panel section-head ux-toolbar' : 'section-head ux-toolbar'}>
      <h2 aria-live="polite">{list.isSuccess ? rows.length + ' kết quả' + (list.data.nextCursor || cursor ? ' trên trang' : '') : 'Kết quả'}</h2>
      <div className="line">
        <ResultSearch key={scope + ':' + projectId + ':' + search} search={search} onSearch={value => update({ search: value, cursor: '' })} />
        {!readOnly && <ResultFilters key={state + canReview} state={state} canReview={canReview}
          apply={(resultState, review) => update({ resultState, canReview: review ? 'true' : '', view: fastOnly ? 'fast' : 'results', ...(review !== canReview && { cursor: '' }) })} />}
        <select className={crewInput} aria-label="Sắp xếp kết quả" value={sort ?? ''}
          onChange={event => update({ sort: event.target.value, cursor: '' })}>
          <option value="">Thứ tự mặc định</option>
          {Object.entries(resultSorts).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
        </select>
      </div>
    </div>
    {(search || state || canReview || selectedTask) && <div className="ux-chips line">
      {search && <button className="btn" onClick={() => update({ search: '', cursor: '' })}>{search} ×</button>}
      {canReview && <button className="btn" onClick={() => update({ view: fastOnly ? 'fast' : 'results', canReview: '', cursor: '' })}>Chờ hậu kiểm ×</button>}
      {state && <button className="btn" onClick={() => update({ resultState: '' })}>{resultStates[state] ?? state} ×</button>}
      {selectedTask && <button className="btn" onClick={() => update({ taskId: '', cursor: '' })}>Nhiệm vụ đã chọn ×</button>}
    </div>}
    <CrewError error={list.error} retry={() => void list.refetch()} />
    {resultId && !resultTask && <p className="pad" role="alert">Liên kết thiếu mã nhiệm vụ của kết quả.</p>}
    {!resultId && list.isPending && <p className="empty" role="status">Đang đọc kết quả…</p>}
    {list.isSuccess && !rows.length && <div className={readOnly ? 'panel empty stack' : 'empty stack'}>
      <p>{state ? 'Không có kết quả khớp trong trang hiện tại.' : search || canReview || selectedTask ? 'Không có kết quả phù hợp với bộ lọc.'
        : cursor || nextCursor || list.data.items.length ? 'Trang này chưa có kết quả phù hợp.'
        : fastOnly ? 'Dự án chưa có kết quả sửa nhanh.' : 'Dự án chưa có kết quả hiện trường.'}</p>
      {(state || search || canReview) && <div><button type="button" className="btn"
        onClick={() => update({ view: fastOnly ? 'fast' : 'results', resultState: '', search: '', canReview: '', cursor: '' })}>Xóa bộ lọc</button></div>}
    </div>}
    {!!rows.length && <div className={readOnly ? 'stack' : 'result-list'}>
      {rows.map((row, index) => {
        const next = new URLSearchParams(params)
        next.set('resultId', row.resultId)
        next.set('resultTaskId', row.taskId)
        const resultUrl = basePath + '/fast-track?' + next
        const beforeLabel = row.kind === 'FAST_TRACK' ? 'Trước sửa' : 'Hiện trạng'
        const photoGroups = [
          { label: beforeLabel, photos: row.before.map((photo, i) => ({ photo, label: beforeLabel + ' ' + (i + 1) })) },
          { label: 'Sau sửa', photos: row.after.map((photo, i) => ({ photo, label: 'Sau sửa ' + (i + 1) })) },
        ]
        const measurements = measurementValues(row.measurements)
        const title = row.resultCode || 'Kết quả hiện trường'
        const action = row.canReview && row.state === 'PENDING_PM' && !readOnly ? 'Hậu kiểm' : 'Mở kết quả'
        const open = <Link id={'crew-result-open-' + row.resultId} data-crew-record className={fastOnly && !readOnly ? 'btn primary' : 'btn'}
          to={resultUrl} state={{ crewListSearch: params.toString() }} aria-label={action + ' ' + title}>
          {action} <ArrowRight aria-hidden="true" />
        </Link>
        const task = <Link to={crewTaskUrl(projectId, row.taskId, basePath)}>{row.taskCode || 'Xem công việc'}</Link>
        const evidence = <section className="proof-pair" aria-label={'Ảnh hiện trường · ' + title}>
          {photoGroups.some(group => group.photos.length > 0)
            ? <ResultPhotoGallery projectId={projectId} groups={photoGroups} />
            : <p className="muted">Chưa có ảnh.</p>}
        </section>
        const sizes = measurements.map(({ label, text }) => label + ' ' + text).join(' · ') || 'Chưa có số đo'
        const key = [scope, projectId, row.resultId].join(':')
        const number = <span className="pm-stt" aria-label={'STT ' + (index + 1)}>{String(index + 1).padStart(2, '0')}</span>
        const defect = [row.defectCode, row.severity && (severities[row.severity] ?? row.severity)].filter(Boolean).join(' · ')
        if (readOnly) return <article key={key} className="panel sg-result">
          <div>
            <small>{number} · {title} · {task}</small>
            <h2>{defect || resultKinds[row.kind]}</h2>
            <p>{sizes}</p>
            <small>{row.revisionId && <>Chính sách {businessLabel(row.revisionId, row, 'revisionId')} · </>}PM chấp nhận {crewTime(row.acceptedAt)}</small>
          </div>
          {evidence}{open}
        </article>
        return <article key={key} className="item crew-result-card">
          {number}
          <div className="crew-summary">
            <div>
              <h3><span className="mono">{title}</span> – {resultKinds[row.kind] ?? row.kind}</h3>
              <p className="muted">{task}{defect && ' · ' + defect}</p>
            </div>
            <span className={'pill ' + resultTone(row.state)}>{resultStates[row.state] ?? row.state}</span>
            <p>{sizes}</p>
            {row.revisionId && <Link to={crewPolicyUrl(projectId, { revisionId: row.revisionId })}
              state={{ crewPolicyBack: '/pm/fast-track?' + params }}>Chính sách {businessLabel(row.revisionId, row, 'revisionId')}</Link>}
            {row.receivedAt && <small>Máy chủ nhận {crewTime(row.receivedAt)}</small>}
            {row.state === 'ACCEPTED' && <small>PM chấp nhận {crewTime(row.acceptedAt)}</small>}
            {open}
          </div>
          {evidence}
        </article>
      })}
    </div>}
    {(cursor || nextCursor) && <nav className="line crew-page-links" aria-label="Trang kết quả">
      {cursor && <button type="button" className="btn" onClick={() => update({ cursor: '' })}>Trang đầu</button>}
      {nextCursor && nextCursor !== cursor && <button type="button" className="btn" onClick={() => update({ cursor: nextCursor })}>Trang tiếp</button>}
    </nav>}
  </section>
  return <div className="pm-crew result-screen stack">
    {!detail && <header className="page-head">
      <h1>{fastOnly ? 'Kết quả sửa nhanh' : 'Kết quả hiện trường'}</h1>
      <nav className="line" aria-label="Hồ sơ liên quan">
        {!readOnly && allowed && <Link className="btn" to={basePath + '/acceptance?' + new URLSearchParams({ projectId })}>Nghiệm thu sửa chữa</Link>}
        <Link className="btn" to={crewTaskUrl(projectId, selectedTask, basePath)}>Công việc hiện trường</Link>
        {!readOnly && <Link className="btn" to={crewPolicyUrl(projectId)} state={{ crewPolicyBack: basePath + '/fast-track?' + params }}>
          <SlidersHorizontal aria-hidden="true" /> Chính sách sửa nhanh
        </Link>}
      </nav>
    </header>}
    <CrewError error={catalog.error} retry={() => void catalog.refetch()} />
    {catalog.isPending && <p role="status">Đang đọc dự án…</p>}
    {!allowed && !catalog.isPending && <p>{projectId && projectId !== 'ALL' ? 'Dự án không khả dụng trong phiên hiện tại.' : 'Chọn một dự án trên thanh đầu trang để xem kết quả.'}</p>}
    {allowed && !detail && !readOnly && <nav className="segment" aria-label="Loại kết quả">
      <button type="button" aria-pressed={!fastOnly}
        onClick={() => update({ view: 'results', cursor: '', resultId: '', resultTaskId: '', resultState: '' })}>Tất cả kết quả</button>
      <button type="button" aria-pressed={fastOnly}
        onClick={() => update({ view: 'fast', cursor: '', resultId: '', resultTaskId: '', resultState: '' })}>Sửa nhanh</button>
    </nav>}
    {allowed && (detail ? <ResultDetail key={[scope, projectId, resultTask, resultId].join(':')} projectId={projectId}
      taskId={resultTask} resultId={resultId} scope={scope} fastOnly={fastOnly} onBack={backToList} listSearch={listParams.toString()}
      onReviewed={() => { if (cursor) update({ cursor: '' }, true) }} readOnly={readOnly} />
      : fastOnly && !readOnly ? <div className="result-columns">
        {listPanel}<AppliedPolicy projectId={projectId} scope={scope} />
      </div> : listPanel)}
  </div>
}

const resultTone = (state: string) => state === 'ACCEPTED' ? 'good'
  : state === 'PENDING_PM' || state === 'VERIFICATION_REQUIRED' ? 'warn' : 'info'

type ReviewReceipt = Awaited<ReturnType<typeof crewTaskService.review>>

function ResultDetail({ projectId, taskId, resultId, scope, fastOnly, onBack, listSearch, onReviewed, readOnly = false }: {
  projectId: string; taskId: string; resultId: string; scope: string; fastOnly: boolean; onBack: () => void; listSearch: string; onReviewed: () => void; readOnly?: boolean
}) {
  const client = useQueryClient()
  const { pathname, search, state } = useLocation()
  const prefix = ['crew-workflow', scope, projectId]
  const queryKey = [...prefix, 'result', taskId, resultId]
  const result = useQuery({
    queryKey, queryFn: ({ signal }) => crewTaskService.result(projectId, taskId, resultId, signal), retry: false,
  })
  const row = result.data
  const metadata = useQuery({
    queryKey: [...prefix, 'result-metadata', taskId, resultId, row?.resultCode],
    queryFn: ({ signal }) => crewTaskService.resultMetadata(projectId, taskId, resultId, row?.resultCode, signal),
    enabled: result.isSuccess && row?.state === 'ACCEPTED' && !row.acceptedAt && (!fastOnly || row.kind === 'FAST_TRACK'),
    retry: false,
  })
  const navigate = useNavigate()
  const taskPath = '/sup/field-tasks?'
  const taskBack = typeof state?.crewTaskBack === 'string' && state.crewTaskBack.startsWith(taskPath)
    ? new URLSearchParams(state.crewTaskBack.slice(taskPath.length)) : null
  const back = readOnly && taskBack?.get('projectId') === projectId && taskBack.get('crewTaskId') === taskId
    ? <Link className="btn" to={taskPath + taskBack}>Về nhiệm vụ</Link>
    : <button type="button" className="btn" onClick={() => state?.crewListSearch === listSearch ? navigate(-1) : onBack()}>{fastOnly ? 'Về kết quả sửa nhanh' : 'Danh sách kết quả'}</button>
  if (!row || result.isError) return <>
    <header className="page-head"><h1>Kết quả hiện trường</h1>{back}</header>
    {result.isPending && <p>Đang đọc kết quả…</p>}
    <CrewError error={result.error} retry={() => void result.refetch()} />
  </>
  if (fastOnly && row.kind !== 'FAST_TRACK') return <>
    <header className="page-head"><h1>Kết quả hiện trường</h1>{back}</header>
    <p role="alert">Kết quả này không thuộc danh sách sửa nhanh.</p>
  </>
  if (readOnly && row.state !== 'ACCEPTED') return <>
    <header className="page-head"><h1>Kết quả sửa nhanh</h1>{back}</header>
    <p role="alert">Kết quả này chưa ở trạng thái đã xác nhận.</p>
  </>
  const measurements = measurementValues(row.measurements)
  const before = (row.before ?? []).flatMap(photo => resultDetailPhoto(photo, row.evidenceRefs) ?? [])
  const after = (row.after ?? []).flatMap(photo => resultDetailPhoto(photo, row.evidenceRefs) ?? [])
  const beforeLabel = row.kind === 'FAST_TRACK' ? 'Trước sửa' : 'Hiện trạng'
  const followUp = row.state === 'VERIFICATION_REQUIRED' && row.pointId
    ? { sourceResultId: row.resultId, pointId: row.pointId }
    : null
  const checklist: Record<string, string> = {
    LOCALIZED: 'Hư hỏng cục bộ', BASE_SOUND: 'Nền ổn định', NO_JOINT_DAMAGE: 'Khe nối nguyên vẹn',
    SAFE: 'An toàn', METHOD_READY: 'Sẵn sàng biện pháp',
  }
  return <>
    <header className="page-head"><h1>{row.resultCode || 'Kết quả hiện trường'} – {resultKinds[row.kind] ?? row.kind}</h1>{back}</header>
    <div className={readOnly ? 'stack' : 'split crew-layout'}>
      <div className="stack">
        <section className="panel">
          <div className="section-head">
            <h2>{readOnly ? 'Kết quả đã được PM chấp nhận' : row.defectCode ? 'Hư hỏng – ' + row.defectCode : 'Thông tin kết quả'}</h2>
            <span className={'pill ' + resultTone(row.state)}>{readOnly ? 'PM đã chấp nhận' : resultStates[row.state] ?? row.state}</span>
          </div>
          <dl className="crew-facts">
            <div><dt>Nhiệm vụ</dt><dd><Link className={row.taskCode ? 'mono' : undefined} to={crewTaskUrl(projectId, taskId, readOnly ? '/sup' : '/pm')}>
              {row.taskCode || 'Xem công việc'}</Link></dd></div>
            {row.defectCode && <div><dt>Lỗi</dt><dd>{row.defectCode}</dd></div>}
            {readOnly && <div><dt>PM chấp nhận lúc</dt><dd>{metadata.isFetching
              ? 'Đang đọc…' : crewTime(row.acceptedAt ?? (metadata.isSuccess ? metadata.data?.acceptedAt : null))}</dd></div>}
            <div><dt>Mức độ</dt><dd>{severities[row.severity ?? ''] ?? (row.severity || 'Chưa đánh giá')}</dd></div>
            <div><dt>GPS hiện trạng</dt><dd>{row.point ? row.point.latitude + ', ' + row.point.longitude + ' ±' + row.point.accuracyMeters + ' m' : 'Chưa ghi nhận'}</dd></div>
          </dl>
        </section>
        <section className="panel">
          <div className="section-head"><h2>Số đo hiện trường</h2>
            {readOnly && row.revisionId && <CrewPinnedPolicy projectId={projectId} revisionId={row.revisionId} scope={scope} />}
          </div>
          {measurements.length ? <dl className="crew-facts">
            {measurements.map(({ field, label, text }) => <div key={field}><dt>{label}</dt><dd>{text}</dd></div>)}
          </dl> : <p className="pad muted">Chưa có số đo.</p>}
          {row.measurements?.checklist && <div className="pad stack"><h3>Điều kiện sửa tại chỗ</h3><ul className="space-y-1">
            {Object.entries(row.measurements.checklist).map(([code, passed]) => <li key={code}>{checklist[code] || code} · {passed == null ? 'Chưa ghi nhận' : passed ? 'Đạt' : 'Chưa đạt'}</li>)}
          </ul></div>}
        </section>
        <section className="panel">
          <div className="section-head"><h2>Ảnh bằng chứng</h2><span className="crew-label">{before.length + after.length} ảnh</span></div>
          <div className="pad result-detail-proof">
            {before.length || after.length ? <ResultPhotoGallery projectId={projectId} showAll groups={[
              { label: beforeLabel, photos: before.map((photo, index) => ({
                photo, label: beforeLabel + ' ' + (index + 1) + ' · ' + crewTime(photo.capture?.capturedAt),
              })) },
              { label: 'Sau sửa', photos: after.map((photo, index) => ({
                photo, label: 'Sau sửa ' + (index + 1) + ' · ' + crewTime(photo.capturedAt),
              })) },
            ]} /> : <p className="muted">Chưa có ảnh.</p>}
          </div>
        </section>
      </div>
      <aside className="stack">
        <CrewError error={result.error} retry={() => void result.refetch()} />
        {!readOnly && <ReviewForm row={row} projectId={projectId} scope={scope} fresh={!result.isError && !result.isFetching} onReceipt={async receipt => {
          const current = await crewTaskService.result(projectId, taskId, resultId)
          if (receipt) {
            if (receipt.resultId !== resultId || current.state !== receipt.state) throw new Error('Chưa đối soát được quyết định của kết quả.')
          }
          client.setQueryData(queryKey, current)
          await Promise.all([
            ...['result-list', 'result-metadata', 'detail', 'worklist'].map(key => client.invalidateQueries({ queryKey: [...prefix, key] })),
            client.invalidateQueries({ predicate: ({ queryKey }) =>
              String(queryKey[1]) + ':' + String(queryKey[2]) === scope && (
                (queryKey[0] === 'pm12' && queryKey[4] === 'GetPortfolioOperationsSummary') ||
                (queryKey[0] === 'pm13-dashboard-counter' && queryKey[4] === projectId && queryKey[5] === 'pendingResults')
              ),
            }),
          ])
          return receipt ? onReviewed : undefined
        }} />}
        {followUp && !readOnly && <Link className="btn" to={'/pm/field-tasks?' + new URLSearchParams({
          projectId, view: 'create', sourceTaskId: taskId, ...followUp,
        })} state={{ crewResultBack: pathname + search }}>Lập chuyến xác minh</Link>}
        {row.state === 'TO_NORMAL' && row.defectId && !readOnly && <Link className="btn"
          to={'/pm/repair-batches?' + new URLSearchParams({ projectId })}>Mở gói sửa chữa</Link>}
        <section className="panel">
          <div className="section-head"><h2>Nguồn đồng bộ</h2></div>
          <div className="item between"><span>Công việc</span><Link className="btn" to={crewTaskUrl(projectId, taskId, readOnly ? '/sup' : '/pm')}>Xem công việc</Link></div>
          {!readOnly && <div className="item between"><span>Chính sách ghim</span>{row.revisionId ? <Link className="btn mono"
            to={crewPolicyUrl(projectId, { revisionId: row.revisionId })} state={{ crewPolicyBack: pathname + search }}>{businessLabel(row.revisionId, row, 'revisionId')}</Link> : 'Chưa ghi nhận'}</div>}
          <div className="item between"><span>Hạn nộp</span><strong>{crewTime(row.timing?.dueAt)}</strong></div>
          {!readOnly && row.state === 'ACCEPTED' && <div className="item between"><span>PM chấp nhận lúc</span>
            <strong>{metadata.isFetching ? 'Đang đọc…' : crewTime(row.acceptedAt ?? (metadata.isSuccess ? metadata.data?.acceptedAt : null))}</strong>
          </div>}
          {row.state === 'ACCEPTED' && !row.acceptedAt && <CrewError error={metadata.error} retry={() => void metadata.refetch()} />}
          <div className="item between"><span>Đồng bộ</span><strong>{crewTime(row.timing?.receivedAt)}</strong>{row.timing?.syncLate && <span className="pill warn">Nộp trễ</span>}</div>
        </section>
      </aside>
    </div>
  </>
}

function ReviewForm({ row, projectId, scope, fresh, onReceipt }: {
  row: CrewResult; projectId: string; scope: string; fresh: boolean; onReceipt: (receipt?: ReviewReceipt) => Promise<(() => void) | undefined>
}) {
  const submit = useCrewCommand<ReviewCrewResult, ReviewReceipt>([scope, projectId, row.resultId, 'review'].join(':'))
  const canReview = row.canReview && row.state === 'PENDING_PM'
  const canVerify = !!row.pointId && !!row.point && Number.isFinite(row.point.latitude) && Number.isFinite(row.point.longitude)
  const canNormal = row.kind === 'FAST_TRACK' && !!row.defectId
  const pending = submit.entry?.command.body
  const available = (Object.keys(decisions) as ReviewCrewResult['decision'][]).filter(decision =>
    pending ? pending.decision === decision :
      canReview && (decision === 'ACCEPT' || (decision === 'VERIFY_AGAIN' ? canVerify : canNormal)))

  return <section className="panel pad stack crew-decision">
    <div className="crew-title"><ClipboardCheck aria-hidden="true" size={18} /><h2>Hậu kiểm kết quả</h2></div>
    <CrewError error={submit.error} />
    {row.kind === 'OBSERVATION' && <p>Xác nhận phép đo đã nộp.</p>}
    {row.kind === 'FAST_TRACK' && <p>Kết quả được công bố theo đợt nghiệm thu.</p>}
    {available.length ? <div className="stack">
      {available.map(decision => <CrewActionDialog key={decision} title={decisions[decision]} primary={decision === 'ACCEPT'}
        label={pending ? 'Kiểm tra lại quyết định' : undefined}>
        {close => <ReviewDecisionForm key={decision} {...{ decision, row, fresh, pending }}
          busy={submit.busy} error={submit.error} onSave={async body => {
            if (!pending && (!canReview || !fresh)) return
            try {
              await submit.run({ body, etag: pending ? submit.entry?.command.etag : resultETag(row.version) },
                command => crewTaskService.review(projectId, row.resultId, command), async receipt => {
                  const done = await onReceipt(receipt)
                  return () => {
                    done?.()
                    close()
                  }
                })
            } catch { await onReceipt().catch(() => undefined) }
          }} />}
      </CrewActionDialog>)}
    </div> : <p>{resultStates[row.state] ?? 'Chưa đủ điều kiện hậu kiểm.'}</p>}
  </section>
}

function ReviewDecisionForm({ decision, row, fresh, pending, busy, error, onSave }: {
  decision: ReviewCrewResult['decision']; row: CrewResult; fresh: boolean; pending?: ReviewCrewResult
  busy: boolean; error: unknown; onSave: (body: ReviewCrewResult) => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [severity, setSeverity] = useState('')
  const needsSeverity = decision === 'ACCEPT' && !!row.defectId
  const valid = (decision === 'ACCEPT' || !!reason.trim()) && reason.trim().length <= 2000
    && (!needsSeverity || !!severities[severity || row.severity || ''])
  return <form className="stack" onSubmit={event => {
    event.preventDefault()
    if (busy || (!pending && (!fresh || !valid))) return
    void onSave(pending ?? { decision, reason: reason.trim(), ...(severity && decision === 'ACCEPT' && { severity }) })
  }}>
    <p>{row.resultCode || 'Kết quả hiện trường'}{row.defectCode && ' · ' + row.defectCode}</p>
    {decision === 'VERIFY_AGAIN' && <p>Yêu cầu xác minh lại vị trí đã ghi nhận.</p>}
    <CrewError error={error} />
    {needsSeverity && <label className="grid gap-1">Mức độ
      <select className={crewInput} value={pending ? pending.severity ?? row.severity ?? '' : (severity || row.severity || '')}
        required disabled={busy || !!pending} onChange={event => setSeverity(event.target.value)}>
        <option value="">Chọn mức độ</option>
        {Object.entries(severities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>}
    <label className="grid gap-1">Lý do<textarea className={crewInput} maxLength={2000} required={decision !== 'ACCEPT'}
      value={pending?.reason ?? reason} disabled={busy || !!pending} onChange={event => setReason(event.target.value)} /></label>
    <CrewDialogActions>
      <button type="submit" className="btn btn-primary" disabled={busy || (!pending && (!valid || !fresh))}>
        {pending ? 'Kiểm tra lại quyết định' : decisions[decision]}
      </button>
    </CrewDialogActions>
  </form>
}
