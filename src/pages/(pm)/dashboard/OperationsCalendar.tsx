import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useId, useRef, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { CrewPreview } from '../../../components/ui/CrewPreview'
import { ErrorState } from '../../../components/ui/StateBlocks'
import {
  isCount, isCrewWork, itemDay, kindNames, missionResources, officeTimeZone, scheduleCode, shiftDay, shiftPeriod, sourceNames,
  stateNames, workDestination, type DashboardItem, type OfficeRole,
} from './operationsDashboardModel'
import { operationError, readDenied, type useOperationsDashboardState } from './useOperationsDashboardState'
import './operationsCalendar.css'

const localDate = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
const dueTime = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: officeTimeZone })
const date = (day: string) => new Date(day + 'T00:00:00Z')
const weekdays = [
  ['Thứ Hai', 'T2'], ['Thứ Ba', 'T3'], ['Thứ Tư', 'T4'], ['Thứ Năm', 'T5'],
  ['Thứ Sáu', 'T6'], ['Thứ Bảy', 'T7'], ['Chủ nhật', 'CN'],
]
const weekday = (day: string) => weekdays[(date(day).getUTCDay() + 6) % 7][0]
const arrowOffsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
const eventName = (kind?: string | null, source?: string | null) => kindNames[kind ?? ''] ?? sourceNames[source ?? ''] ?? 'Công việc'
const rowKey = (item: DashboardItem) => JSON.stringify([item.projectId, item.sourceKind, item.id])

type WorkFilter = { source?: string; kind?: string; label: string; short?: string; tone?: string }

const allWork: WorkFilter = { label: 'Tất cả' }
const repairWork: WorkFilter = { source: 'REPAIR_PACKAGE', label: 'Sửa chữa', short: 'Sửa', tone: 'warn' }
const workFilters: Record<OfficeRole, WorkFilter[]> = {
  pm: [
    { source: 'CREW_TASK', kind: 'SURVEY', label: 'Khảo sát', short: 'Khảo sát', tone: 'info' },
    { source: 'CREW_TASK', kind: 'MEASURE', label: 'Đo hư hỏng', short: 'Đo', tone: 'good' },
    { source: 'CREW_TASK', kind: 'FIELD', label: 'Xác minh hiện trường', short: 'Xác minh', tone: 'bad' },
    { ...repairWork, kind: 'NORMAL', label: 'Sửa theo kế hoạch', short: 'Thi công' },
    { source: 'DRONE_MISSION', label: 'Chuyến bay', short: 'Bay', tone: 'brand' },
  ],
  sup: [
    { source: 'CREW_TASK', label: 'Đo hiện trường', short: 'Đo', tone: 'good' },
    repairWork,
  ],
}

const matches = (item: DashboardItem, filter: WorkFilter) =>
  (!filter.source || item.sourceKind === filter.source) && (!filter.kind || item.kind === filter.kind)

function moveMonth(day: string, amount: number) {
  const first = shiftPeriod(day, 'month', amount)
  const last = shiftDay(shiftPeriod(first, 'month', 1), -1)
  return day.slice(-2) > last.slice(-2) ? last : first.slice(0, 8) + day.slice(-2)
}

function countedKinds(filter: WorkFilter) {
  if (!filter.source) return filter.kind ? [filter.kind] : null
  const crewKinds = ['SURVEY', 'MEASURE', 'FIELD']
  if (filter.source === 'CREW_TASK') {
    if (!filter.kind) return crewKinds
    return crewKinds.includes(filter.kind) ? [filter.kind] : undefined
  }
  if (filter.source === 'DRONE_MISSION' && (!filter.kind || filter.kind === 'DRONE_MISSION')) return ['DRONE_MISSION']
  // The aggregate has a kind but no source, so source-only totals are not always available.
  return undefined
}

export function OperationsCalendar({ state, role, projectNames, projectLabel, onClock }: {
  state: ReturnType<typeof useOperationsDashboardState>
  role: OfficeRole
  projectNames: ReadonlyMap<string, string>
  projectLabel?: string
  onClock?: (projectId: string, clockId: string) => void
}) {
  const { day, today, days, mode, schedule, scheduleItems, scheduleDayCounts, updateFilters, retryPage } = state
  const titleId = useId()
  const periodId = useId()
  const agendaId = useId()
  const paginationId = useId()
  const boardRef = useRef<HTMLDivElement>(null)
  const restoreDayFocus = useRef(false)
  const requestedSource = state.calendarSource
  const requestedKind = state.calendarKind
  const source = Object.keys(sourceNames).includes(requestedSource) && (role === 'pm' || requestedSource !== 'DRONE_MISSION')
    ? requestedSource : undefined
  const kind = requestedKind && (role === 'pm' || requestedKind !== 'DRONE_MISSION') ? requestedKind : undefined
  const roleFilters = workFilters[role]
  const filters = [allWork, ...roleFilters]
  // Retain exact source and kind filters in previously shared calendar URLs.
  const activeFilter = filters.find(filter => filter.source === source && filter.kind === kind)
    ?? { source, kind, label: kind ? eventName(kind, source) : sourceNames[source ?? ''], tone: 'neutral' }
  if (!filters.includes(activeFilter)) filters.push(activeFilter)

  const isWeek = mode === 'week'
  const periodName = isWeek ? 'Tuần' : 'Tháng'
  const monthKey = day.slice(0, 7)
  const title = isWeek
    ? localDate.format(date(days[0])) + ' – ' + fullDate.format(date(days[6]))
    : 'Tháng ' + Number(day.slice(5, 7)) + ', ' + day.slice(0, 4)
  const chooseDay = (next: string) => updateFilters({ day: next, date: undefined })
  const movePeriod = (step: number) => chooseDay(isWeek ? shiftPeriod(day, mode, step) : moveMonth(day, step))
  const visibleDays = new Set(days)
  const inPeriod = (key: string) => visibleDays.has(key) && (isWeek || key.startsWith(monthKey))
  const periodItems: typeof scheduleItems = []
  const itemsByDay = new Map<string, typeof scheduleItems>()
  for (const item of scheduleItems) {
    const key = itemDay(item.dueAt)
    if (!key || !visibleDays.has(key)) continue
    if (inPeriod(key)) periodItems.push(item)
    if (!matches(item, activeFilter)) continue
    const items = itemsByDay.get(key)
    if (items) items.push(item)
    else itemsByDay.set(key, [item])
  }
  for (const items of itemsByDay.values()) items.sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!))

  const selectedItems = itemsByDay.get(day) ?? []
  const hasSchedule = !!schedule.data && !readDenied(schedule.error)
  const isPartial = hasSchedule && !!schedule.data?.pages.at(-1)?.nextCursor
  const dayCounts = Array.isArray(scheduleDayCounts) && scheduleDayCounts.every(entry =>
    entry && visibleDays.has(entry.date) && isCount(entry.count)) ? scheduleDayCounts : undefined
  function totalFor(filter: WorkFilter, includesDay: (key: string) => boolean) {
    const kinds = countedKinds(filter)
    if (!dayCounts || kinds === undefined) return undefined
    return dayCounts.reduce((sum, entry) => {
      if (!includesDay(entry.date)) return sum
      return !kinds || (entry.kind && kinds.includes(entry.kind)) ? sum + entry.count : sum
    }, 0)
  }
  const selectedTotal = totalFor(activeFilter, key => key === day)
  const agendaIsPartial = selectedTotal === undefined ? isPartial : selectedItems.length < selectedTotal
  const filterFor = (item: DashboardItem) => roleFilters.find(filter => matches(item, filter))
  const denied = !state.session || state.scopeDenied
  const Heading = projectLabel ? 'h1' : 'h2'
  const Subheading = projectLabel ? 'h2' : 'h3'

  useEffect(() => {
    if (!restoreDayFocus.current) return
    restoreDayFocus.current = false
    boardRef.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus()
  }, [day])

  return <section className="pm-cal scroll-mt-24" id="work-calendar" data-role={role} aria-labelledby={titleId}>
    <header className="page-head">
      <div>
        <Heading id={titleId}>Lịch công việc</Heading>
        {projectLabel && <p className="muted">{projectLabel}</p>}
      </div>
      {!denied && <button type="button" className="btn" onClick={() => chooseDay(today)}>
        <CalendarDays size={16} aria-hidden="true" /> Hôm nay
      </button>}
    </header>
    {denied ? <ErrorState message="Phiên hiện tại không có quyền đọc lịch này."
      onRetry={state.session ? () => { void state.summary.refetch(); retryPage('schedule') } : undefined} /> :
      <div className="cal-columns">
        <section className="panel cal-board" aria-labelledby={periodId} aria-busy={schedule.isFetching}>
          <div className="cal-toolbar">
            <div className="cal-navigation">
              <button type="button" className="bare" aria-label={periodName + ' trước'} aria-describedby={periodId}
                onClick={() => movePeriod(-1)}>
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <Subheading id={periodId} aria-live="polite">{title}</Subheading>
              <button type="button" className="bare" aria-label={periodName + ' sau'} aria-describedby={periodId}
                onClick={() => movePeriod(1)}>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="segment" role="group" aria-label="Khoảng hiển thị">
              <button type="button" aria-pressed={!isWeek}
                onClick={() => updateFilters({ period: 'month', mode: undefined })}>Tháng</button>
              <button type="button" aria-pressed={isWeek}
                onClick={() => updateFilters({ period: 'week', mode: undefined })}>Tuần</button>
            </div>
          </div>
          <div className="cal-filters" role="group" aria-label="Loại công việc"
            aria-describedby={isPartial ? paginationId : undefined}>
            {filters.map(filter => {
              const total = totalFor(filter, inPeriod)
              const loaded = periodItems.filter(item => matches(item, filter)).length
              return <button key={filter.source + ':' + filter.kind} type="button" data-tone={filter.tone}
                aria-pressed={filter === activeFilter} onClick={() => updateFilters({ source: filter.source, kind: filter.kind })}>
                {filter.tone && <i aria-hidden="true" />}
                {filter.label}
                {total !== undefined ? <b>{total}</b> : hasSchedule && (loaded > 0 || !isPartial) &&
                  <b>{loaded}{isPartial && ' đã tải'}</b>}
              </button>
            })}
          </div>
          {isPartial && <p id={paginationId} className="cal-pagination">
            {dayCounts ? 'Lịch còn trang chưa tải. Danh sách theo ngày hiển thị các việc đã tải.' : 'Số việc trong phần lịch đã tải'}
          </p>}
          <div ref={boardRef} className={isWeek ? 'cal-grid cal-week' : 'cal-grid'}
            style={{ '--weeks': days.length / 7 } as CSSProperties}
            role="group" aria-label="Chọn ngày, dùng phím mũi tên để đổi ngày">
            {weekdays.map(([label, short]) =>
              <span className="cal-weekday" key={short}><span>{label}</span><span>{short}</span></span>)}
            {days.map((current, index) => {
              const items = itemsByDay.get(current) ?? []
              const shown = isWeek ? 4 : 2
              const total = totalFor(activeFilter, key => key === current)
              const count = total ?? items.length
              const hiddenCount = count - Math.min(items.length, shown)
              const countLabel = total === undefined && isPartial ? ' việc đã tải' : ' việc'
              const className = [
                'cal-day',
                !isWeek && !inPeriod(current) && 'cal-out',
                index % 7 >= 5 && 'cal-weekend',
              ].filter(Boolean).join(' ')
              return <button key={current} className={className} type="button" tabIndex={day === current ? 0 : -1}
                aria-pressed={day === current} aria-current={today === current ? 'date' : undefined}
                aria-label={weekday(current) + ', ' + fullDate.format(date(current)) +
                  (hasSchedule && (count > 0 || total !== undefined || !isPartial) ? ', ' + count + countLabel : '')}
                onClick={() => chooseDay(current)}
                onKeyDown={event => {
                  const offset = arrowOffsets[event.key]
                  if (offset === undefined) return
                  event.preventDefault()
                  const next = shiftDay(current, offset)
                  if (next < '1901-01-01' || next > '9998-12-31') return
                  restoreDayFocus.current = true
                  chooseDay(next)
                }}>
                <span className="cal-date">
                  <b><time dateTime={current}>{Number(current.slice(-2))}</time></b>
                  {count > 0 && <small>{count}</small>}
                </span>
                <span className="cal-chips" aria-hidden="true">
                  {items.slice(0, shown).map(item => {
                    const filter = filterFor(item)
                    const code = scheduleCode(item)
                    return <span className="cal-chip" data-tone={filter?.tone} key={rowKey(item)}>
                      <time dateTime={item.dueAt}>{dueTime.format(new Date(item.dueAt!))}</time>
                      <span>{filter?.short ?? eventName(item.kind, item.sourceKind)}
                        {isWeek && code && <b className="mono">{code}</b>}
                      </span>
                    </span>
                  })}
                  {items.length > 0 && hiddenCount > 0 && <span className="cal-more">+{hiddenCount} việc</span>}
                </span>
              </button>
            })}
          </div>
        </section>
        <aside className="panel cal-agenda" aria-labelledby={agendaId} aria-busy={schedule.isFetching}>
          <header className="section-head">
            <div>
              <span className="cal-agenda-kicker">{day === today ? 'Hôm nay' : 'Ngày đã chọn'}</span>
              <Subheading id={agendaId} aria-live="polite">{weekday(day)}, {localDate.format(date(day))}</Subheading>
            </div>
            {hasSchedule && (!isPartial || selectedTotal !== undefined || selectedItems.length > 0) &&
              <span className="pill">{agendaIsPartial
                ? selectedTotal === undefined ? selectedItems.length + ' việc đã tải' : selectedItems.length + ' / ' + selectedTotal + ' việc đã tải'
                : (selectedTotal ?? selectedItems.length) + ' việc'}</span>}
          </header>
          <div className="cal-agenda-events">
            {schedule.isPending && <p className="cal-message" role="status">Đang đọc lịch công việc…</p>}
            {schedule.isError && <ErrorState className="cal-message" title="Không tải được lịch"
              message={operationError(schedule.error)} onRetry={() => retryPage('schedule')} />}
            {selectedItems.length > 0 && <>
              <div className="cal-stt-head">STT</div>
              <ol className="cal-agenda-list" role="list">{selectedItems.map((item, index) => {
                const destination = workDestination(role, item)
                const { projectId, id, state: status } = item
                const clock = role === 'pm' && item.sourceKind === 'DEADLINE_CLOCK' && projectId && id && onClock
                const project = projectNames.get(projectId?.toLowerCase() ?? '')
                const code = scheduleCode(item)
                const apiTitle = item.title?.trim()
                const title = apiTitle && (!code || apiTitle !== `${item.kind} · ${code}`)
                  ? apiTitle : eventName(item.kind, item.sourceKind)
                const mission = missionResources(item)
                const props = { className: 'cal-detail', 'data-tone': filterFor(item)?.tone }
                const content = <>
                  <span className="pm-stt" aria-label={'Số thứ tự ' + (index + 1)}>{String(index + 1).padStart(2, '0')}</span>
                  <time className="cal-slot" dateTime={item.dueAt}>{dueTime.format(new Date(item.dueAt!))}</time>
                  <span className="cal-event">
                    {(code || destination || clock) && <span className="line">
                      {code && <span className="mono">{code}</span>}
                      {(destination || clock) && <ArrowUpRight size={14} aria-hidden="true" />}
                    </span>}
                    <strong>{title}</strong>
                    {(project || item.crewName || mission?.operatorName || mission?.droneName) && <span className="muted">
                      {project}
                      {item.crewName && <span>{item.crewName}</span>}
                      {mission?.operatorName && <span>{mission.operatorName}</span>}
                      {mission?.droneName && <span>Drone · {mission.droneName}</span>}
                    </span>}
                    {status && <span className="pill">{stateNames[status] ?? status}</span>}
                    {projectId && isCrewWork(item) && <CrewPreview projectId={projectId} evidence={item.previewEvidence} />}
                  </span>
                </>
                return <li key={rowKey(item)}>
                  {destination ? <Link {...props} to={destination}>{content}</Link>
                    : clock ? <button {...props} type="button" onClick={() => clock(projectId, id)}>{content}</button>
                      : <div {...props}>{content}</div>}
                </li>
              })}</ol>
            </>}
            {schedule.isSuccess && !selectedItems.length && <div className="cal-empty" role="status">
              <span className="ico-box"><CalendarDays size={17} aria-hidden="true" /></span>
              <p>{agendaIsPartial ? 'Chưa có việc phù hợp trong phần lịch đã tải.' :
                activeFilter !== allWork ? 'Không có công việc thuộc loại đã chọn trong ngày này.' : 'Không có công việc trong ngày này.'}</p>
            </div>}
            {schedule.hasNextPage && !schedule.isError &&
              <div className="cal-message"><button type="button" className="btn" disabled={schedule.isFetching}
                onClick={() => void schedule.fetchNextPage()}>{schedule.isFetchingNextPage ? 'Đang tải…' : 'Tải thêm lịch'}</button></div>}
          </div>
        </aside>
      </div>}
  </section>
}
