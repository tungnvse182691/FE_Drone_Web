import { useMemo } from 'react'
import { Calendar } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/arc/popover/popover'
import type { SurveyMissionItem } from '../../../api/services/surveyService'
import { surveyStatusLabel } from '../../../api/services/surveyPlanningService'
import { calendarDays, layoutDay, moveCalendar, startOfDay, surveyCalendarEntries, wallTime, type surveyPlanRelations, type SurveyCalendarView } from './surveyCalendarDates'

export type { SurveyCalendarView } from './surveyCalendarDates'

const fullDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' })
const shortDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: '2-digit', month: '2-digit' })
const monthDate = new Intl.DateTimeFormat('vi-VN', { timeZone: 'UTC', month: 'long', year: 'numeric' })
const VI_WEEKDAYS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'] as const
const weekdayName = (day: number) => VI_WEEKDAYS[new Date(day).getUTCDay()]
const dayLabel = (day: number) => `${weekdayName(day)} · ${fullDate.format(day)}`

const clockLabel = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`
const missionKey = (mission: SurveyMissionItem) => `${mission.project_id}:${mission.serverRecordKind}:${mission.id}`
const missionKind = (mission: SurveyMissionItem) => mission.serverRecordKind === 'PLAN' ? 'Kế hoạch' : 'Nhiệm vụ'

interface SurveyCalendarProps {
  missions: SurveyMissionItem[]
  relations: ReturnType<typeof surveyPlanRelations>
  view: SurveyCalendarView
  selectedId?: string
  selectedKind?: string
  showProjectName?: boolean
  onOpen: (mission: SurveyMissionItem) => void
  onList: () => void
  anchor?: number
  onAnchorChange: (day: number) => void
}

export function SurveyCalendar({
  missions,
  relations,
  view,
  selectedId,
  selectedKind,
  showProjectName,
  onOpen,
  onList,
  anchor: selectedDay,
  onAnchorChange,
}: SurveyCalendarProps) {
  const today = startOfDay(wallTime(Date.now()))
  const anchor = selectedDay ?? today
  const days = useMemo(() => calendarDays(anchor, view), [anchor, view])
  const month = new Date(anchor).getUTCMonth()
  const year = new Date(anchor).getUTCFullYear()
  const monthDays = useMemo(() => calendarDays(Date.UTC(year, month, 1), 'MONTH'), [year, month])
  const effectiveShowProjectName = useMemo(() => {
    if (typeof showProjectName === 'boolean') return showProjectName
    const ids = new Set(missions.map(m => m.project_id).filter(Boolean))
    return ids.size > 1
  }, [showProjectName, missions])

  const { byDay, dateOnlyByDay, undated } = useMemo(() => {
    type DayEntry = { mission: SurveyMissionItem; hasTask: boolean }
    const byDay = new Map<number, (DayEntry & { start: number; end: number })[]>()
    const dateOnlyByDay = new Map<number, DayEntry[]>()
    const undated: SurveyMissionItem[] = []
    for (const { mission, placement, hasTask } of surveyCalendarEntries(missions, relations, monthDays)) {
      if (placement.kind === 'UNDATED') {
        undated.push(mission)
      } else if (placement.kind === 'DATE_ONLY') {
        const records = dateOnlyByDay.get(placement.day) ?? []
        records.push({ mission, hasTask })
        dateOnlyByDay.set(placement.day, records)
      } else {
        for (const { day, start, end } of placement.slots) {
          const slots = byDay.get(day) ?? []
          slots.push({ mission, hasTask, start, end })
          byDay.set(day, slots)
        }
      }
    }
    return { byDay, dateOnlyByDay, undated }
  }, [missions, relations, monthDays])

  const title = view === 'MONTH' ? monthDate.format(anchor) : view === 'DAY' ? fullDate.format(anchor)
    : `${fullDate.format(days[0])} – ${fullDate.format(days[6])}`

  const isTaskRecord = (mission: SurveyMissionItem) => mission.serverRecordKind === 'TASK'
  const kindTextClass = (mission: SurveyMissionItem) =>
    isTaskRecord(mission) ? 'text-[var(--info)]' : 'text-[var(--accent-ink)]'

  const buttonClass = (mission: SurveyMissionItem) => {
    const selected = (mission.id === selectedId && mission.serverRecordKind === selectedKind) ||
      (selectedKind === 'TASK' && relations.tasksByPlan.get(mission)?.some(task => task.id === selectedId))
    const leftBar = isTaskRecord(mission) ? 'border-l-[var(--info)]' : 'border-l-[var(--accent)]'
    return `w-full min-w-0 overflow-hidden rounded-lg border border-l-2 px-2 py-1.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)] ${
      selected
        ? 'border-[var(--accent-border)] border-l-[var(--accent-ink)] bg-[var(--active-bg)] text-[var(--foreground)] ring-1 ring-[var(--accent-border)]'
        : `border-[var(--border)] ${leftBar} bg-[var(--surface-subtle)] text-[var(--foreground)] hover:border-[var(--border-strong)] hover:bg-[var(--hover-bg)]`
    }`
  }

  const taskCount = (mission: SurveyMissionItem) => mission.serverRecordKind === 'PLAN'
    ? `${relations.tasksByPlan.get(mission)?.length ?? 0} nhiệm vụ` : null
  const compactTaskCount = (mission: SurveyMissionItem) => {
    if (mission.serverRecordKind !== 'PLAN') return null
    const count = relations.tasksByPlan.get(mission)?.length ?? 0
    return count > 0 ? `${count} nhiệm vụ` : null
  }
  const primaryName = (mission: SurveyMissionItem) => {
    const project = (mission.projectDisplayName || mission.project_name || '').trim()
    return project && project !== '—' ? project : mission.title
  }
  const pilotLabel = (mission: SurveyMissionItem) => {
    const pilot = (mission.pilot_name || '').trim()
    return pilot && !/^(-|—|Chưa phân công|Chưa có|Không rõ)/i.test(pilot) ? pilot : null
  }
  const statusText = (mission: SurveyMissionItem) => mission.status_label || surveyStatusLabel(mission.serverStatus || '')
  const compactStatusLabel = (mission: SurveyMissionItem): string | null => {
    const raw = (statusText(mission) || '').trim()
    if (!raw || /^(-|—|Chưa xác định|Trạng thái chưa)/i.test(raw)) return null
    if (/^Chờ phân công/i.test(raw)) return 'Chờ giao'
    if (/^Đã phân công/i.test(raw)) return 'Đã giao'
    if (/^Đang thực hiện/i.test(raw)) return 'Đang thực hiện'
    return raw
  }
  const eventLabel = (mission: SurveyMissionItem, start: number, end: number) =>
    [`${clockLabel(start)}–${clockLabel(end)}`, missionKind(mission), compactCode(mission), primaryName(mission), taskCount(mission), pilotLabel(mission), statusText(mission)].filter(Boolean).join(' · ')
  const compactCode = (mission: SurveyMissionItem) =>
    mission.short_code || (/^[0-9a-f-]{32,}$/i.test(mission.code) ? `#${mission.code.slice(0, 8).toUpperCase()}` : mission.code)

  const recordWithoutSlot = (mission: SurveyMissionItem, showStatus = false) => {
    const code = compactCode(mission)
    const fullRecordLabel = [missionKind(mission), code].filter(Boolean).join(' · ')
    const fullMeta = [taskCount(mission), pilotLabel(mission), statusText(mission)].filter(Boolean).join(' · ')
    const shortStatus = compactStatusLabel(mission)
    const shortPilot = pilotLabel(mission)
    const shortTasks = compactTaskCount(mission)
    const visibleMeta = shortStatus || shortPilot || shortTasks
    return (
      <button
        key={missionKey(mission)}
        type="button"
        onClick={() => onOpen(mission)}
        className={`${buttonClass(mission)} space-y-0.5`}
        title={[fullRecordLabel, primaryName(mission), fullMeta].filter(Boolean).join(' · ')}
      >
        <span className={`block truncate text-[11px] font-semibold ${kindTextClass(mission)}`}>
          {missionKind(mission)}
        </span>
        {code && (
          <span className="block truncate text-[11px] font-medium tabular-nums text-[var(--foreground)]">
            {code}
          </span>
        )}
        {effectiveShowProjectName && (
          <span className="block truncate text-[11px] text-[var(--text-secondary)]">{primaryName(mission)}</span>
        )}
        {visibleMeta && <span className="block truncate text-[11px] text-[var(--text-secondary)]">{visibleMeta}</span>}
        {showStatus && <span className="block truncate text-[10px] text-[var(--text-muted)]">Chưa rõ giờ</span>}
      </button>
    )
  }

  const renderMiniCalendar = () => (
    <>
      <h3 className="mb-2 text-xs font-bold capitalize text-[var(--foreground)]">{monthDate.format(anchor)}</h3>
      <div className="grid grid-cols-7 place-items-center gap-y-1">
        {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(label => (
          <span key={label} className="text-[10px] font-bold text-[var(--text-muted)]">{label}</span>
        ))}
        {monthDays.map(day => {
          const records = [...(byDay.get(day) ?? []), ...(dateOnlyByDay.get(day) ?? [])]
          const hasPlan = records.some(({ mission }) => mission.serverRecordKind === 'PLAN')
          const hasTask = records.some(record => record.hasTask)
          const label = [fullDate.format(day), hasPlan && 'Có kế hoạch bay', hasTask && 'Có nhiệm vụ bay'].filter(Boolean).join(' · ')
          return (
            <button
              key={day}
              type="button"
              aria-label={label}
              aria-pressed={day === anchor}
              aria-current={day === today ? 'date' : undefined}
              onClick={() => onAnchorChange(day)}
              className={`relative grid size-6 place-items-center rounded-lg pb-1 text-[11px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                day === anchor
                  ? '[background:var(--cta-bg)] text-[var(--cta-fg)] font-semibold'
                  : day === today
                    ? 'bg-[var(--accent-subtle)] font-bold text-[var(--accent-ink)] ring-1 ring-[var(--accent-border)]'
                    : new Date(day).getUTCMonth() === month
                      ? 'text-[var(--foreground)] hover:bg-[var(--hover-bg)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--hover-bg)]'
              }`}
            >
              {new Date(day).getUTCDate()}
              {(hasPlan || hasTask) && (
                <span aria-hidden="true" className="absolute inset-x-0 bottom-0.5 flex justify-center gap-0.5">
                  {hasPlan && <span className="size-1 rounded-full bg-[var(--accent)]" />}
                  {hasTask && <span className={`size-1 rounded-full bg-[var(--info)] ${day === anchor ? 'ring-1 ring-[var(--cta-fg)]' : ''}`} />}
                </span>
              )}
            </button>
          )
        })}
      </div>
      <p className="mt-2.5 border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-muted)]">Giờ Việt Nam (UTC+07:00)</p>
    </>
  )

  return (
    <div data-testid="survey-calendar" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="rg-btn" onClick={() => onAnchorChange(today)}>Hôm nay</button>
          <button type="button" className="rg-btn" aria-label="Khoảng trước" onClick={() => onAnchorChange(moveCalendar(anchor, view, -1))}>‹</button>
          <button type="button" className="rg-btn" aria-label="Khoảng sau" onClick={() => onAnchorChange(moveCalendar(anchor, view, 1))}>›</button>
          <div className="xl:hidden">
            <Popover>
              <PopoverTrigger
                type="button"
                data-testid="survey-calendar-date-popover-trigger"
                aria-label="Chọn ngày trên lịch tháng"
                className="rg-btn inline-flex items-center gap-1.5"
              >
                <Calendar className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="capitalize">{monthDate.format(anchor)}</span>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-[15rem] p-2.5">
                {renderMiniCalendar()}
              </PopoverContent>
            </Popover>
          </div>
        </div>
        <h2 aria-live="polite" className="text-sm font-bold text-[var(--foreground)]">{title}</h2>
      </div>

      <div className="grid min-w-0 gap-3 xl:grid-cols-[11.5rem_minmax(0,1fr)]">
        <aside className="hidden min-w-0 self-start rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5 xl:block">
          {renderMiniCalendar()}
        </aside>

        {view === 'MONTH' ? (
          <div className="min-w-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]">
            <div className="grid min-w-0 grid-cols-1 gap-px bg-[var(--border)] sm:grid-cols-2 lg:grid-cols-7">
              {days.map(day => (
                <section
                  key={day}
                  className={`min-h-24 min-w-0 space-y-1 p-1.5 ${new Date(day).getUTCMonth() !== month ? 'bg-[var(--surface-subtle)]' : 'bg-[var(--surface-raised)]'}`}
                >
                  <h3
                    title={dayLabel(day)}
                    className={`truncate rounded px-1 text-[11px] font-bold ${day === today ? 'bg-[var(--accent-subtle)] text-[var(--accent-ink)]' : 'text-[var(--text-secondary)]'}`}
                  >
                    {weekdayName(day)} · {shortDate.format(day)}
                  </h3>
                  {layoutDay(byDay.get(day) ?? []).map(({ mission, start, end }) => (
                    <button
                      key={`${missionKey(mission)}:${start}:${end}`}
                      type="button"
                      onClick={() => onOpen(mission)}
                      className={`${buttonClass(mission)} space-y-0.5`}
                      title={eventLabel(mission, start, end)}
                    >
                      <span className={`block truncate text-[11px] font-semibold tabular-nums ${kindTextClass(mission)}`}>
                        {clockLabel(start)} · {missionKind(mission)}
                      </span>
                      {effectiveShowProjectName && (
                        <span className="block truncate text-[11px] font-medium text-[var(--foreground)]">{primaryName(mission)}</span>
                      )}
                      {(taskCount(mission) || statusText(mission)) && (
                        <span className="block truncate text-[10px] text-[var(--text-secondary)]">
                          {[taskCount(mission), statusText(mission)].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </button>
                  ))}
                  {(dateOnlyByDay.get(day) ?? []).map(({ mission }) => recordWithoutSlot(mission, true))}
                </section>
              ))}
            </div>
          </div>
        ) : (
          <div
            data-testid="survey-calendar-week-grid"
            aria-label={view === 'DAY' ? 'Lịch theo ngày' : 'Lịch theo tuần'}
            className="min-w-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]"
          >
            <div
              className={`grid min-w-0 gap-px bg-[var(--border)] ${view === 'DAY' ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-7'}`}
            >
              {days.map(day => {
                const timedEntries = [...(byDay.get(day) ?? [])].sort((a, b) => a.start - b.start || a.end - b.end)
                const dateOnlyEntries = dateOnlyByDay.get(day) ?? []
                const hasItems = timedEntries.length > 0 || dateOnlyEntries.length > 0
                return (
                  <section
                    key={day}
                    data-testid="survey-calendar-day-column"
                    className="flex min-h-[5.5rem] min-w-0 flex-col bg-[var(--surface-raised)] lg:min-h-[8.5rem]"
                  >
                    <h3
                      title={dayLabel(day)}
                      aria-label={dayLabel(day)}
                      className={`border-b border-[var(--border)] px-1.5 py-2 text-center text-xs font-bold ${
                        day === today
                          ? 'bg-[var(--accent-subtle)] text-[var(--accent-ink)]'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {view === 'DAY' ? (
                        <span className="block truncate">{dayLabel(day)}</span>
                      ) : (
                        <>
                          <span className="block truncate">{weekdayName(day)}</span>
                          <span className="block truncate text-[11px] font-medium tabular-nums opacity-85">
                            {shortDate.format(day)}
                          </span>
                        </>
                      )}
                    </h3>
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-1.5">
                      {timedEntries.map(({ mission, start, end }) => {
                        const shortTasks = compactTaskCount(mission)
                        const shortStatus = compactStatusLabel(mission)
                        const shortPilot = pilotLabel(mission)
                        const secondaryLine = shortStatus || shortPilot || shortTasks
                        return (
                          <button
                            key={`${missionKey(mission)}:${start}:${end}`}
                            type="button"
                            onClick={() => onOpen(mission)}
                            title={eventLabel(mission, start, end)}
                            aria-label={eventLabel(mission, start, end)}
                            className={`${buttonClass(mission)} space-y-0.5`}
                          >
                            <span className={`block truncate text-[11px] font-semibold tabular-nums ${kindTextClass(mission)}`}>
                              {clockLabel(start)}–{clockLabel(end)}
                            </span>
                            <span className="block truncate text-xs font-semibold text-[var(--foreground)]">
                              {missionKind(mission)}
                            </span>
                            {effectiveShowProjectName && (
                              <span className="block truncate text-[11px] text-[var(--text-secondary)]">
                                {primaryName(mission)}
                              </span>
                            )}
                            {secondaryLine && (
                              <span className="block truncate text-[11px] text-[var(--text-secondary)]">
                                {secondaryLine}
                              </span>
                            )}
                          </button>
                        )
                      })}
                      {dateOnlyEntries.map(({ mission }) => recordWithoutSlot(mission, true))}
                      {!hasItems && (
                        <p className="py-3 text-center text-[11px] text-[var(--text-muted)]">
                          Không có lịch
                        </p>
                      )}
                    </div>
                  </section>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {undated.length > 0 && (
        <section className="min-w-0 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Hồ sơ chưa xác định lịch ({undated.length})</h3>
            <button type="button" className="rg-btn" onClick={onList}>Xem danh sách</button>
          </div>
          <div className="grid min-w-0 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {undated.map(mission => recordWithoutSlot(mission))}
          </div>
        </section>
      )}
    </div>
  )
}
