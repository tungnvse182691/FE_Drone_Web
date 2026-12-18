import { businessLabel } from '../../../lib/businessLabel'
import { useEffect, useRef, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/arc/button/button'
import { pm12InfiniteQueryOptions, readPm12 } from '../../../api/pm12'
import { pmRepairPackageService, planAnchorIssue, proposalBody, repairId, type PlanItem, type PmRepairPlan } from '../../../api/services/pmRepairPackageService'
import { useCaseNavigationState } from '../ai-review/CaseNavigationGuard'
import { control, displayCode, Evidence, Failure, Heading, mono, muted, panel, type RepairScope, useRepairWrite } from './pmRepairControls'

const included = (record: Record<string, boolean>) => Object.keys(record).filter(id => record[id])

export function PmRepairEditor({ session, project, previous, onCancel, onSuccess }: RepairScope & {
  previous?: PmRepairPlan; onCancel: () => void; onSuccess: (id: string) => void
}) {
  const [route, setRoute] = useState(previous?.routeId ?? '')
  const [items, setItems] = useState<Record<string, PlanItem>>(
    () => Object.fromEntries(previous?.items.map(item => [item.defectId, item]) ?? []),
  )
  const [fast, setFast] = useState<Record<string, boolean>>(
    () => Object.fromEntries(previous?.fastTrackResultIds.map(id => [id, true]) ?? []),
  )
  const [dirty, setDirty] = useState(false)
  const [routeSearch, setRouteSearch] = useState('')
  const scope = { session, project }
  const routes = useInfiniteQuery(pm12InfiniteQueryOptions(!previous ? session : null, 'SearchOperationsRoutes', {
    projectId: project, search: routeSearch, limit: 25,
  }))
  const candidates = useInfiniteQuery(pm12InfiniteQueryOptions(route && !previous ? session : null, 'SearchOperationsResults', {
    projectId: project, routeId: route, canReview: false, limit: 25,
  }))
  const registry = useInfiniteQuery(pm12InfiniteQueryOptions(route && !previous ? session : null, 'SearchOperationsDefects', {
    projectId: project, routeId: route, status: 'VERIFIED', limit: 25,
  }))
  const points = new Map((registry.data?.pages.flatMap(page => page.items ?? []) ?? [])
    .filter(row => row.projectId === project && repairId(row.defectId))
    .map(row => [row.defectId!, row]))
  const rows = candidates.data?.pages.flatMap(page => page.items ?? []).filter(row =>
    row.projectId === project && row.routeId === route && repairId(row.resultId)) ?? []
  const normal = Array.from(new Map(rows.filter(row => repairId(row.defectId) &&
    ((row.kind === 'OBSERVATION' && row.state === 'ACCEPTED') || (row.kind === 'FAST_TRACK' && row.state === 'TO_NORMAL')))
    .map(row => [row.defectId!, row])).values())
  const fastTrack = Array.from(new Map(rows.filter(row => row.kind === 'FAST_TRACK' && row.state === 'ACCEPTED')
    .map(row => [row.resultId!, row])).values())
  const write = useRepairWrite<{ packageId: string; planRevisionId: string }>()
  useCaseNavigationState(!write.done && dirty, write.busy || (write.interrupted && !write.readbackOnly))
  const handled = useRef(false)
  useEffect(() => {
    if (!write.done || handled.current) return
    handled.current = true
    onSuccess(write.done.packageId)
  }, [write.done, onSuccess])

  const setItem = (id: string, item?: PlanItem) => {
    setDirty(true)
    setItems(existing => {
      const next = { ...existing }
      if (item) next[id] = item
      else delete next[id]
      return next
    })
  }
  const refresh = () => previous
    ? pmRepairPackageService.plan(session, project, previous.packageId)
    : readPm12('SearchOperationsPackages', { projectId: project, routeId: route, limit: 25 })

  const submit = () => {
    try {
      const body = proposalBody({ routeId: route, items: Object.values(items), fastTrackResultIds: included(fast) }, previous)
      if (body.items.some(item => !item.checkIds.includes('PROOF'))) throw new Error('Xác nhận đã đối chiếu bằng chứng của từng lỗi.')
      const command = { body, key: crypto.randomUUID() }
      void write.run({
        prepare: () => pmRepairPackageService.checkPlanAnchors(session, project, body),
        send: () => pmRepairPackageService.propose(session, project, command),
        verify: async receipt => {
          if (!repairId(receipt?.packageId) || !repairId(receipt.planRevisionId) ||
              (previous && receipt.packageId !== previous.packageId)) throw new Error('Phản hồi trình gói thiếu mã để đối soát.')
          const plan = await pmRepairPackageService.plan(session, project, receipt.packageId)
          if (plan.planRevisionId !== receipt.planRevisionId || plan.routeId !== route) {
            throw new Error('Bản trình hiện tại không khớp phản hồi ghi.')
          }
        },
      })
    } catch (error) { write.setError(error) }
  }

  const selectedItems = Object.values(items)
  const normalIds = previous ? selectedItems.map(item => item.defectId)
    : [...new Set([...points.keys(), ...normal.map(row => row.defectId!), ...selectedItems.map(item => item.defectId)])]
  const blocked = write.busy || (write.interrupted && !write.readbackOnly)
  const cancel = () => { if (!previous || !dirty || window.confirm('Bỏ nội dung đang nhập?')) onCancel() }
  return <div className="repair-stack">
    <Heading title={previous ? 'Chỉnh kế hoạch sửa chữa' : 'Lập kế hoạch sửa chữa'}
      actions={<button type="button" className="repair-button" onClick={cancel} disabled={blocked}>
        {previous ? 'Về kế hoạch' : 'Về danh sách'}
      </button>} />
    <form className="repair-stack" onSubmit={event => { event.preventDefault(); submit() }}>
      <fieldset className="repair-stack" disabled={write.busy || write.interrupted}>
        {previous ? <section className={panel + " repair-callout"}><h2 className="font-semibold">Góp ý của Giám sát</h2>
          {previous.comments.length ? previous.comments.map(comment =>
            <p key={comment.planRevisionId + comment.defectId}><span className={mono}>{businessLabel(comment.defectId, comment, 'defectId')}</span> · {comment.reason}</p>)
            : <p className={muted}>Chưa có nhận xét.</p>}
        </section> : <section className={panel}>
          <label className="block">Tìm tuyến<input className={control} maxLength={255}
            value={routeSearch} onChange={event => setRouteSearch(event.target.value)} /></label>
          {routes.error && <Failure error={routes.error} retry={() => void routes.refetch()} />}
          <label className="block">Tuyến<select className={control} value={route} onChange={event => {
            const value = event.target.value
            if (dirty && !window.confirm('Đổi tuyến và bỏ các dòng đang chọn?')) return
            setRoute(value); setItems({}); setFast({}); setDirty(false)
          }}>
            <option value="">{routes.isLoading ? 'Đang tải tuyến…' : 'Chọn tuyến'}</option>
            {route && !routes.data?.pages.some(page => page.items?.some(row => row.routeId === route)) && <option value={route}>Tuyến đang chọn</option>}
            {Array.from(new Map(routes.data?.pages.flatMap(page => page.items ?? [])
              .filter(row => row.projectId === project && repairId(row.routeId)).map(row => [row.routeId!, row])).values()).map(row =>
              <option key={row.routeId} value={row.routeId}>{row.routeName || row.sections?.map(section => section.name || section.code).filter(Boolean).join(' · ') || 'Tuyến chưa có tên'}</option>)}
          </select></label>
          {routes.hasNextPage && <Button type="button" variant="secondary" disabled={routes.isFetching}
            onClick={() => void routes.fetchNextPage()}>Tải thêm tuyến</Button>}
        </section>}
        {route && !previous && <section className={panel}>
          <h2 className="font-semibold">Chọn kết quả đã hậu kiểm</h2>
          {candidates.error && <Failure error={candidates.error} retry={() => void candidates.refetch()} />}
          {candidates.isLoading && <p role="status">Đang tải kết quả…</p>}
          {!candidates.isFetching && !candidates.error && !normal.length && !fastTrack.length &&
            <p className={muted}>Chưa có kết quả đội phù hợp trong các trang đã tải.</p>}
          {fastTrack.map(row => <label key={row.resultId} className="flex items-start gap-3">
            <input type="checkbox" className="mt-1" checked={!!fast[row.resultId!]} onChange={event => {
              setDirty(true); setFast({ ...fast, [row.resultId!]: event.target.checked })
            }} />
            <span>Sửa nhanh{displayCode(row.resultCode) ? ' · ' + row.resultCode : ''}</span>
          </label>)}
          {candidates.hasNextPage && <Button type="button" variant="secondary" disabled={candidates.isFetching}
            onClick={() => void candidates.fetchNextPage()}>Tải thêm kết quả</Button>}
        </section>}
        {registry.error && <Failure error={registry.error} retry={() => void registry.refetch()} />}
        {registry.isLoading && <p role="status">Đang đọc điểm lỗi đã xác minh…</p>}
        {normalIds.length > 0 && <section className="repair-panel">
          <div className="repair-section-head"><h2>Phương án kỹ thuật</h2><span className="repair-muted">{selectedItems.length} lỗi đã chọn</span></div>
          <div className="repair-sequence">STT</div>
          {normalIds.map((id, index) => {
            const item = items[id]
            const defect = previous?.defects.find(row => row.defectId === id)
            const source = normal.find(row => row.defectId === id)
            const point = points.get(id)
            const issue = point && planAnchorIssue(point, project, route)
            const code = displayCode(point?.defectCode) || displayCode(defect?.code) || displayCode(source?.code)
            const resultCode = displayCode(source?.resultCode)
            return <article className="repair-item repair-stack" key={id}>
              <div className="repair-between">
                <div className="repair-row-title">
                  <span className="repair-stt pm-stt">{String(index + 1).padStart(2, '0')}</span>
                  <div>
                    <h3 className="repair-id">{code || 'Lỗi hiện trạng'}</h3>
                    {point && <a className="underline" target="_blank" rel="noreferrer"
                      href={'/pm/defects?' + new URLSearchParams({ projectId: project, defectId: id, search: point.defectCode || '' })}>Xem điểm lỗi</a>}
                    {issue && <p className="text-[var(--bad)]">{issue}</p>}
                    {resultCode && <p className="repair-muted">Kết quả {resultCode}</p>}
                  </div>
                </div>
                {!previous && <label className="flex items-center gap-2">
                  <input type="checkbox" checked={!!item} disabled={!!issue && !item} onChange={event =>
                    setItem(id, event.target.checked ? { defectId: id, method: '', feasible: false, checkIds: [] } : undefined)} />
                  Đưa vào gói
                </label>}
              </div>
              {item && <div className="repair-technical">
                <div className="repair-stack">
                  <label className="block">Phương án kỹ thuật<textarea className={control} required maxLength={2000}
                    value={item.method} onChange={event => setItem(id, { ...item, method: event.target.value })} /></label>
                  <label className="flex gap-2"><input type="checkbox" required checked={item.checkIds.includes('PROOF')}
                    onChange={event => setItem(id, { ...item, checkIds: event.target.checked
                      ? [...item.checkIds, 'PROOF'] : item.checkIds.filter(check => check !== 'PROOF') })} /> Đã đối chiếu bằng chứng hiện trường</label>
                  <label className="flex gap-2"><input type="checkbox" required checked={item.feasible}
                    onChange={event => setItem(id, { ...item, feasible: event.target.checked })} /> Xác nhận phương án khả thi</label>
                </div>
                <div className="space-y-2">
                  {defect && previous && <Evidence {...scope} label="Ảnh hiện trạng" refs={previous.evidenceRefs} files={defect.photoFileIds} />}
                  {source?.taskId && <a className="block text-sm text-[var(--brand)] underline" target="_blank" rel="noreferrer"
                    href={'/pm/field-tasks?' + new URLSearchParams({ taskId: source.taskId, taskProjectId: project })}>Mở kết quả nguồn</a>}
                </div>
              </div>}
            </article>
          })}
        </section>}
        {registry.hasNextPage && <Button type="button" variant="secondary" disabled={registry.isFetching}
          onClick={() => void registry.fetchNextPage()}>Tải thêm điểm lỗi</Button>}
        {previous?.fastTrackResultIds.length ? <p className={muted}>Giữ {previous.fastTrackResultIds.length} kết quả sửa nhanh đã trình.</p> : null}
      </fieldset>
      <section className={panel} aria-label="Trình kế hoạch sửa chữa">
        <p className={muted}>{selectedItems.length} lỗi sửa thường · {included(fast).length} kết quả sửa nhanh</p>
        {write.error != null && <Failure error={write.error} />}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="repair-button" onClick={cancel} disabled={blocked}>Hủy</button>
          {write.interrupted ? <Button type="button" disabled={write.busy} onClick={() => void write.run(undefined, refresh)}>
            {write.readbackOnly ? 'Đối soát bản trình' : 'Đối soát và thử lại'}
          </Button> : <Button type="submit" disabled={write.busy || !route || (!selectedItems.length && !included(fast).length)}>
            {write.busy ? 'Đang trình…' : previous ? 'Trình lại toàn bộ' : 'Trình kế hoạch'}
          </Button>}
        </div>
      </section>
    </form>
  </div>
}
