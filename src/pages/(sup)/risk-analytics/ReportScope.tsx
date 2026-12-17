import { useState, type FormEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Dialog, DialogContent, DialogTrigger } from '@/components/arc/dialog/dialog'
import { Feedback, PanelButton } from '../../../components/ui/PanelKit'
import { exportPeriod } from '../../../api/services/projectExportService'
import type { ReportingFilters, ReportingGeometry } from '../../../api/services/projectReportingService'

const spatialKeys = ['routeVersionId', 'segmentSetId', 'segmentIds']
const scopeKeys = ['projectId', 'from', 'to', ...spatialKeys]
const officeTimeZone = 'Asia/Ho_Chi_Minh'
const localDateTime = new Intl.DateTimeFormat('sv-SE', { timeZone: officeTimeZone, dateStyle: 'short', timeStyle: 'short' })
const displayDateTime = new Intl.DateTimeFormat('vi-VN', { timeZone: officeTimeZone, dateStyle: 'short', timeStyle: 'short' })

export function readReportScope(params: URLSearchParams): ReportingFilters {
  const from = params.get('from') || undefined
  const to = params.get('to') || undefined
  const routeVersionId = params.get('routeVersionId') || undefined
  const segmentSetId = params.get('segmentSetId') || undefined
  const segmentIds = [...new Set(params.getAll('segmentIds').flatMap(value => value.split(',')).filter(Boolean))]
  return { from, to, routeVersionId, segmentSetId, segmentIds: segmentIds.length ? segmentIds : undefined }
}

export function reportScopeError(scope: ReportingFilters) {
  const { from, to, routeVersionId, segmentSetId, segmentIds } = scope
  if ((from || to) && (!from?.endsWith('Z') || !to?.endsWith('Z') || !(Date.parse(from) < Date.parse(to)))) {
    return 'Chọn đủ hai mốc UTC và đặt mốc kết thúc sau mốc bắt đầu.'
  }
  if ((segmentSetId && !routeVersionId) || (segmentIds?.length && !segmentSetId)) {
    return 'Chọn phiên bản tuyến và bộ phân đoạn tương ứng.'
  }
  return ''
}

export function reportScopeSearch(params: URLSearchParams, projectId: string) {
  const next = new URLSearchParams()
  if (projectId) next.set('projectId', projectId)
  for (const key of scopeKeys.slice(1)) for (const value of params.getAll(key)) next.append(key, value)
  return next
}

export function reportTime(value?: string | null) {
  return value && Number.isFinite(Date.parse(value)) ? displayDateTime.format(Date.parse(value)) : '—'
}

export function reportPeriod(scope: Pick<ReportingFilters, 'from' | 'to'>) {
  return scope.from && scope.to ? reportTime(scope.from) + ' – ' + reportTime(scope.to) + ' (UTC+7)' : 'Toàn bộ thời gian'
}

export function reportWindow(from: string, to: string) {
  return exportPeriod(from ? from + ':00+07:00' : '', to ? to + ':00+07:00' : '')
}

export function reportTimeInput(value?: string) {
  return value && Number.isFinite(Date.parse(value)) ? localDateTime.format(Date.parse(value)).replace(' ', 'T') : ''
}

export function ReportNavigation({ projectId, isPM }: { projectId: string; isPM: boolean }) {
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const prefix = isPM ? '/pm' : '/sup'
  const pages = [
    ['reports', 'Chỉ số'], ['audit-trail', 'Nhật ký'], ['research-validation', isPM ? 'Thực nghiệm AI' : 'Kiểm định RPT-09'],
    ['exports', 'Xuất hồ sơ'],
  ]
  const current = pathname.split('/').pop()
  const active = isPM && current === 'reports' && params.get('reportTab') === 'export' ? 'exports'
    : current === 'rpt-10' ? 'audit-trail' : current === 'rpt-09' ? 'research-validation' : current
  return <nav className="office-report-navigation" aria-label="Mở báo cáo cùng kỳ">
    {pages.map(([page, title]) => {
      const pmExport = isPM && page === 'exports'
      const search = reportScopeSearch(params, projectId)
      if (pmExport) search.set('reportTab', 'export')
      const path = prefix + '/' + (pmExport ? 'reports' : page)
      return <Link key={page} className="rg-btn" aria-current={active === page ? 'page' : undefined}
        to={{ pathname: path, search: search.toString() }}>{title}</Link>
    })}
  </nav>
}

export function ReportScopeFilter({ scope, geometry, geometryError, title, onApply }: {
  scope: ReportingFilters
  geometry?: ReportingGeometry
  geometryError?: string
  title: string
  onApply: (scope: ReportingFilters) => void
}) {
  const { key } = useLocation()
  const [openKey, setOpenKey] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [route, setRoute] = useState('')
  const [set, setSet] = useState('')
  const [segments, setSegments] = useState<string[]>([])
  const [error, setError] = useState('')
  const scopedSegments = geometry?.segments.filter(row => row.routeVersionId === route) ?? []
  const sets = [...new Set(scopedSegments.map(row => row.segmentSetId))]
  const options = scopedSegments.filter(row => row.segmentSetId === set)

  function openChange(open: boolean) {
    setOpenKey(open ? key : '')
    if (!open) return
    setFrom(reportTimeInput(scope.from))
    setTo(reportTimeInput(scope.to))
    setRoute(scope.routeVersionId ?? '')
    setSet(scope.segmentSetId ?? '')
    setSegments(scope.segmentIds ?? [])
    setError('')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    try {
      const datesChanged = from !== reportTimeInput(scope.from) || to !== reportTimeInput(scope.to)
      const period = datesChanged || reportScopeError({ from: scope.from, to: scope.to })
        ? reportWindow(from, to)
        : { from: scope.from, to: scope.to }
      if (geometry && ((route && !geometry.routes.some(row => row.id === route)) ||
          (set && !sets.includes(set)) || segments.some(id => !options.some(row => row.id === id)))) {
        throw new Error('Phạm vi tuyến đã thay đổi. Hãy chọn lại phiên bản và phân đoạn.')
      }
      const next = {
        ...period, routeVersionId: route || undefined, segmentSetId: set || undefined,
        segmentIds: segments.length ? segments : undefined,
      }
      const invalid = reportScopeError(next)
      if (invalid) throw new Error(invalid)
      onApply(next)
      openChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không áp dụng được phạm vi.')
    }
  }

  return <section className="office-reporting-panel">
    <Dialog open={openKey === key} onOpenChange={openChange}>
      <header className="office-reporting-section-head">
        <h2>{title}</h2>
        <DialogTrigger asChild><button type="button" className="rg-btn">Bộ lọc phạm vi</button></DialogTrigger>
      </header>
      <div className="space-y-1 px-4 py-3 text-sm text-[var(--text-secondary)]">
        <p>{reportPeriod(scope)}</p>
        {scope.routeVersionId && <p>{geometry?.routes.find(row => row.id === scope.routeVersionId)?.name || 'Đã chọn phiên bản tuyến'}
          {scope.segmentIds?.length ? ' · ' + scope.segmentIds.length + ' phân đoạn' : scope.segmentSetId ? ' · Một bộ phân đoạn' : ''}</p>}
        <Feedback error={reportScopeError(scope)} />
      </div>
      <DialogContent title={title} description="Mốc thời gian dùng UTC+7.">
        <form className="office-report-filter-fields" onSubmit={submit}>
          <label>Từ thời điểm<input className="rg-field" type="datetime-local" value={from} onChange={event => setFrom(event.target.value)} /></label>
          <label>Đến trước thời điểm<input className="rg-field" type="datetime-local" value={to} onChange={event => setTo(event.target.value)} /></label>
          <label>Phiên bản tuyến
            <select className="rg-field" value={route} onChange={event => { setRoute(event.target.value); setSet(''); setSegments([]) }}>
              <option value="">Tất cả phiên bản</option>
              {route && !geometry?.routes.some(row => row.id === route) && <option value={route}>Phiên bản đã chọn</option>}
              {geometry?.routes.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
          </label>
          {route && <label>Bộ phân đoạn
            <select className="rg-field" value={set} onChange={event => { setSet(event.target.value); setSegments([]) }}>
              <option value="">Tất cả bộ phân đoạn</option>
              {set && !sets.includes(set) && <option value={set}>Bộ phân đoạn đã chọn</option>}
              {sets.map((id, index) => <option key={id} value={id}>Bộ phân đoạn {index + 1}</option>)}
            </select>
          </label>}
          {options.length > 0 && <fieldset className="office-report-filter-wide">
            <legend>Phân đoạn</legend>
            <p className="text-xs text-[var(--text-secondary)]">Để trống để dùng toàn bộ phân đoạn trong bộ.</p>
            <div className="office-report-segments">
              {options.map(row => <label key={row.id}>
                <input type="checkbox" checked={segments.includes(row.id)} onChange={event => {
                  setSegments(current => event.target.checked ? [...current, row.id] : current.filter(id => id !== row.id))
                }} /> {row.name}
              </label>)}
            </div>
          </fieldset>}
          <div className="office-report-filter-wide">
            <Feedback error={error || geometryError} />
            <PanelButton type="submit" variant="primary">Áp dụng</PanelButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </section>
}

export function writeReportScope(params: URLSearchParams, scope: ReportingFilters) {
  const next = new URLSearchParams(params)
  for (const key of ['from', 'to', ...spatialKeys] as const) {
    next.delete(key)
    const value = scope[key as keyof ReportingFilters]
    if (Array.isArray(value)) for (const id of value) next.append(key, id)
    else if (value) next.set(key, value)
  }
  return next
}
