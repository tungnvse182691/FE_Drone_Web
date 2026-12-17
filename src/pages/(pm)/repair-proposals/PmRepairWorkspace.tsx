import { useLayoutEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { pm12QueryOptions, type OperationsPackage, type Pm12Session } from '../../../api/pm12'
import { NoSearchResultsState, SelectProjectState } from '../../../components/ui/StateBlocks'
import { repairId } from '../../../api/services/pmRepairPackageService'
import { createPmCursor, PmCursorPagination, resetPmCursor } from '../../../components/ui/PmListControls'
import { PmRepairDetail } from './PmRepairDetail'
import { PmRepairEditor } from './PmRepairEditor'
import { control, dateLabel, displayCode, Failure, Heading, mono, muted, panel, split, states, Status } from './pmRepairControls'

const packageStates = ['SUBMITTED', 'RETURNED', 'APPROVED', 'DISPATCHED', 'CLOSED', 'WITHDRAWN']
const kindLabels: Record<string, string> = { NORMAL: 'Có sửa theo kế hoạch', FAST_TRACK_ONLY: 'Chỉ sửa nhanh' }
const waiting: Record<string, string> = { PROJECT_MANAGER: 'Chờ Quản lý dự án', SUPERVISOR: 'Chờ Giám sát', CREW: 'Chờ đội thi công' }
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
  const criteria = JSON.stringify([session, project, search.trim(), state, kind])
  const [stored, setCursor] = useState(() => createPmCursor(criteria))
  const activeCriteria = useRef(criteria)
  const cursor = activeCriteria.current === criteria ? resetPmCursor(stored, criteria) : createPmCursor(criteria)
  activeCriteria.current = criteria
  const listOptions = pm12QueryOptions(project ? session : null, 'SearchOperationsPackages', {
    projectId: project, search, state: state || undefined, kind: kind || undefined, cursor: cursor.cursor, limit: pageSize,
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

  function change(patch: Record<string, string>, replace = false) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace, state: {
      repairListEntry: (!!patch.repairPackageId && !record) || (replace && navigation.state?.repairListEntry === true),
    } })
  }
  const location = useRef<HTMLDivElement>(null)
  const scroll = useRef(0)
  const previousRecord = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (record) {
      if (!previousRecord.current) scroll.current = window.scrollY
      location.current?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (previousRecord.current) {
      location.current?.focus({ preventScroll: true })
      window.scrollTo(0, scroll.current)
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
  const open = (row: OperationsPackage) => change({ repairPackageId: row.packageId! })

  return <div ref={location} tabIndex={-1} className="repair-package repair-stack">
    {project && record ? record === 'new'
      ? <PmRepairEditor key={project} session={session} project={project} onCancel={close}
        onSuccess={id => { refresh(); change({ repairPackageId: id }, true) }} />
      : repairId(record) ? <PmRepairDetail key={project + record} session={session} project={project} id={record}
        packageCode={selected?.packageCode} taskId={selected?.taskId} revision={selected?.revision} onBack={close} onChange={refresh} />
        : <><Button variant="secondary" onClick={close}>Về danh sách</Button>
          <Failure error={new Error('Mã gói sửa chữa không hợp lệ.')} /></>
      : <>
        <Heading title="Gói sửa chữa" actions={project && <Button onClick={() => change({ repairPackageId: 'new' })}>
          Lập kế hoạch
        </Button>} />
        <div className={split}>
          <section className="repair-panel">
            {project && <div className="repair-section-head">
              <h2>{list.data && !list.error && !malformed ? records.length + ' gói trên trang' : 'Gói sửa chữa'}</h2>
              <div className="grid w-full gap-3 sm:grid-cols-3">
              <label className="block">Tìm mã gói, hồ sơ hoặc lỗi<input className={control} type="search" maxLength={255} value={search}
                onChange={event => { setCursor(createPmCursor('')); change({ search: event.target.value }, true) }} /></label>
              <label className="block">Trạng thái<select className={control} value={state} onChange={event => { setCursor(createPmCursor('')); change({ state: event.target.value, status: '' }) }}>
                <option value="">Tất cả trạng thái</option>
                {packageStates.map(value => <option key={value} value={value}>{states[value]}</option>)}
              </select></label>
              <label className="block">Loại gói<select className={control} value={kind} onChange={event => { setCursor(createPmCursor('')); change({ kind: event.target.value }) }}>
                <option value="">Tất cả loại gói</option>
                {Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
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
                      <th scope="col" className="repair-stt">STT</th><th scope="col" className="repair-record">Gói sửa chữa</th>
                      <th scope="col">Phiên bản</th><th scope="col" className="repair-status">Trạng thái</th>
                      <th scope="col">Ngày trình</th><th scope="col">Mở</th>
                    </tr></thead>
                    <tbody>{records.map((row, index) => <tr key={row.packageId}>
                      <td className="repair-stt">{String(cursor.offset + index + 1).padStart(2, '0')}</td>
                      <th scope="row">
                        <button type="button" className="repair-id text-left" onClick={() => open(row)}>{displayCode(row.packageCode) ?? 'Gói sửa chữa'}</button>
                        {row.kind && <p className={muted}>{kindLabels[row.kind] ?? row.kind}</p>}
                        {row.routeId && <p className={mono + ' text-[var(--text-secondary)]'}>{row.routeId}</p>}
                      </th>
                      <td className="repair-meta"><strong>{row.revision != null ? 'Bản ' + row.revision : '—'}</strong>
                        {row.defectIds && <p className={muted}>{new Set(row.defectIds).size} lỗi</p>}
                        {row.round != null && <p className={muted}>Vòng {row.round}</p>}</td>
                      <td className="repair-status"><Status value={row.state} /></td>
                      <td className="repair-meta"><span className="min-[841px]:sr-only">Ngày trình · </span>{dateLabel(row.submittedAt)}</td>
                      <td className="repair-open"><button type="button" className="repair-button" aria-label={displayCode(row.packageCode) ? 'Mở gói ' + row.packageCode : 'Mở gói sửa chữa'}
                        onClick={() => open(row)}>Mở</button></td>
                    </tr>)}</tbody>
                  </table> : <div className="repair-pad">{search.trim() || state || kind
                  ? <NoSearchResultsState onReset={() => { setCursor(createPmCursor('')); change({ search: '', state: '', status: '', kind: '' }, true) }} />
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
                {records.filter(row => row.waitingFor === 'PROJECT_MANAGER').map(row => <Button key={row.packageId} variant="secondary"
                  className="h-auto w-full justify-start whitespace-normal text-left" onClick={() => open(row)}>
                  <span><span className={mono}>{displayCode(row.packageCode) ?? 'Gói sửa chữa'}</span><br />{waiting[row.waitingFor!]}</span>
                </Button>)}
                {!records.some(row => row.waitingFor === 'PROJECT_MANAGER') && <p className={muted}>Trang này không có gói chờ Quản lý dự án.</p>}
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
