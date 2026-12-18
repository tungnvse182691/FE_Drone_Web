import { businessLabel } from '../../../lib/businessLabel'
import { ClipboardList, Route } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { crewTaskService, type DispatchCrewPackage } from '../../../api/services/crewTaskService'
import { CrewActionDialog, CrewDialogActions } from './CrewActionDialog'
import { fieldTimeInput, parseFieldDueAt } from '../../../utils/fieldDueAt'
import { CrewError, CrewPolicyLink, CrewProjectSelect, crewInput, crewTaskUrl, crewDeadline, routeName, useCrewCommand, useCrewProjects } from './crewWorkflow'

export function CrewPackageAssignment() {
  const [params, setParams] = useSearchParams()
  const projectId = params.get('projectId') ?? ''
  const packageId = params.get('packageId') ?? ''
  const { projects, catalog, allowed, scope } = useCrewProjects(projectId)
  const packages = useQuery({
    queryKey: ['crew-workflow', scope, projectId, 'packages'], queryFn: ({ signal }) => crewTaskService.packages(projectId, signal),
    enabled: allowed, retry: false,
  })
  return <div className="pm-crew stack">
    <header className="page-head">
      <h1>Giao gói sửa chữa</h1>
      <Link className="btn" to={crewTaskUrl(projectId)}>Công việc hiện trường</Link>
    </header>
    <CrewError error={catalog.error || packages.error} retry={() => allowed ? void packages.refetch() : void catalog.refetch()} />
    {catalog.isPending && <p role="status">Đang đọc dự án…</p>}
    {!allowed && !catalog.isPending && (projectId && projectId !== 'ALL'
      ? <p role="alert">Dự án không khả dụng trong phiên hiện tại.</p>
      : <CrewProjectSelect projectId={projectId} projects={projects} onChange={id => setParams(id ? { projectId: id } : {})} />)}
    {allowed && packages.isPending && <p role="status">Đang đọc các gói đã duyệt…</p>}
    {allowed && <label className="panel pad stack">Gói đã duyệt
      <select className={crewInput} value={packageId} onChange={event => setParams({ projectId, packageId: event.target.value })}>
        <option value="">Chọn gói sửa chữa</option>
        {packages.data?.map(row => <option key={row.packageId} value={row.packageId}>{businessLabel(row.packageId, row, 'packageId')} · {row.defectIds.length} lỗi</option>)}
        {packageId && !packages.data?.some(row => row.packageId === packageId) && <option value={packageId}>{businessLabel(packageId)}</option>}
      </select>
    </label>}
    {allowed && packages.isSuccess && !packages.data.length && !packageId && <p>Chưa có gói đã duyệt.</p>}
    {allowed && packageId && <PackageForm key={[scope, projectId, packageId].join(':')} projectId={projectId} packageId={packageId} scope={scope} />}
  </div>
}

type Receipt = Awaited<ReturnType<typeof crewTaskService.dispatch>>

function PackageForm({ projectId, packageId, scope }: { projectId: string; packageId: string; scope: string }) {
  const client = useQueryClient()
  const navigate = useNavigate()
  const prefix = ['crew-workflow', scope, projectId]
  const packageQuery = useQuery({
    queryKey: [...prefix, 'package', packageId], queryFn: ({ signal }) => crewTaskService.package(projectId, packageId, signal), retry: false,
  })
  const routeId = packageQuery.data?.data.routeId ?? ''
  const routes = useQuery({ queryKey: [...prefix, 'routes'], queryFn: ({ signal }) => crewTaskService.routes(projectId, signal), retry: false })
  const policy = useQuery({ queryKey: [...prefix, 'policy'], queryFn: ({ signal }) => crewTaskService.policy(projectId, signal), retry: false })
  const crews = useQuery({
    queryKey: [...prefix, 'crews', routeId], queryFn: ({ signal }) => crewTaskService.crews(projectId, routeId, signal), enabled: !!routeId, retry: false,
  })
  const geometry = useQuery({
    queryKey: [...prefix, 'route', routeId], queryFn: ({ signal }) => crewTaskService.route(projectId, routeId, signal), enabled: !!routeId, retry: false,
  })
  const submit = useCrewCommand<DispatchCrewPackage, Receipt>([scope, projectId, packageId, 'dispatch'].join(':'))
  const [selection, setSelection] = useState({ crewId: '', policy: '', plan: '' })
  const [due, setDue] = useState(() => fieldTimeInput(new Date(Date.now() + 3 * 86400000).toISOString()))
  const pkg = packageQuery.data?.data
  const route = routes.data?.find(row => row.routeId === routeId)
  const revision = policy.data?.current?.revisionId
  const pending = submit.entry?.command.body
  const date = parseFieldDueAt(due)
  const currentSelection = selection.policy === revision && selection.plan === pkg?.planRevisionId
  const queries = [packageQuery, routes, policy, geometry, crews]
  const error = queries.find(query => query.error)?.error
  const dispatchable = pkg?.state === 'APPROVED' && pkg.items.length > 0 && pkg.items.every(item => item.feasible)
  const ready = dispatchable && !error && queries.every(query => !query.isFetching) && packageQuery.data?.etag
    && route && !route.locked && geometry.data?.routeId === routeId && geometry.data.sourceCurrent !== false
    && policy.data?.ready && !!revision && currentSelection && date > Date.now()
    && crews.data?.some(row => row.userId === selection.crewId)
  const reload = () => client.invalidateQueries({ queryKey: prefix })
  async function submitPackage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!pending && !ready) return
    const body = pending ?? { planRevisionId: pkg!.planRevisionId, expectedRevisionId: revision!, crewId: selection.crewId, endsAt: new Date(date).toISOString() }
    try {
      await submit.run({ body, etag: packageQuery.data?.etag },
        command => crewTaskService.dispatch(projectId, packageId, command), async (receipt, command) => {
          if (receipt?.packageId !== packageId || receipt.projectId !== projectId || receipt.state !== 'OFFERED'
            || receipt.crewId !== command.body.crewId || receipt.revisionId !== command.body.expectedRevisionId || !receipt.assignmentId) {
            throw new Error('Chưa nhận được xác nhận giao trọn gói.')
          }
          const saved = (await crewTaskService.detail(projectId, receipt.taskId)).task
          if (saved.packageId !== packageId || saved.assignmentId !== receipt.assignmentId) throw new Error('Chưa đối soát được nhiệm vụ của gói.')
          void reload()
          return () => navigate(crewTaskUrl(projectId, receipt.taskId))
        })
    } catch { await reload() }
  }
  return <div className="split crew-layout">
    <section className="panel">
      <div className="section-head"><h2>Phạm vi toàn gói</h2></div>
      {packageQuery.isPending && <p className="pad" role="status">Đang đọc phương án…</p>}
      {pkg && <>
        <dl className="crew-facts">
          <div><dt>Gói sửa chữa</dt><dd className="mono">{businessLabel(pkg.packageId, pkg, 'packageId')}</dd></div>
          <div><dt>Trạng thái</dt><dd><span className={'pill ' + (pkg.state === 'APPROVED' ? 'good' : '')}>{pkg.state === 'APPROVED' ? 'Đã duyệt' : pkg.state}</span></dd></div>
          <div><dt>Tuyến</dt><dd>{route ? routeName(route) : pkg.routeId}</dd></div>
        </dl>
        {pkg.items.length ? <>
          <div className="section-head crew-route crew-stt-head"><span>STT</span><span>Hư hỏng</span><span>Khả thi</span></div>
          <ol>{pkg.items.map((item, index) => <li className="item crew-route" key={item.defectId}>
            <span className="pm-stt" aria-label={'STT ' + (index + 1)}>{index + 1}</span>
            <div><strong className="mono">{businessLabel(item.defectId, item, 'defectId')}</strong><p>{item.method}</p></div>
            <span className={'pill ' + (item.feasible ? 'good' : 'warn')}>{item.feasible ? 'Khả thi' : 'Chưa khả thi'}</span>
          </li>)}</ol>
        </> : <p className="empty">Gói không có hạng mục sửa theo kế hoạch cần giao đội.</p>}
      </>}
    </section>
    <section className="panel crew-dispatch">
      <div className="crew-title"><ClipboardList aria-hidden="true" /><h2>Giao toàn gói</h2></div>
      <CrewError error={error || submit.error} retry={() => void reload()} projectId={projectId} />
      {route && <div className="crew-dispatch-status">
        <strong className="crew-dispatch-route"><Route aria-hidden="true" /> {route.locked ? 'Tuyến đang bận' : 'Tuyến còn trống'}</strong>
        {route.locked && route.heldByTaskId && <Link className="btn mt-2" to={crewTaskUrl(projectId, route.heldByTaskId)}>Xem công việc giữ tuyến</Link>}
      </div>}
      {pkg && policy.data && !policy.data.ready && <div className="flex flex-wrap items-center gap-2">
        <p role="status">Chưa đủ chính sách để giao gói.</p>
        <CrewPolicyLink projectId={projectId}>Thiết lập chính sách</CrewPolicyLink>
      </div>}
      {pkg && geometry.data?.sourceCurrent === false && <p>Nguồn hình học đã thay đổi.</p>}
      {pkg?.state === 'APPROVED' && !packageQuery.data?.etag && <p role="alert">Phương án thiếu ETag để giao gói.</p>}
      {pkg && (dispatchable || pending) && <CrewActionDialog title="Giao việc cho đội" label={pending ? 'Kiểm tra lại lệnh giao gói' : 'Giao toàn gói'} primary busy={submit.busy}>
        {() => <form className="stack" onSubmit={submitPackage}>
          <p>Gói {businessLabel(pkg.packageId, pkg, 'packageId')} · {route ? routeName(route) : pkg.routeId}
            {policy.data?.current?.revisionNo != null && <> · Chính sách V{policy.data.current.revisionNo}</>}</p>
          {!currentSelection && selection.crewId && !pending && <p role="status">Phiên bản đã thay đổi. Chọn lại đội để xác nhận.</p>}
          {pending && <p>Hạn đã gửi · {crewDeadline(pending.endsAt)}</p>}
          <CrewError error={submit.error || error} projectId={projectId} retry={() => void reload()} />
          <label className="grid max-w-md gap-1">Đội hiện trường
            <select className={crewInput} value={pending?.crewId ?? (currentSelection ? selection.crewId : '')} disabled={submit.busy || !!pending}
              onChange={event => setSelection({ crewId: event.target.value, policy: revision ?? '', plan: pkg?.planRevisionId ?? '' })}>
              <option value="">Chọn đội</option>
              {crews.data?.map(row => <option key={row.userId} value={row.userId}>{row.displayName || businessLabel(row.userId, row, 'userId')}</option>)}
            </select>
          </label>
          {crews.isFetching && <p role="status">Đang tải danh sách đội…</p>}
          {crews.isSuccess && !crews.data.length && <p role="status">Tuyến chưa có đội đủ điều kiện.</p>}
          <label className="grid max-w-xs gap-1">Hạn hoàn thành (giờ Việt Nam)
            <input className={crewInput} type="datetime-local" required value={pending ? fieldTimeInput(pending.endsAt) : due}
              disabled={submit.busy || !!pending} onChange={event => setDue(event.target.value)} />
          </label>
          <CrewDialogActions busy={submit.busy}>
            <button className="btn btn-primary" type="submit" disabled={submit.busy || (!pending && !ready)}>
              {pending ? 'Kiểm tra lại lệnh giao gói' : 'Xác nhận giao'}
            </button>
          </CrewDialogActions>
        </form>}
      </CrewActionDialog>}
    </section>
  </div>
}
