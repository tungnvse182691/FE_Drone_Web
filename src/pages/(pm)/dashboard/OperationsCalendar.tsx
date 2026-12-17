import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { EmptyState, ErrorState } from '../../../components/ui/StateBlocks'
import { itemDay, kindNames, officeTimeZone, scheduleCode, shiftDay, shiftPeriod, sourceNames, type OfficeRole } from './operationsDashboardModel'
import { operationError, readDenied, type useOperationsDashboardState } from './useOperationsDashboardState'
import { WorkRows } from './OperationsWorkRows'
import './operationsCalendar.css'

const localDate = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' })
const month = new Intl.DateTimeFormat('vi-VN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dueTime = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: officeTimeZone })
const date = (day: string) => new Date(day + 'T00:00:00Z')
const weekdays = [
  ['Thứ Hai', 'T2'], ['Thứ Ba', 'T3'], ['Thứ Tư', 'T4'], ['Thứ Năm', 'T5'],
  ['Thứ Sáu', 'T6'], ['Thứ Bảy', 'T7'], ['Chủ nhật', 'CN'],
]
const arrowOffsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
const eventName = (kind?: string | null, source?: string | null) => kindNames[kind ?? ''] ?? sourceNames[source ?? ''] ?? 'Công việc'

export function OperationsCalendar({ state, role, projectNames, onClock }: {
  state: ReturnType<typeof useOperationsDashboardState>
  role: OfficeRole
  projectNames: ReadonlyMap<string, string>
  onClock: (projectId: string, clockId: string) => void
}) {
  const { day, today, days, mode, schedule, scheduleItems, updateFilters, retryPage } = state
  const titleId = useId()
  const periodId = useId()
  const agendaId = useId()
  const boardRef = useRef<HTMLDivElement>(null)
  const restoreDayFocus = useRef(false)
  const [source, setSource] = useState('')
  const visibleDays = new Set(days)
  const sourceCounts = new Map<string, number>()
  let loadedCount = 0
  const itemsByDay = new Map<string, typeof scheduleItems>()
  for (const item of scheduleItems) {
    const key = itemDay(item.dueAt)
    if (!key || !visibleDays.has(key)) continue
    loadedCount++
    if (item.sourceKind) sourceCounts.set(item.sourceKind, (sourceCounts.get(item.sourceKind) ?? 0) + 1)
    if (source && item.sourceKind !== source) continue
    const items = itemsByDay.get(key)
    if (items) items.push(item)
    else itemsByDay.set(key, [item])
  }
  const selectedItems = itemsByDay.get(day) ?? []
  const isWeek = mode === 'week'
  const periodName = isWeek ? 'Tuần' : 'Tháng'
  const title = isWeek
    ? localDate.format(date(days[0])) + ' – ' + localDate.format(date(days[6]))
    : month.format(date(day))
  const chooseDay = (next: string) => updateFilters({ day: next })

  useEffect(() => {
    if (!restoreDayFocus.current) return
    restoreDayFocus.current = false
    boardRef.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus()
  }, [day])

  return <section className="operations-calendar scroll-mt-24" id="work-calendar" aria-labelledby={titleId}>
    <header className="operations-heading">
      <h2 id={titleId}><CalendarDays size={18} aria-hidden="true" /> Lịch công việc</h2>
      <button type="button" className="rg-btn" onClick={() => chooseDay(today)}>Hôm nay</button>
    </header>
    <div className="operations-calendar-columns">
      <section className="operations-panel operations-calendar-board" aria-labelledby={periodId} aria-busy={schedule.isFetching}>
        <div className="operations-calendar-tools">
          <div className="operations-calendar-navigation">
            <button type="button" className="rg-btn" aria-label={periodName + ' trước'} onClick={() => chooseDay(shiftPeriod(day, mode, -1))}>
              <ChevronLeft size={17} aria-hidden="true" />
            </button>
            <h3 id={periodId} aria-live="polite">{title}</h3>
            <button type="button" className="rg-btn" aria-label={periodName + ' sau'} onClick={() => chooseDay(shiftPeriod(day, mode, 1))}>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
          <div className="operations-period" role="group" aria-label="Khoảng hiển thị">
            <button type="button" className="rg-btn" aria-pressed={!isWeek} onClick={() => updateFilters({ period: 'month' })}>Tháng</button>
            <button type="button" className="rg-btn" aria-pressed={isWeek} onClick={() => updateFilters({ period: undefined })}>Tuần</button>
          </div>
        </div>
        <div className="operations-calendar-filters">
          <p className="operations-calendar-caption">Loại công việc · số việc đã tải</p>
          <div className="operations-period" role="group" aria-label="Loại công việc">
            <button type="button" className="rg-btn" aria-pressed={!source} onClick={() => setSource('')}>
              Tất cả <strong>{loadedCount}</strong>
            </button>
            {Object.entries(sourceNames).filter(([value]) => role === 'pm' || value !== 'DRONE_MISSION').map(([value, label]) => <button key={value} type="button" className="rg-btn"
              aria-pressed={source === value} onClick={() => setSource(value)}>
              {label} <strong>{sourceCounts.get(value) ?? 0}</strong>
            </button>)}
          </div>
        </div>
        <div ref={boardRef} className="operations-days" data-mode={mode}
          role="group" aria-label="Chọn ngày, dùng phím mũi tên để đổi ngày">
          {weekdays.map(([label, short]) => <span key={short}><span>{label}</span><span>{short}</span></span>)}
          {days.map((current, index) => {
            const items = itemsByDay.get(current) ?? []
            const shown = isWeek ? 4 : 2
            const itemCount = items.length
            return <button key={current} type="button"
              tabIndex={day === current ? 0 : -1}
              aria-pressed={day === current}
              aria-current={today === current ? 'date' : undefined}
              aria-label={fullDate.format(date(current)) + (itemCount ? ', ' + itemCount + ' việc đã tải' : '')}
              data-outside={!isWeek && current.slice(0, 7) !== day.slice(0, 7)}
              data-weekend={index % 7 >= 5}
              onClick={() => chooseDay(current)}
              onKeyDown={event => {
                const offset = arrowOffsets[event.key]
                if (offset === undefined) return
                event.preventDefault()
                restoreDayFocus.current = true
                chooseDay(shiftDay(current, offset))
              }}>
              <span className="operations-calendar-date">
                <time dateTime={current}>{Number(current.slice(-2))}</time>
                {itemCount > 0 && <small aria-hidden="true">{itemCount}</small>}
              </span>
              {itemCount > 0 && <span className="operations-calendar-events" aria-hidden="true">
                {items.slice(0, shown).map(item => <span key={JSON.stringify([item.projectId, item.sourceKind, item.id])}>
                  {dueTime.format(new Date(item.dueAt!))} {scheduleCode(item) ?? eventName(item.kind, item.sourceKind)}
                </span>)}
                {itemCount > shown && <small>+{itemCount - shown} việc</small>}
              </span>}
            </button>
          })}
        </div>
      </section>
      <section className="operations-panel operations-agenda" aria-labelledby={agendaId} aria-busy={schedule.isFetching}>
        <header className="operations-panel-head">
          <div>
            <p className="operations-calendar-caption">{day === today ? 'Hôm nay' : 'Ngày đã chọn'}</p>
            <h3 id={agendaId} aria-live="polite">{fullDate.format(date(day))}</h3>
          </div>
          {selectedItems.length > 0 && <span className="operations-calendar-caption">{selectedItems.length} việc đã tải</span>}
        </header>
        {schedule.isPending && <p className="operations-message" role="status">Đang đọc lịch công việc…</p>}
        {schedule.isError && <ErrorState className="operations-message" title="Không tải được lịch"
          message={operationError(schedule.error)} onRetry={() => retryPage('schedule')} />}
        {selectedItems.length > 0 && <WorkRows items={selectedItems} role={role} projectNames={projectNames} onClock={onClock} />}
        {schedule.isSuccess && !selectedItems.length && <EmptyState embedded
          title={schedule.hasNextPage ? 'Chưa có việc phù hợp trong phần lịch đã tải' :
            source ? 'Không có công việc thuộc loại đã chọn trong ngày này' : 'Không có công việc trong ngày này'} />}
        {schedule.hasNextPage && !schedule.isError && !readDenied(schedule.error) &&
          <div className="operations-message"><button type="button" className="rg-btn" disabled={schedule.isFetching}
            onClick={() => void schedule.fetchNextPage()}>{schedule.isFetchingNextPage ? 'Đang tải…' : 'Tải thêm lịch'}</button></div>}
      </section>
    </div>
  </section>
}
