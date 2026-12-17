import { useState } from 'react'
import { DataTable } from '../../../components/v2/DataTable'
import { CalendarDays, Plus } from 'lucide-react'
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
import { CrewError, CrewProjectSelect, CrewPolicyLink, crewRevisionLabel, crewInput, crewPanel, crewTaskUrl, crewTime, routeHolders, routeName, taskKinds, taskStates, useCrewProjects } from './crewWorkflow'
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
      {creating ? <button type="button" className="rg-btn" onClick={() => returnFromCreate ? navigate(fromResult) : showTask('')}>Quay lại</button>
        : <nav className="line" aria-label="Công việc hiện trường">
          <Link className="rg-btn" to={'/pm/dashboard?' + new URLSearchParams({ ...(allowed && { projectId }) }) + '#work-calendar'}>
            <CalendarDays aria-hidden="true" /> Lịch công việc
          </Link>
          {allowed ? <button type="button" className="rg-btn rg-btn-primary" onClick={begin}><Plus aria-hidden="true" /> Tạo công việc</button>
            : projects.length > 0 && <CrewActionDialog title="Chọn dự án" label="Tạo công việc" primary>
              {close => <form className="stack" onSubmit={event => {
                event.preventDefault()
                if (!projects.some(project => project.id === targetProject)) return
                close()
                setParams({ projectId: targetProject, view: 'create' })
              }}>
                <CrewProjectSelect projectId={targetProject} projects={projects} onChange={setTargetProject} />
                <CrewDialogActions><button type="submit" className="rg-btn rg-btn-primary" disabled={!targetProject}>Tiếp tục</button></CrewDialogActions>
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
                  <Link key={taskId} className="rg-btn crew-record-id" to={crewTaskUrl(projectId, taskId)}>
                    {taskCode ? <>Việc <span className="mono">{taskCode}</span></> : 'Xem công việc'}
                  </Link>)}
              </div>}
            </div>)}
          </section>
          <section className={crewPanel}>
            <h2>Giao gói sửa chữa</h2>
            <p>Giao cả gói sau khi Giám sát phê duyệt phương án.</p>
            <div><Link className="rg-btn" to={'/pm/repair-batches/assign?' + new URLSearchParams({ projectId })}>Mở gói sửa chữa</Link></div>
          </section>
        </aside>
      </div>
    </> : <>
      <CrewTaskList key={[scope, projectId, params.get('search')].join(':')} scope={scope} projectId={projectId}
        routeNames={new Map(routeQuery.data?.map(row => [row.routeId, routeName(row)]))} />
      <nav className="line" aria-label="Hồ sơ liên quan">
        <CrewPolicyLink projectId={projectId}>Chính sách sửa nhanh</CrewPolicyLink>
        <Link className="rg-btn" to={'/pm/fast-track?' + new URLSearchParams({ projectId, view: 'results' })}>Kết quả hiện trường</Link>
        <Link className="rg-btn" to={'/pm/field-tasks?' + new URLSearchParams({ projectId, view: 'legacy' })}>Phiếu đo trước đây</Link>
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
  const [text, setText] = useState(search)
  const list = useQuery({
    queryKey: ['crew-workflow', scope, projectId, 'tasks', search, state, kind, routeId, sort, cursor],
    queryFn: ({ signal }) => crewTaskService.tasks(projectId, {
      search: search || undefined, state: state || undefined, kind: kind || undefined, routeId, sort, cursor,
    }, signal), retry: false,
  })
  const update = (field: string, value?: string) => {
    const next = new URLSearchParams(params)
    next.delete('cursor')
    if (value) next.set(field, value)
    else next.delete(field)
    setParams(next)
  }
  const rows = list.isSuccess ? list.data.items : []
  const nextCursor = list.isSuccess ? list.data.nextCursor : null
  const openUrl = (taskId: string) => {
    const next = new URLSearchParams(params)
    next.set('crewTaskId', taskId)
    return basePath + '/field-tasks?' + next
  }
  return <section className="panel">
    <div className="section-head crew-toolbar">
      <h2 aria-live="polite">{list.isSuccess ? rows.length + ' công việc' : 'Công việc'}</h2>
      <div className="line">
        <form role="search" onSubmit={event => { event.preventDefault(); update('search', text.trim()) }}>
          <input type="search" aria-label="Tìm mã công việc, đội hoặc tuyến" placeholder="Tìm mã, đội, tuyến"
            className={crewInput} maxLength={255} value={text} onChange={event => setText(event.target.value)} />
          <button className="rg-btn" type="submit">Tìm</button>
        </form>
        <CrewActionDialog title="Bộ lọc công việc" label="Bộ lọc">
          {close => <div className="stack">
            <label className="grid gap-1">Tuyến
              <select className={crewInput} value={routeId ?? ''} onChange={event => update('taskRoute', event.target.value)}>
                <option value="">Tất cả tuyến</option>
                {Array.from(routeNames, ([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label className="grid gap-1">Loại công việc
              <select className={crewInput} value={kind} onChange={event => update('kind', event.target.value)}>
                <option value="">Tất cả loại</option>
                {Object.entries(taskKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label className="grid gap-1">Trạng thái
              <select className={crewInput} value={state} onChange={event => update('state', event.target.value)}>
                <option value="">Tất cả trạng thái</option>
                {Object.entries(taskStates).filter(([key]) => key !== 'CLOSED').map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label className="grid gap-1">Sắp xếp
              <select className={crewInput} value={sort ?? ''} onChange={event => update('sort', event.target.value)}>
                <option value="">Thứ tự mặc định</option>
                {Object.entries(taskSorts).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <div className="actions"><button type="button" className="rg-btn" onClick={close}>Xong</button></div>
          </div>}
        </CrewActionDialog>
      </div>
    </div>
    <CrewError error={list.error} retry={() => void list.refetch()} />
    {list.isPending && <p className="empty" role="status">Đang đọc công việc…</p>}
    {list.isSuccess && !rows.length && <div className="empty stack">
      <p>{kind || search || state || routeId ? 'Không có công việc phù hợp với bộ lọc.' : 'Chưa có công việc trong dự án.'}</p>
      {(kind || search || state || routeId) && <div><button type="button" className="rg-btn" onClick={() => {
        const next = new URLSearchParams(params)
        for (const key of ['kind', 'search', 'state', 'taskRoute', 'cursor']) next.delete(key)
        setText('')
        setParams(next)
      }}>Xóa bộ lọc</button></div>}
    </div>}
    {!!rows.length && <div className="crew-ledger">
      <DataTable data={rows} label="Danh sách phân công" getRowId={row => row.taskId}
        sorting={sort ? [{ id: sort.startsWith('dueAt') ? 'deadline' : 'task', desc: sort.endsWith('Desc') }] : []}
        columns={[
          { id: 'index', header: 'STT', cell: ({ row }) => <span className="pm-stt">{row.index + 1}</span> },
          { id: 'task', header: 'Công việc', cell: ({ row: { original: row } }) => (
            <div className="crew-identity">
              {row.previewEvidence && <div className="crew-task-list-photo">
                <ResultPhotoGallery projectId={projectId} groups={[{
                  label: 'Ảnh nhiệm vụ',
                  photos: [{ photo: row.previewEvidence, label: row.taskCode ? 'Ảnh nhiệm vụ ' + row.taskCode : 'Ảnh nhiệm vụ' }],
                }]} />
              </div>}
              <div>
                <Link id={'crew-task-title-' + row.taskId} data-crew-record className="crew-record-id"
                  to={openUrl(row.taskId)} state={{ crewListSearch: params.toString() }}>
                  {row.title || row.taskCode || taskKinds[row.kind] || 'Công việc'}
                </Link>
                <div className="muted">{taskKinds[row.kind] ?? row.kind}</div>
                {row.revisionId && <small className="muted">Chính sách {crewRevisionLabel(row.revisionId, row.policyRevisionNo)}</small>}
              </div>
            </div>
          ) },
          { id: 'route', header: 'Tuyến và đội', cell: ({ row: { original: row } }) => <>
            <strong>{routeNames.get(row.routeId) ?? 'Tuyến chưa có tên'}</strong>
            <p className="muted">{row.crewName || 'Chưa phân công'}</p>
          </> },
          { id: 'deadline', header: 'Hạn hoàn thành', cell: ({ row: { original: row } }) =>
            row.dueAt ? <time dateTime={row.dueAt}>{crewTime(row.dueAt)}</time> : 'Chưa ghi nhận' },
          { id: 'state', header: 'Trạng thái', cell: ({ row: { original: row } }) => (
            <div className="crew-flags"><div>
              <span className={'pill ' + (row.state === 'ACCEPTED' || row.state === 'COMPLETED' ? 'good' : row.state === 'SUBMITTED' ? 'info' : '')}>{taskStates[row.state] ?? row.state}</span>
              {row.priority === 'OVERDUE' && <span className="pill bad">Trễ hạn</span>}
            </div></div>
          ) },
          { id: 'detail', header: 'Chi tiết', cell: ({ row: { original: row } }) => (
            <Link id={'crew-task-open-' + row.taskId} data-crew-record className="rg-btn"
              to={openUrl(row.taskId)} state={{ crewListSearch: params.toString() }} aria-label={row.taskCode ? 'Mở ' + row.taskCode : 'Mở công việc'}>Mở</Link>
          ) },
        ]} />
    </div>}
    {(cursor || nextCursor) && <nav className="line crew-page-links" aria-label="Trang công việc">
      {cursor && <button className="rg-btn" type="button" onClick={() => update('cursor')}>Trang đầu</button>}
      {nextCursor && nextCursor !== cursor && <button className="rg-btn" type="button" onClick={() => update('cursor', nextCursor)}>Trang tiếp</button>}
    </nav>}
  </section>
}
