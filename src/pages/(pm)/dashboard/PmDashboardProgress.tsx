import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Users, Video } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { pm12QueryOptions, type OperationsRoleTotals, type Pm12Session } from '../../../api/pm12'

import { projectNavigationPath } from '../../../components/layout/officeProjectScope'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { isCount } from './operationsDashboardModel'
import { operationError } from './useOperationsDashboardState'

type ProgressRange = { from?: string; to?: string }

export default function PmDashboardProgress({ projectId, projectIds, session, progress }: {
  projectId?: string
  projectIds: string[]
  session: Pm12Session
  progress: NonNullable<OperationsRoleTotals['pm']>
}) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [range, setRange] = useState<ProgressRange>({})
  const [invalid, setInvalid] = useState(false)
  const filtered = !!(range.from || range.to)
  const options = pm12QueryOptions(session, 'GetPortfolioOperationsSummary', {
    projectIds: projectIds.length ? projectIds : undefined, ...range,
  })
  const query = useQuery({ ...options, enabled: filtered && options.enabled })
  const values = filtered ? query.isError ? undefined : query.data?.totals?.pm : progress
  const apply = (event: FormEvent) => {
    event.preventDefault()
    setInvalid(!!(from && to && from >= to))
    if (from && to && from >= to) return
    setRange({ from: from ? from + 'T00:00:00+07:00' : undefined, to: to ? to + 'T00:00:00+07:00' : undefined })
  }
  const clear = () => {
    setFrom('')
    setTo('')
    setRange({})
    setInvalid(false)
  }
  const rows = [
    { label: 'Đội đã nộp', completed: values?.submittedCrews, total: values?.acceptedCrews,
      empty: 'Chưa có việc', icon: Users, path: '/pm/field-tasks' },
    { label: 'Đợt bay đủ dữ liệu', completed: values?.completeMissions, total: values?.missions,
      empty: 'Chưa có việc', icon: Video, path: '/pm/surveys?flightMode=b6' },
  ]
  return <section className="operations-panel pm-progress" aria-labelledby="pm-progress-title">
    <header className="operations-panel-head">
      <h2 id="pm-progress-title">Tiến độ công việc</h2>
      <Link className="pm-dashboard-link" to={projectNavigationPath('/pm/reports', projectId ?? '')}>
        Xem chỉ số <ArrowUpRight size={15} aria-hidden="true" />
      </Link>
    </header>
    {filtered && query.isPending && <p className="operations-message" role="status">Đang tải tiến độ…</p>}
    {filtered && query.isError && <ErrorState className="operations-message" title="Không tải được tiến độ"
      message={operationError(query.error)} onRetry={() => void query.refetch()} />}
    {values && rows.map(({ label, completed, total, empty, icon: Icon, path }) => {
      if (!isCount(completed) || !isCount(total) || completed > total) return null
      const content = <>
        <div className="pm-progress-label">
          <b><Icon size={15} aria-hidden="true" /> {label}</b>
          <small>{total ? <><strong>{completed}</strong> / {total}</> : empty}</small>
        </div>
        {total > 0 && <div className="pm-progress-track" aria-hidden="true">
          <span style={{ width: completed / total * 100 + '%' }} />
        </div>}
      </>
      return projectId ? <Link className="pm-progress-row" key={label} to={projectNavigationPath(path, projectId)}>{content}</Link>
        : <div className="pm-progress-row" key={label}>{content}</div>
    })}
    <details className="pm-progress-filters">
      <summary>Lọc theo ngày giao{filtered && ' · Đang áp dụng'}</summary>
      <form className="operations-message operations-progress-filter" onSubmit={apply}>
        <label>Giao từ ngày <input className="operations-filter" type="date" value={from}
          onChange={event => { setFrom(event.target.value); setInvalid(false) }} /></label>
        <label>Giao trước ngày <input className="operations-filter" type="date" value={to}
          onChange={event => { setTo(event.target.value); setInvalid(false) }} /></label>
        <button type="submit" className="rg-btn">Áp dụng</button>
        {filtered && <button type="button" className="rg-btn" onClick={clear}>Mọi thời điểm</button>}
        {invalid && <p role="alert">Ngày bắt đầu phải trước ngày kết thúc.</p>}
      </form>
    </details>
  </section>
}
