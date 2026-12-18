import { useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import { CalendarDays, Plus, Search, SlidersHorizontal, X } from 'lucide-react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useShallow } from 'zustand/react/shallow'
import { selectPm12Session } from '../../../api/pm12'
import { crewTaskService, type CrewTaskSort } from '../../../api/services/crewTaskService'
import { isCaseId } from '../../../api/services/verificationCaseService'
import { ResultPhotoGallery } from '../fast-track/CrewResultEvidence'
import { useAuthStore } from '../../../store/authStore'
import { CrewMeasureForm } from './CrewMeasureForm'
import { CrewTaskDetails } from './CrewTaskDetail'
import { CrewError, CrewProjectSelect, CrewPolicyLink, crewRevisionLabel, crewInput, crewPanel, crewTaskUrl, crewDeadline, crewTitle, routeHolders, routeName, taskKinds, taskStates, useCrewProjects } from './crewWorkflow'
import { CrewListPosition } from './CrewListPosition'
import { CrewActionDialog, CrewDialogActions } from './CrewActionDialog'

const taskSorts: Record<CrewTaskSort, string> = {
  codeAsc: 'Mã nhiệm vụ tăng dần',
  codeDesc: 'Mã nhiệm vụ giảm dần',
  dueAtAsc: 'Hạn gần nhất',
  dueAtDesc: 'Hạn xa nhất',
}

export function CrewFieldTasks() {
  const [params, setParams] = useSearchParams()
  const { state: navigationState } = useLocation()
  const navigate = useNavigate()
  const [targetProject, setTargetProject] = useState('')
  const projectId = params.get('projectId') ?? ''
  const taskId = params.get('crewTaskId') ?? ''
  const { catalog, projects, allowed, scope } = useCrewProjects(projectId)
  const session = useAuthStore(useShallow(selectPm12Session))
  const client = useQueryClient()
  const prefix = ['crew-workflow', scope, projectId]
  const creating = params.get('view') === 'create'
  const followUpId = params.get('sourceResultId')
  const pointId = params.get('pointId')
  const followUpTask = params.get('sourceTaskId')
  const caseId = params.get('caseId')
  const reportId = params.get('reportId')
  const reporterRequested = params.has('caseId') || params.has('reportId')
  const followUpRequested = params.has('sourceResultId') || params.has('sourceTaskId') || (!reporterRequested && params.has('pointId'))
  const invalidFollowUp = followUpRequested && !(isCaseId(followUpId) && isCaseId(followUpTask) && isCaseId(pointId))
  const reporter = reporterRequested && !followUpRequested && session && isCaseId(projectId) &&
    isCaseId(caseId) && isCaseId(reportId) && isCaseId(pointId) && isCaseId(params.get('routeId'))
    ? { session, target: { caseId, reportId, pointId }, geometryVersion: params.get('geometryVersion') ?? undefined } : undefined
  const policy = useQuery({
    queryKey: [...prefix, 'policy'], queryFn: ({ signal }) => crewTaskService.policy(projectId, signal),
    enabled: allowed && !taskId, retry: false,
  })
  const routeQuery = useQuery({
    queryKey: [...prefix, 'routes'], queryFn: ({ signal }) => crewTaskService.routes(projectId, signal), enabled: allowed && !taskId, retry: false,
  })
  const followUpSource = useQuery({
    queryKey: [...prefix, 'detail', followUpTask],
    queryFn: ({ signal }) => crewTaskService.detail(projectId, followUpTask!, signal),
    enabled: allowed && creating && !reporterRequested && followUpRequested && !invalidFollowUp, retry: false,
  })
  const followUpResult = useQuery({
    queryKey: [...prefix, 'result', followUpTask, followUpId],
    queryFn: ({ signal }) => crewTaskService.result(projectId, followUpTask!, followUpId!, signal),
    enabled: allowed && creating && !reporterRequested && followUpRequested && !invalidFollowUp, retry: false,
  })
  const validFollowUp = followUpResult.data?.state === 'VERIFICATION_REQUIRED'
    && followUpResult.data.pointId === pointId && !followUpResult.isError
  const routeId = followUpRequested ? followUpSource.data?.task.routeId : params.get('routeId')
  const route = routeQuery.data?.find(row => row.routeId === routeId)
  const showTask = (id: string, assigned = false) => {
    const next = new URLSearchParams(params)
    for (const key of ['view', 'routeId', 'caseId', 'reportId', 'pointId', 'geometryVersion', 'sourceResultId', 'sourceTaskId']) next.delete(key)
    if (id) next.set('crewTaskId', id)
    else next.delete('crewTaskId')
    if (assigned) {
      next.delete('cursor')
      void client.invalidateQueries({ queryKey: prefix })
    }
    if (!id && taskId && navigationState?.crewListSearch === next.toString()) navigate(-1)
    else setParams(next, { replace: !id && !!taskId })
  }
  const resetTaskPage = () => {
    if (!params.has('cursor')) return
    const next = new URLSearchParams(params)
    next.delete('cursor')
    setParams(next, { replace: true })
  }
  const begin = () => {
    const next = new URLSearchParams(params)
    next.set('view', 'create')
    setParams(next)
  }
  const fromResult = navigationState?.crewResultBack
  const sourceParams = typeof fromResult === 'string' && fromResult.startsWith('/pm/fast-track?')
    ? new URLSearchParams(fromResult.slice('/pm/fast-track?'.length)) : null
  const returnFromCreate = !!followUpId && sourceParams?.get('projectId') === projectId
    && sourceParams.get('resultId') === followUpId
  return <div className="pm-crew"><CrewListPosition detail={!!taskId} key={scope + ':' + projectId}>
    {!taskId && <header className="page-head">
      <h1>{creating ? 'Tạo việc hiện trường' : 'Phân công đội'}</h1>
      {creating ? <button type="button" className="btn" onClick={() => returnFromCreate ? navigate(fromResult) : showTask('')}>Quay lại</button>
        : <nav className="line" aria-label="Công việc hiện trường">
          <Link className="btn" to={'/pm/dashboard?' + new URLSearchParams({ ...(allowed && { projectId }) }) + '#work-calendar'}>
            <CalendarDays aria-hidden="true" /> Lịch công việc
          </Link>
          {allowed ? <button type="button" className="btn btn-primary" onClick={begin}><Plus aria-hidden="true" /> Tạo công việc</button>
            : projects.length > 0 && <CrewActionDialog title="Chọn dự án" label="Tạo công việc" primary>
              {close => <form className="stack" onSubmit={event => {
                event.preventDefault()
                if (!projects.some(project => project.id === targetProject)) return
                close()
                setParams({ projectId: targetProject, view: 'create' })
              }}>
                <CrewProjectSelect projectId={targetProject} projects={projects} onChange={setTargetProject} />
                <CrewDialogActions><button type="submit" className="btn btn-primary" disabled={!targetProject}>Tiếp tục</button></CrewDialogActions>
              </form>}
            </CrewActionDialog>}
        </nav>}
    </header>}
    <CrewError error={catalog.error} retry={() => void catalog.refetch()} />
    {catalog.isPending && <p role="status">Đang đọc dự án…</p>}
    {!allowed && !catalog.isPending && <p>{projectId && projectId !== 'ALL' ? 'Dự án không khả dụng trong phiên hiện tại.' : 'Chọn một dự án trên thanh đầu trang để xem công việc và giao đội.'}</p>}
    {allowed && !taskId && (!creating || !route) && <>
      <CrewError error={policy.error} retry={() => void policy.refetch()} />
      {policy.data && !policy.data.ready && <div className="panel pad between">
        <p role="status">Chưa có chính sách áp dụng cho dự án.</p>
        <CrewPolicyLink projectId={projectId}>Thiết lập chính sách</CrewPolicyLink>
      </div>}
    </>}
    {allowed && (taskId ?
      <CrewTaskDetails key={scope + ':' + projectId + ':' + taskId} projectId={projectId} taskId={taskId} scope={scope} onBack={() => showTask('')} onChanged={resetTaskPage} />
      : creating ? <>
      <CrewError error={routeQuery.error || followUpSource.error || followUpResult.error} retry={() => {
        void routeQuery.refetch()
        if (!reporterRequested && followUpRequested && !invalidFollowUp) {
          void followUpSource.refetch()
          void followUpResult.refetch()
        }
      }} />
      <div className="split crew-layout">
        <section className="panel">
          <div className="section-head"><h2>Thông tin công việc</h2></div>
          <div className="pad stack">
            <div className="crew-form-grid">
              <div>
                <div className="crew-label">Loại công việc</div>
                <strong>{followUpRequested || reporterRequested ? taskKinds.FIELD : taskKinds.MEASURE}</strong>
              </div>
              <label className="grid gap-1">Tuyến
                <select className={crewInput} disabled={routeQuery.isFetching || !!followUpId || reporterRequested} value={route?.routeId ?? ''}
                  onChange={event => {
                    const next = new URLSearchParams(params)
                    next.set('routeId', event.target.value)
                    setParams(next)
                  }}>
                  <option value="">Chọn tuyến</option>
                  {routeQuery.data?.map(row => <option key={row.routeId} value={row.routeId}>{routeName(row)}</option>)}
                </select>
              </label>
            </div>
            {invalidFollowUp && <p role="alert">Liên kết xác minh thiếu mã hợp lệ của kết quả, công việc hoặc điểm.</p>}
            {reporterRequested && !reporter && <p role="alert">Cần dự án, tuyến, hồ sơ, báo cáo và điểm xác minh hợp lệ.</p>}
            {reporter && routeQuery.isSuccess && !route && <p role="alert">Tuyến đã chọn không còn trong dự án.</p>}
            {!reporterRequested && followUpRequested && !invalidFollowUp && followUpResult.isPending && <p>Đang đọc kết quả nguồn…</p>}
            {followUpRequested && followUpResult.isSuccess && !validFollowUp && <p role="alert">Kết quả và điểm nguồn chưa đủ điều kiện xác minh lại.</p>}
            {!invalidFollowUp && route && (!reporterRequested || reporter) && (!followUpRequested || (validFollowUp && !followUpSource.isError)) && <CrewMeasureForm key={[scope, projectId, route.routeId, followUpId, caseId, reportId, pointId].join(':')}
              projectId={projectId} scope={scope} route={route}
              followUp={followUpId && pointId ? { sourceResultId: followUpId, pointId } : undefined}
              reporter={reporter}
              onAssigned={id => showTask(id, true)} />}
          </div>
        </section>
        <aside className="stack">
          <section className="panel">
            <div className="section-head"><h2>Tình trạng tuyến</h2></div>
            {routeQuery.isPending && <p className="pad" role="status">Đang đọc tình trạng tuyến…</p>}
            {routeQuery.isSuccess && !routeQuery.data.length && <p className="empty">Dự án chưa có tuyến đã thiết lập.</p>}
            {!!routeQuery.data?.length && <div className="crew-stt-head crew-list-head pt-2">STT</div>}
            {routeQuery.data?.map((row, index) => <div key={row.routeId} className={'item crew-route' + (routeId === row.routeId ? ' is-current' : '')}>
              <span className="pm-stt" aria-label={'STT ' + (index + 1)}>{index + 1}</span>
              <strong>{routeName(row)}</strong>
              {!row.locked ? <span className="pill good">Còn trống</span> : <div className="line">
                <span className="pill warn">Tuyến đang bận</span>
                {routeHolders(row).map(({ taskId, taskCode }) =>
                  <Link key={taskId} className="btn crew-record-id" to={crewTaskUrl(projectId, taskId)}>
                    {taskCode ? <>Việc <span className="mono">{taskCode}</span></> : 'Xem công việc'}
                  </Link>)}
              </div>}
            </div>)}
          </section>
          <section className={crewPanel}>
            <h2>Giao gói sửa chữa</h2>
            <p>Giao cả gói sau khi Giám sát phê duyệt phương án.</p>
            <div><Link className="btn" to={'/pm/repair-batches/assign?' + new URLSearchParams({ projectId })}>Mở gói sửa chữa</Link></div>
          </section>
        </aside>
      </div>
    </> : <>
      <CrewError error={routeQuery.error} retry={() => void routeQuery.refetch()} />
      <CrewTaskList key={[scope, projectId, params.get('search')].join(':')} scope={scope} projectId={projectId}
        routeNames={new Map(routeQuery.data?.map(row => [row.routeId, routeName(row)]))} />
      <nav className="line" aria-label="Hồ sơ liên quan">
        <CrewPolicyLink projectId={projectId}>Chính sách sửa nhanh</CrewPolicyLink>
        <Link className="btn" to={'/pm/fast-track?' + new URLSearchParams({ projectId, view: 'results' })}>Kết quả hiện trường</Link>
      </nav>
    </>)}
  </CrewListPosition></div>
}

export function CrewTaskList({ projectId, scope, routeNames, basePath = '/pm' }: {
  projectId: string; scope: string; routeNames: Map<string, string>; basePath?: '/pm' | '/sup'
}) {
  const [params, setParams] = useSearchParams()
  const search = params.get('search')?.trim() ?? ''
  const state = params.get('state') ?? ''
  const cursor = params.get('cursor') ?? undefined
  const sortParam = params.get('sort') ?? ''
  const sort = Object.prototype.hasOwnProperty.call(taskSorts, sortParam) ? sortParam as CrewTaskSort : undefined
  const kind = params.get('kind') ?? ''
  const routeId = params.get('taskRoute') || undefined
  const dialog = useRef<HTMLDialogElement>(null)
  const client = useQueryClient()
  const listKey = ['crew-workflow', scope, projectId, 'tasks', search, state, kind, routeId, sort]
  const list = useQuery({
    queryKey: [...listKey, cursor],
    queryFn: ({ signal }) => crewTaskService.tasks(projectId, {
      search: search || undefined, state: state || undefined, kind: kind || undefined, routeId, sort, cursor,
    }, signal), retry: false,
  })
  const update = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params)
    next.delete('cursor')
    for (const [field, value] of Object.entries(changes)) {
      if (value) next.set(field, value)
      else next.delete(field)
    }
    setParams(next)
  }
  const filters = [
    { name: 'taskRoute', label: 'Tuyến', value: routeId ?? '', empty: 'Tất cả tuyến', options: Array.from(routeNames) },
    { name: 'kind', label: 'Loại công việc', value: kind, empty: 'Tất cả loại', options: Object.entries(taskKinds) },
    { name: 'state', label: 'Trạng thái', value: state, empty: 'Tất cả trạng thái', options: Object.entries(taskStates).filter(([key]) => key !== 'CLOSED') },
    { name: 'sort', label: 'Sắp xếp', value: sort ?? '', empty: 'Thứ tự mặc định', options: Object.entries(taskSorts) },
  ]
  const applied = filters.filter(filter => filter.value)
  const supervisor = basePath === '/sup'
  const noun = supervisor ? 'nhiệm vụ' : 'công việc'
  const rows = list.isSuccess ? list.data.items : []
  const nextCursor = list.isSuccess ? list.data.nextCursor : null
  const openUrl = (taskId: string) => {
    const next = new URLSearchParams(params)
    next.set('crewTaskId', taskId)
    return basePath + '/field-tasks?' + next
  }
  const records = rows.map((row, index) => {
    const link = { to: openUrl(row.taskId), state: { crewListSearch: params.toString() } }
    const title = crewTitle(row) || taskKinds[row.kind] || 'Công việc'
    const number = <span className="pm-stt">{index + 1}</span>
    const identity = <div className="crew-identity sg-object">
      {row.previewEvidence && <div className="crew-task-list-photo">
        <ResultPhotoGallery projectId={projectId} groups={[{
          label: 'Ảnh nhiệm vụ',
          photos: [{ photo: row.previewEvidence, label: row.taskCode ? 'Ảnh nhiệm vụ ' + row.taskCode : 'Ảnh nhiệm vụ' }],
        }]} />
      </div>}
      <div>
        <Link {...link} id={'crew-task-title-' + row.taskId} data-crew-record className="crew-record-id mono">
          {row.taskCode || title}
        </Link>
        {row.taskCode && <div>{title}</div>}
        {row.title && taskKinds[row.kind] && title !== taskKinds[row.kind] && <small className="muted">{taskKinds[row.kind]}</small>}
        {row.revisionId && <small className="muted">Chính sách {crewRevisionLabel(row.revisionId, row.policyRevisionNo)}</small>}
      </div>
    </div>
    const due = row.dueAt ? <time dateTime={row.dueAt}>{crewDeadline(row.dueAt)}</time> : 'Chưa ghi nhận'
    const routeInfo = <div>
      <strong>{routeNames.get(row.routeId) ?? 'Tuyến chưa có tên'}</strong>
      <small className="muted">{row.crewName || 'Chưa phân công'}</small>
      {supervisor && <small className="muted">Hạn hoàn thành {due}</small>}
    </div>
    const status = <div className="crew-flags"><div>
      <span className={'pill ' + (row.state === 'ACCEPTED' || row.state === 'COMPLETED' ? 'good' : row.state === 'SUBMITTED' ? 'info' : '')}>{taskStates[row.state] ?? row.state}</span>
      {row.priority === 'OVERDUE' && <span className="pill bad">Trễ hạn</span>}
    </div></div>
    const open = <Link {...link} id={'crew-task-open-' + row.taskId} data-crew-record className="btn"
      aria-label={'Mở ' + (row.taskCode || title)}>Mở</Link>
    return supervisor
      ? <article className="sg-list-row ux-task" key={row.taskId}>{number}{identity}{routeInfo}{status}{open}</article>
      : <tr key={row.taskId}>
        <td>{number}</td><th scope="row">{identity}</th><td>{routeInfo}</td><td>{due}</td><td>{status}</td><td>{open}</td>
      </tr>
  })
  return <section className="panel crew-task-list">
    <div className="section-head crew-toolbar">
      <h2 aria-live="polite">{list.isSuccess ? rows.length + ' ' + noun + (nextCursor || cursor ? ' trên trang' : '') : supervisor ? 'Nhiệm vụ' : 'Công việc'}</h2>
      <form key={search} className="ux-toolbar" role="search" onSubmit={event => {
        event.preventDefault()
        update({ search: String(new FormData(event.currentTarget).get('search') ?? '').trim() })
      }}>
        <input type="search" name="search" aria-label="Tìm mã công việc, đội hoặc tuyến" placeholder="Tìm mã, đội, tuyến"
          className={crewInput} maxLength={255} defaultValue={search} />
        <button className="btn" type="submit" aria-label="Tìm"><Search size={16} /></button>
        <button className="btn" type="button" onClick={() => dialog.current?.showModal()}>
          <SlidersHorizontal size={16} />Bộ lọc{applied.length > 0 && ' (' + applied.length + ')'}
        </button>
      </form>
    </div>
    <dialog className="ux-filter" ref={dialog} aria-label="Bộ lọc công việc" onClose={event => event.currentTarget.querySelector('form')?.reset()}>
      <form key={params.toString()} className="stack" onSubmit={event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        update(Object.fromEntries(filters.map(({ name }) => [name, String(data.get(name) ?? '')])))
        dialog.current?.close()
      }}>
        <header className="between"><h2>Bộ lọc công việc</h2>
          <button type="button" className="btn" aria-label="Đóng" onClick={() => dialog.current?.close()}><X size={16} /></button>
        </header>
        {filters.map(({ name, label, value, empty, options }) => <label key={name} className="grid gap-1">{label}
          <select className={crewInput} name={name} defaultValue={value}>
            <option value="">{empty}</option>
            {value && !options.some(([id]) => id === value) && <option value={value}>{value}</option>}
            {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
          </select>
        </label>)}
        <div className="actions">
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>Hủy</button>
          <button type="submit" className="btn btn-primary">Áp dụng</button>
        </div>
      </form>
    </dialog>
    {(search || applied.length > 0) && <div className="ux-chips">
      {search && <button type="button" onClick={() => update({ search: '' })}>{search}<X size={14} /></button>}
      {applied.map(({ name, label, value, options }) => <button type="button" key={name} onClick={() => update({ [name]: '' })}>
        {label} · {options.find(([id]) => id === value)?.[1] ?? value}<X size={14} />
      </button>)}
      <button type="button" onClick={() => update({ search: '', taskRoute: '', kind: '', state: '', sort: '' })}>Xóa bộ lọc</button>
    </div>}
    <CrewError error={isAxiosError(list.error) && list.error.response?.status === 403 && !list.error.response.data
      ? new Error('Bạn không có quyền đọc nhiệm vụ của dự án.') : list.error} retry={() => void list.refetch()} />
    {list.isPending && <p className="empty" role="status">Đang đọc {noun}…</p>}
    {list.isSuccess && !rows.length && <p className="empty">
      {kind || search || state || routeId ? 'Không có ' + noun + ' phù hợp với bộ lọc.' : 'Chưa có ' + noun + ' trong dự án.'}
    </p>}
    {!!rows.length && <div className="crew-ledger">
      {supervisor ? <>
        <div className="sg-list-row office-column-label">
          <span>STT</span><span>Nhiệm vụ</span><span>Tuyến và đội</span><span>Trạng thái</span><span>Chi tiết</span>
        </div>
        {records}
      </> : <table className="crew-table crew-task-table" aria-label="Danh sách phân công">
        <thead><tr>{['STT', 'Công việc', 'Tuyến và đội', 'Hạn hoàn thành', 'Trạng thái', 'Chi tiết'].map(label =>
          <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{records}</tbody>
      </table>}
    </div>}
    {(cursor || nextCursor) && <nav className="line crew-page-links" aria-label="Trang công việc">
      {cursor && <button className="btn" type="button" onClick={() => {
        void client.invalidateQueries({ queryKey: [...listKey, undefined], exact: true })
        update({ cursor: undefined })
      }}>Trang đầu</button>}
      {nextCursor && nextCursor !== cursor && <button className="btn" type="button" onClick={() => update({ cursor: nextCursor })}>Trang tiếp</button>}
    </nav>}
  </section>
}