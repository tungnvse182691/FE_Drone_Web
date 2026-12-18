import { useLayoutEffect, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { pm12QueryOptions, type Pm12Session } from '../../../api/pm12'
import { NoSearchResultsState, SelectProjectState } from '../../../components/ui/StateBlocks'
import { repairId } from '../../../api/services/pmRepairPackageService'
import { createPmCursor, PmCursorPagination, resetPmCursor, type PmCursorState } from '../../../components/ui/PmListControls'
import { PackageListScope, PackageSortSelect, readPackageSort } from './PackageListFields'
import { CrewActionDialog } from '../field-tasks/CrewActionDialog'
import { PmRepairDetail } from './PmRepairDetail'
import { PmRepairEditor } from './PmRepairEditor'
import { control, dateLabel, displayCode, Failure, Heading, muted, panel, split, states, Status } from './pmRepairControls'

const packageStates = ['SUBMITTED', 'RETURNED', 'APPROVED', 'DISPATCHED', 'CLOSED', 'WITHDRAWN']
const kindLabels: Record<string, string> = { NORMAL: 'Có sửa theo kế hoạch', FAST_TRACK_ONLY: 'Chỉ sửa nhanh' }
const pageSize = 25

export function PmRepairWorkspace({ session }: { session: Pm12Session }) {
  const [params, setParams] = useSearchParams()
  const client = useQueryClient()
  const navigation = useLocation()
  const navigate = useNavigate()
  // OfficeLayout validates the header selection and drops repairPackageId on a project switch.
  const requested = params.get('projectId')
  const project = repairId(requested) ? requested.toLowerCase() : ''
  const record = params.get('repairPackageId')
  const rawState = params.get('state') ?? params.get('status') ?? ''
  const state = packageStates.includes(rawState) ? rawState : ''
  const rawKind = params.get('kind') ?? ''
  const kind = Object.prototype.hasOwnProperty.call(kindLabels, rawKind) ? rawKind : ''
  const search = params.get('search')?.slice(0, 255) ?? ''
  const sort = readPackageSort(params.get('sort'))
  const criteria = JSON.stringify([session, project, search.trim(), state, kind, sort])
  const cursor = resetPmCursor(navigation.state?.repairCursor ?? createPmCursor(criteria), criteria)
  const setCursor = (target: PmCursorState) => setParams(params, {
    replace: true, state: { ...navigation.state, repairCursor: target },
  })
  const listOptions = pm12QueryOptions(project ? session : null, 'SearchOperationsPackages', {
    projectId: project, search, state: state || undefined, kind: kind || undefined, sort, cursor: cursor.cursor, limit: pageSize,
  })
  const list = useQuery(listOptions)
  const seen = new Set<string>()
  const records = (list.data?.items ?? []).filter(row => {
    if (row.projectId !== project || !repairId(row.packageId) || seen.has(row.packageId)) return false
    seen.add(row.packageId)
    return true
  })
  const malformed = records.length !== (list.data?.items?.length ?? 0) &&
    list.data?.items?.some(row => row.projectId !== project || !repairId(row.packageId))
  const selected = list.error ? undefined : records.find(row => row.packageId === record)
  const counts = new Map<string, number>()
  for (const row of records) {
    if (row.state) counts.set(row.state, (counts.get(row.state) ?? 0) + 1)
  }
  const closedCount = counts.get('CLOSED') ?? 0
  const followUp = records.filter(row => row.waitingFor === 'PROJECT_MANAGER')

  function change(patch: Record<string, string>, replace = false) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace, state: {
      repairCursor: 'repairPackageId' in patch ? cursor : undefined,
      repairListEntry: (!!patch.repairPackageId && !record) || (replace && navigation.state?.repairListEntry === true),
    } })
  }
  const location = useRef<HTMLDivElement>(null)
  const returnPoint = useRef<{ id: string; scroll: number } | null>(null)
  const previousRecord = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (record) {
      location.current?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (previousRecord.current) {
      const target = returnPoint.current
      const focus = (target && document.getElementById(target.id)) || location.current
      focus?.focus({ preventScroll: true })
      window.scrollTo(0, target?.scroll ?? 0)
      if (focus?.closest('.repair-table')) focus.scrollIntoView({ block: 'nearest' })
      returnPoint.current = null
    }
    previousRecord.current = record
  }, [record])

  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['pm12', ...session, 'SearchOperationsPackages'] })
    void client.invalidateQueries({ queryKey: ['pm12', ...session, 'SearchOperationsResults'] })
    void client.invalidateQueries({ queryKey: ['pm12', ...session, 'GetPortfolioOperationsSummary'] })
    void client.invalidateQueries({ queryKey: ['pm13-dashboard-counter', ...session, project] })
  }
  const close = () => {
    if (navigation.state?.repairListEntry) navigate(-1)
    else change({ repairPackageId: '' }, true)
  }
  const open = (id: string, button: HTMLElement) => {
    returnPoint.current = { id: button.id, scroll: window.scrollY }
    change({ repairPackageId: id })
  }

  return <div ref={location} tabIndex={-1} className="repair-package repair-stack pm-repair-workspace">
    {project && record ? record === 'new'
      ? <PmRepairEditor key={project} session={session} project={project} onCancel={close}
        onSuccess={id => { refresh(); change({ repairPackageId: id }, true) }} />
      : repairId(record) ? <PmRepairDetail key={project + record} session={session} project={project} id={record}
        packageCode={selected?.packageCode} taskId={selected?.taskId} revision={selected?.revision} planRevisionId={selected?.planRevisionId} onBack={close} onChange={refresh} />
        : <><Button variant="secondary" onClick={close}>Về danh sách</Button>
          <Failure error={new Error('Mã gói sửa chữa không hợp lệ.')} /></>
      : <>
        <Heading title="Gói sửa chữa" actions={project && <button id="repair-create" type="button"
          className="repair-button repair-primary" onClick={event => open('new', event.currentTarget)}>
          Lập kế hoạch
        </button>} />
        <div className={split}>
          <section className="repair-panel">
            {project && <div className="repair-section-head">
              <h2>{list.data && !list.error && !malformed ? records.length + ' gói trên trang' : 'Gói sửa chữa'}</h2>
              <div className="ux-toolbar repair-filters">
                <label className="block"><span className="sr-only">Tìm mã gói, hồ sơ hoặc lỗi</span><input placeholder="Tìm mã gói, hồ sơ hoặc lỗi" className={control} type="search" maxLength={255} value={search}
                  onChange={event => { change({ search: event.target.value }, true) }} /></label>
                <CrewActionDialog title="Bộ lọc gói sửa chữa" label="Bộ lọc">
                  {closeFilters => <div className="repair-stack">
                      <label className="block">Trạng thái<select className={control} value={state} onChange={event => { change({ state: event.target.value, status: '' }, true) }}>
                        <option value="">Tất cả trạng thái</option>
                        {packageStates.map(value => <option key={value} value={value}>{states[value]}</option>)}
                      </select></label>
                      <label className="block">Loại gói<select className={control} value={kind} onChange={event => { change({ kind: event.target.value }, true) }}>
                        <option value="">Tất cả loại gói</option>
                        {Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select></label>
                      <PackageSortSelect value={sort} onChange={value => change({ sort: value }, true)} />
                    <div className="actions"><button type="button" className="btn" onClick={closeFilters}>Xong</button></div>
                  </div>}
                </CrewActionDialog>
              </div>
            </div>}
            {!project ? <div className="repair-pad"><SelectProjectState description="Chọn một dự án trên thanh đầu trang để xem hoặc lập gói sửa chữa." /></div>
              : list.error ? <div className="repair-pad"><Failure error={list.error} retry={() => {
                const status = (list.error as { response?: { status?: number } }).response?.status
                if (status === 400 && cursor.cursor) setCursor(createPmCursor(criteria))
                else void list.refetch()
              }} /></div>
              : malformed ? <div className="repair-pad"><Failure error={new Error('Danh sách chứa gói thiếu mã hoặc sai phạm vi dự án.')} retry={() => void list.refetch()} /></div>
              : list.isLoading ? <p className="repair-pad" role="status">Đang tải gói sửa chữa…</p>
              : <>
                {records.length ? <table className="repair-table" aria-label="Bảng gói sửa chữa">
                    <thead><tr>
                      <th scope="col" className="repair-stt pm-stt">STT</th><th scope="col" className="repair-record">Gói sửa chữa</th>
                      <th scope="col">Phiên bản</th><th scope="col" className="repair-status">Trạng thái</th>
                      <th scope="col">Ngày trình</th><th scope="col">Mở</th>
                    </tr></thead>
                    <tbody>{records.map((row, index) => <tr key={row.packageId}>
                      <td className="repair-stt pm-stt">{String(cursor.offset + index + 1).padStart(2, '0')}</td>
                      <th scope="row">
                        <button type="button" id={'repair-code-' + row.packageId} className="repair-id text-left"
                          onClick={event => open(row.packageId!, event.currentTarget)}>{displayCode(row.packageCode) ?? 'Gói sửa chữa'}</button>
                        <PackageListScope projectId={project} row={row} />
                      </th>
                      <td className="repair-meta"><strong>{row.revision != null ? 'Bản ' + row.revision : '—'}</strong>
                        {row.defectIds && <p className={muted}>{new Set(row.defectIds).size} lỗi</p>}
                        {row.round != null && <p className={muted}>Vòng {row.round}</p>}</td>
                      <td className="repair-status"><Status value={row.state} /></td>
                      <td className="repair-meta"><span className="min-[841px]:sr-only">Ngày trình · </span>{dateLabel(row.submittedAt)}</td>
                      <td className="repair-open"><button id={'repair-open-' + row.packageId} type="button" className="repair-button" aria-label={displayCode(row.packageCode) ? 'Mở gói ' + row.packageCode : 'Mở gói sửa chữa'}
                        onClick={event => open(row.packageId!, event.currentTarget)}>Mở</button></td>
                    </tr>)}</tbody>
                  </table> : <div className="repair-pad">{search.trim() || state || kind
                  ? <NoSearchResultsState onReset={() => { change({ search: '', state: '', status: '', kind: '' }, true) }} />
                  : <p>Dự án chưa có gói sửa chữa.</p>}</div>}
                <div className="repair-pad"><PmCursorPagination state={cursor} nextCursor={list.data?.nextCursor} rowCount={records.length} pending={list.isFetching}
                  onChange={(_, target) => setCursor(target)} /></div>
              </>}
          </section>
          <aside className="repair-stack">
            {project && !list.error && !malformed && list.data && <>
              <section className={panel}><h2>Tình trạng trên trang</h2>
                <div className="repair-between"><span>Đã nghiệm thu</span><strong>{closedCount}/{records.length}</strong></div>
                <progress className="repair-meter" aria-label="Đã nghiệm thu" max={Math.max(records.length, 1)} value={closedCount} />
                {packageStates.filter(value => counts.has(value)).map(value =>
                  <p key={value} className="repair-between"><Status value={value} /><strong>{counts.get(value)}</strong></p>)}
              </section>
              <section className={panel}><h2 className="font-semibold">Cần theo dõi</h2>
                {followUp.length > 0 && <div className="repair-sequence">STT</div>}
                {followUp.map((row, index) => <button
                  key={row.packageId} id={'repair-watch-' + row.packageId} type="button" className="repair-watch"
                  onClick={event => open(row.packageId!, event.currentTarget)}>
                  <span className="repair-stt pm-stt">{String(index + 1).padStart(2, '0')}</span>
                  <span><strong className="repair-id">{displayCode(row.packageCode) ?? 'Gói sửa chữa'}</strong>
                    <span className="repair-muted block">Chờ Quản lý dự án</span></span>
                  <span aria-hidden="true">›</span>
                </button>)}
                {!followUp.length && <p className={muted}>Trang này không có gói chờ Quản lý dự án.</p>}
              </section>
            </>}
            <section className={panel}>
              <Link className="block text-sm font-semibold underline" to={'/pm/acceptance' + (project ? '?' + new URLSearchParams({ projectId: project }) : '')}>
                Nghiệm thu sửa chữa
              </Link>
              <Link className="block text-sm underline" to={'?' + new URLSearchParams({ ...(project && { projectId: project }), legacy: '1' })}>
                Hồ sơ sửa chữa cũ và chuyển giao
              </Link>
            </section>
          </aside>
        </div>
      </>}
  </div>
}
