import { useLayoutEffect, useMemo, useRef } from 'react'
import type { SurveyMissionItem } from '../../../api/services/surveyService'
import { surveyStatusLabel } from '../../../api/services/surveyPlanningService'
import { calendarDays, layoutDay, moveCalendar, startOfDay, surveyCalendarEntries, wallTime, type surveyPlanRelations, type SurveyCalendarView } from './surveyCalendarDates'

export type { SurveyCalendarView } from './surveyCalendarDates'

const hours = Array.from({ length: 24 }, (_, hour) => hour)
const hourHeight = 52
const fullDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' })
const monthDate = new Intl.DateTimeFormat('vi-VN', { timeZone: 'UTC', month: 'long', year: 'numeric' })
const weekday = new Intl.DateTimeFormat('vi-VN', { timeZone: 'UTC', weekday: 'short' })
const dayLabel = (day: number) => `${weekday.format(day)} ${fullDate.format(day)}`

const clockLabel = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`
const missionKey = (mission: SurveyMissionItem) => `${mission.project_id}:${mission.serverRecordKind}:${mission.id}`
const missionKind = (mission: SurveyMissionItem) => mission.serverRecordKind === 'PLAN' ? 'Kế hoạch' : 'Nhiệm vụ'

interface SurveyCalendarProps {
  missions: SurveyMissionItem[]
  relations: ReturnType<typeof surveyPlanRelations>
  view: SurveyCalendarView
  selectedId?: string
  selectedKind?: string
  onOpen: (mission: SurveyMissionItem) => void
  onList: () => void
  anchor?: number
  onAnchorChange: (day: number) => void
}

export function SurveyCalendar({ missions, relations, view, selectedId, selectedKind, onOpen, onList, anchor: selectedDay, onAnchorChange }: SurveyCalendarProps) {
  const today = startOfDay(wallTime(Date.now()))
  const anchor = selectedDay ?? today
  const hoursScroller = useRef<HTMLDivElement>(null)
  const days = useMemo(() => calendarDays(anchor, view), [anchor, view])
  const month = new Date(anchor).getUTCMonth()
  const year = new Date(anchor).getUTCFullYear()
  const monthDays = useMemo(() => calendarDays(Date.UTC(year, month, 1), 'MONTH'), [year, month])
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
  const earliest = days.reduce((first, day) => (byDay.get(day) ?? []).reduce((min, slot) => Math.min(min, slot.start), first), 480)
  const hasDateOnly = days.some(day => dateOnlyByDay.has(day))

  useLayoutEffect(() => {
    if (hoursScroller.current) hoursScroller.current.scrollTop = Math.floor(earliest / 60) * hourHeight
  }, [days, earliest])

  const title = view === 'MONTH' ? monthDate.format(anchor) : view === 'DAY' ? fullDate.format(anchor)
    : `${fullDate.format(days[0])} – ${fullDate.format(days[6])}`
  const columns = `3.75rem repeat(${days.length}, minmax(6.25rem, 1fr))`
  const buttonClass = (mission: SurveyMissionItem) => {
    const selected = (mission.id === selectedId && mission.serverRecordKind === selectedKind) ||
      (selectedKind === 'TASK' && relations.tasksByPlan.get(mission)?.some(task => task.id === selectedId))
    return `w-full overflow-hidden rounded-md border-l-2 px-2 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)] ${selected ? 'border-[var(--accent-ink)] bg-[var(--active-bg)] text-[var(--foreground)] font-bold ring-1 ring-[var(--accent-border)]' : 'border-[var(--accent)] bg-[var(--accent-subtle)] text-[var(--accent-ink)] hover:bg-[var(--hover-bg)]'}`
  }
  const taskCount = (mission: SurveyMissionItem) => mission.serverRecordKind === 'PLAN'
    ? `${relations.tasksByPlan.get(mission)?.length ?? 0} nhiệm vụ` : null
  const eventLabel = (mission: SurveyMissionItem, start: number, end: number) =>
    [`${clockLabel(start)}–${clockLabel(end)}`, missionKind(mission), mission.title, taskCount(mission), mission.status_label || surveyStatusLabel(mission.serverStatus || '')].filter(Boolean).join(' · ')
  const recordWithoutSlot = (mission: SurveyMissionItem, showStatus = false) => {
    const recordLabel = [missionKind(mission), taskCount(mission), mission.code].filter(Boolean).join(' · ')
    return (
      <button key={missionKey(mission)} type="button" onClick={() => onOpen(mission)} className={`${buttonClass(mission)} py-1.5`} title={`${recordLabel} · ${mission.title}`}>
        <span className="block truncate text-[11px]">{recordLabel}</span>
        <span className="block truncate text-xs font-semibold">{mission.title}</span>
        {showStatus && <span className="block text-[11px]">Chưa đủ khung giờ</span>}
      </button>
    )
  }

  return (
    <div data-testid="survey-calendar" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button type="button" className="rg-btn" onClick={() => onAnchorChange(today)}>Hôm nay</button>
          <button type="button" className="rg-btn" aria-label="Khoảng trước" onClick={() => onAnchorChange(moveCalendar(anchor, view, -1))}>‹</button>
          <button type="button" className="rg-btn" aria-label="Khoảng sau" onClick={() => onAnchorChange(moveCalendar(anchor, view, 1))}>›</button>
        </div>
        <h2 aria-live="polite" className="text-sm font-bold text-[var(--foreground)]">{title}</h2>
      </div>
      <div className="grid min-w-0 gap-3 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <aside className="self-start rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
          <h3 className="mb-2 text-sm font-bold text-[var(--foreground)]">{monthDate.format(anchor)}</h3>
          <div className="grid grid-cols-7 place-items-center gap-y-1">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(label => <span key={label} className="text-[10px] font-bold text-[var(--text-muted)]">{label}</span>)}
            {monthDays.map(day => {
              const records = [...(byDay.get(day) ?? []), ...(dateOnlyByDay.get(day) ?? [])]
              const hasPlan = records.some(({ mission }) => mission.serverRecordKind === 'PLAN')
              const hasTask = records.some(record => record.hasTask)
              const label = [fullDate.format(day), hasPlan && 'Có kế hoạch bay', hasTask && 'Có nhiệm vụ bay'].filter(Boolean).join(' · ')
              return (
                <button
                  key={day} type="button" aria-label={label} aria-pressed={day === anchor}
                  aria-current={day === today ? 'date' : undefined} onClick={() => onAnchorChange(day)}
                  className={`relative grid size-6 place-items-center rounded-lg pb-1 text-[11px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${day === anchor ? '[background:var(--cta-bg)] text-[var(--cta-fg)] font-semibold' : day === today ? 'bg-[var(--accent-subtle)] font-bold text-[var(--accent-ink)] ring-1 ring-[var(--accent-border)]' : new Date(day).getUTCMonth() === month ? 'text-[var(--foreground)] hover:bg-[var(--hover-bg)]' : 'text-[var(--text-muted)] hover:bg-[var(--hover-bg)]'}`}
                >
                  {new Date(day).getUTCDate()}
                  {(hasPlan || hasTask) && <span aria-hidden="true" className="absolute inset-x-0 bottom-0.5 flex justify-center gap-0.5">
                    {hasPlan && <span className="size-1 rounded-full bg-[#F47C20]" />}
                    {hasTask && <span className={`size-1 rounded-full bg-[#A94109] ${day === anchor ? 'ring-1 ring-white' : ''}`} />}
                  </span>}
                </button>
              )
            })}
          </div>
          <p className="mt-3 border-t border-[var(--border-subtle)] pt-2 text-xs text-[var(--text-muted)]">Giờ Việt Nam (UTC+07:00)</p>
        </aside>
        {view === 'MONTH' ? (
          <div className="min-w-0 overflow-auto rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]">
            <div className="grid min-w-[40rem] grid-cols-7 gap-px bg-[var(--border)]">
              {days.map(day => (
                <section key={day} className={`min-h-28 space-y-1 p-2 ${new Date(day).getUTCMonth() !== month ? 'bg-[var(--surface-subtle)]' : 'bg-[var(--surface-raised)]'}`}>
                  <h3 className={`rounded px-1 text-xs font-bold ${day === today ? 'bg-[var(--accent-subtle)] text-[var(--accent-ink)]' : 'text-[var(--text-secondary)]'}`}>{dayLabel(day)}</h3>
                  {layoutDay(byDay.get(day) ?? []).map(({ mission, start, end }) => (
                    <button key={missionKey(mission)} type="button" onClick={() => onOpen(mission)} className={`${buttonClass(mission)} py-1.5`} title={eventLabel(mission, start, end)}>
                      <span className="block text-[11px]">{clockLabel(start)} · {missionKind(mission)}</span>
                      <span className="block truncate text-xs font-semibold">{mission.title}</span>
                      {taskCount(mission) && <span className="block text-[11px]">{taskCount(mission)}</span>}
                    </button>
                  ))}
                  {(dateOnlyByDay.get(day) ?? []).map(({ mission }) => recordWithoutSlot(mission, true))}
                </section>
              ))}
            </div>
          </div>
        ) : (
          <div ref={hoursScroller} tabIndex={0} aria-label="Lịch theo giờ" className="max-h-[62vh] min-w-0 overflow-auto rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]">
            <div className="grid" style={{ gridTemplateColumns: columns }}>
              <div className="sticky top-0 z-10 col-span-full grid grid-cols-subgrid bg-[var(--surface-subtle)]">
                <div className="border-b border-[var(--border)] bg-[var(--surface-subtle)] p-2 text-center text-xs font-semibold text-[var(--text-muted)]">Giờ</div>
                {days.map(day => (
                  <h3 key={day} className={`border-b border-l border-[var(--border)] p-2 text-center text-xs font-bold ${day === today ? 'bg-[var(--accent-subtle)] text-[var(--accent-ink)]' : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]'}`}>{dayLabel(day)}</h3>
                ))}
                {hasDateOnly && <>
                  <div className="border-b border-[var(--border)] bg-[var(--surface-subtle)] p-1.5 text-center text-[11px] font-semibold leading-tight text-[var(--text-muted)]">Chưa đủ khung giờ</div>
                  {days.map(day => (
                    <div key={day} className="max-h-32 min-w-0 space-y-1 overflow-y-auto border-b border-l border-[var(--border)] bg-[var(--surface-raised)] p-1">
                      {(dateOnlyByDay.get(day) ?? []).map(({ mission }) => recordWithoutSlot(mission))}
                    </div>
                  ))}
                </>}
              </div>
              <div className="bg-[var(--surface-subtle)]">
                {hours.map(hour => <div key={hour} style={{ height: hourHeight }} className="border-b border-[var(--border-subtle)] pt-1 text-center text-[11px] tabular-nums text-[var(--text-muted)]">{clockLabel(hour * 60)}</div>)}
              </div>
              {days.map(day => (
                <div key={day} className="relative border-l border-[var(--border)] bg-[var(--surface-raised)]">
                  {hours.map(hour => <div key={hour} style={{ height: hourHeight }} className="border-b border-[var(--border-subtle)]" aria-hidden="true" />)}
                  {layoutDay(byDay.get(day) ?? []).map(({ mission, start, end, lane, laneCount }) => (
                    <button
                      key={missionKey(mission)} type="button" onClick={() => onOpen(mission)}
                      title={eventLabel(mission, start, end)} aria-label={eventLabel(mission, start, end)}
                      className={`${buttonClass(mission)} absolute`}
                      style={{ top: start * hourHeight / 60, height: Math.max(1, (end - start) * hourHeight / 60), left: `calc(${100 * lane / laneCount}% + 1px)`, width: `calc(${100 / laneCount}% - 2px)` }}
                    >
                      <span className="block truncate text-[11px] tabular-nums">{clockLabel(start)}–{clockLabel(end)} · {missionKind(mission)}</span>
                      <span className="block truncate text-xs font-semibold">{mission.title}</span>
                      <span className="block truncate text-[11px]">{[taskCount(mission), mission.status_label || surveyStatusLabel(mission.serverStatus || '')].filter(Boolean).join(' · ')}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      {undated.length > 0 && <section className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Hồ sơ chưa xác định lịch ({undated.length})</h3>
          <button type="button" className="rg-btn" onClick={onList}>Xem danh sách</button>
        </div>
        <div className="grid max-h-40 gap-1.5 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
          {undated.map(mission => recordWithoutSlot(mission))}
        </div>
      </section>}
    </div>
  )
}
