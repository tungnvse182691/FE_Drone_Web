import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { SurveyMissionItem } from '../../../api/services/surveyService'
import { surveyStatusLabel } from '../../../api/services/surveyPlanningService'
import { calendarDays, DAY_MS, layoutDay, moveCalendar, splitScheduledWindow, startOfDay, wallTime, type SurveyCalendarView } from './surveyCalendarDates'

export type { SurveyCalendarView } from './surveyCalendarDates'

const hours = Array.from({ length: 24 }, (_, hour) => hour)
const hourHeight = 52
const fullDate = new Intl.DateTimeFormat('vi-VN', { timeZone: 'UTC', dateStyle: 'short' })
const monthDate = new Intl.DateTimeFormat('vi-VN', { timeZone: 'UTC', month: 'long', year: 'numeric' })
const dayDate = new Intl.DateTimeFormat('vi-VN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'numeric' })

const clockLabel = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`
const missionKey = (mission: SurveyMissionItem) => `${mission.project_id}:${mission.serverRecordKind}:${mission.id}`
const missionKind = (mission: SurveyMissionItem) => mission.serverRecordKind === 'PLAN' ? 'Kế hoạch' : 'Nhiệm vụ'

interface SurveyCalendarProps {
  missions: SurveyMissionItem[]
  view: SurveyCalendarView
  selectedId?: string
  selectedKind?: string
  onOpen: (mission: SurveyMissionItem) => void
  onList: () => void
}

export function SurveyCalendar({ missions, view, selectedId, selectedKind, onOpen, onList }: SurveyCalendarProps) {
  const today = startOfDay(wallTime(Date.now()))
  const [anchor, setAnchor] = useState(today)
  const hoursScroller = useRef<HTMLDivElement>(null)
  const days = useMemo(() => calendarDays(anchor, view), [anchor, view])
  const month = new Date(anchor).getUTCMonth()
  const monthDays = calendarDays(anchor, 'MONTH')
  const { byDay, incomplete, earliest } = useMemo(() => {
    const byDay = new Map<number, { mission: SurveyMissionItem; start: number; end: number }[]>()
    let incomplete = 0
    let earliest = 1440
    for (const mission of missions) {
      const start = Date.parse(mission.plannedStartAt ?? '')
      const end = Date.parse(mission.plannedEndAt ?? '')
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
        incomplete++
        continue
      }
      for (const { day, start, end } of splitScheduledWindow(mission.plannedStartAt, mission.plannedEndAt, days)) {
        const slots = byDay.get(day) ?? []
        slots.push({ mission, start, end })
        byDay.set(day, slots)
        earliest = Math.min(earliest, start)
      }
    }
    return { byDay, incomplete, earliest }
  }, [missions, days])

  useLayoutEffect(() => {
    if (hoursScroller.current) hoursScroller.current.scrollTop = Math.floor(Math.min(480, earliest) / 60) * hourHeight
  }, [days, earliest])

  const title = view === 'MONTH' ? monthDate.format(anchor) : view === 'DAY' ? fullDate.format(anchor)
    : `${fullDate.format(days[0])} – ${fullDate.format(days[6])}`
  const columns = `3.75rem repeat(${days.length}, minmax(6.25rem, 1fr))`
  const buttonClass = (mission: SurveyMissionItem) => {
    const selected = mission.id === selectedId && mission.serverRecordKind === selectedKind
    return `w-full overflow-hidden rounded-md border-l-2 px-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#A94109] ${selected ? 'border-[#A94109] bg-[#F6D5BA] text-[#763006]' : 'border-[#F47C20] bg-[#FEE9D5] text-[#9B3D0A] hover:bg-[#F6D5BA]'}`
  }
  const eventLabel = (mission: SurveyMissionItem, start: number, end: number) =>
    `${clockLabel(start)}–${clockLabel(end)} · ${missionKind(mission)} · ${mission.title} · ${mission.status_label || surveyStatusLabel(mission.serverStatus || '')}`

  return (
    <div data-testid="survey-calendar" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button type="button" className="rg-btn" onClick={() => setAnchor(today)}>Hôm nay</button>
          <button type="button" className="rg-btn" aria-label="Khoảng trước" onClick={() => setAnchor(clock => moveCalendar(clock, view, -1))}>‹</button>
          <button type="button" className="rg-btn" aria-label="Khoảng sau" onClick={() => setAnchor(clock => moveCalendar(clock, view, 1))}>›</button>
        </div>
        <h2 aria-live="polite" className="text-sm font-bold text-[#241D19]">{title}</h2>
      </div>
      <div className="grid min-w-0 gap-3 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <aside className="self-start rounded-xl border border-brand-border bg-[#FFFBF7] p-3">
          <h3 className="mb-2 text-sm font-bold text-[#241D19]">{monthDate.format(anchor)}</h3>
          <div className="grid grid-cols-7 place-items-center gap-y-1">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(label => <span key={label} className="text-[10px] font-bold text-[#645B55]">{label}</span>)}
            {monthDays.map(day => (
              <button
                key={day} type="button" aria-label={fullDate.format(day)} aria-pressed={day === anchor}
                aria-current={day === today ? 'date' : undefined} onClick={() => setAnchor(day)}
                className={`grid size-6 place-items-center rounded-lg text-[11px] focus-visible:outline focus-visible:outline-[#A94109] ${day === anchor ? 'bg-[#A94109] text-white' : day === today ? 'bg-[#FEE9D5] font-bold text-[#9B3D0A]' : new Date(day).getUTCMonth() === month ? 'text-[#241D19] hover:bg-[#FEE9D5]' : 'text-[#736A63] hover:bg-[#FEE9D5]'}`}
              >{new Date(day).getUTCDate()}</button>
            ))}
          </div>
          <p className="mt-3 border-t border-brand-border pt-2 text-xs text-[#645B55]">Giờ Việt Nam (UTC+07:00)</p>
        </aside>
        {view === 'MONTH' ? (
          <div className="min-w-0 overflow-auto rounded-xl border border-brand-border">
            <div className="grid min-w-[40rem] grid-cols-7 gap-px bg-brand-border">
              {days.map(day => (
                <section key={day} className={`min-h-28 space-y-1 bg-white p-2 ${new Date(day).getUTCMonth() !== month ? 'bg-[#FAF5F1]' : ''}`}>
                  <h3 className={`rounded px-1 text-xs font-bold ${day === today ? 'bg-[#FEE9D5] text-[#9B3D0A]' : 'text-[#645B55]'}`}>{dayDate.format(day)}</h3>
                  {layoutDay(byDay.get(day) ?? []).map(({ mission, start, end }) => (
                    <button key={missionKey(mission)} type="button" onClick={() => onOpen(mission)} className={`${buttonClass(mission)} py-1.5`} title={eventLabel(mission, start, end)}>
                      <span className="block text-[11px]">{clockLabel(start)} · {missionKind(mission)}</span>
                      <span className="block truncate text-xs font-semibold">{mission.title}</span>
                    </button>
                  ))}
                </section>
              ))}
            </div>
          </div>
        ) : (
          <div ref={hoursScroller} tabIndex={0} aria-label="Lịch theo giờ" className="max-h-[62vh] min-w-0 overflow-auto rounded-xl border border-brand-border focus-visible:outline focus-visible:outline-[#A94109]">
            <div className="grid" style={{ gridTemplateColumns: columns }}>
              <div className="sticky top-0 z-10 border-b border-brand-border bg-[#FFFBF7] p-2 text-center text-xs text-[#645B55]">Giờ</div>
              {days.map(day => (
                <h3 key={day} className={`sticky top-0 z-10 border-b border-l border-brand-border p-2 text-center text-xs font-bold ${day === today ? 'bg-[#FEE9D5] text-[#9B3D0A]' : 'bg-[#FFFBF7] text-[#645B55]'}`}>{dayDate.format(day)}</h3>
              ))}
              <div className="bg-[#FFFBF7]">
                {hours.map(hour => <div key={hour} style={{ height: hourHeight }} className="border-b border-brand-border pt-1 text-center text-[11px] tabular-nums text-[#645B55]">{clockLabel(hour * 60)}</div>)}
              </div>
              {days.map(day => (
                <div key={day} className="relative border-l border-brand-border bg-white">
                  {hours.map(hour => <div key={hour} style={{ height: hourHeight }} className="border-b border-brand-border" aria-hidden="true" />)}
                  {layoutDay(byDay.get(day) ?? []).map(({ mission, start, end, lane, laneCount }) => (
                    <button
                      key={missionKey(mission)} type="button" onClick={() => onOpen(mission)}
                      title={eventLabel(mission, start, end)} aria-label={eventLabel(mission, start, end)}
                      className={`${buttonClass(mission)} absolute`}
                      style={{ top: start * hourHeight / 60, height: Math.max(1, (end - start) * hourHeight / 60), left: `calc(${100 * lane / laneCount}% + 1px)`, width: `calc(${100 / laneCount}% - 2px)` }}
                    >
                      <span className="block truncate text-[11px] tabular-nums">{clockLabel(start)}–{clockLabel(end)} · {missionKind(mission)}</span>
                      <span className="block truncate text-xs font-semibold">{mission.title}</span>
                      <span className="block truncate text-[11px]">{mission.status_label || surveyStatusLabel(mission.serverStatus || '')}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      {incomplete > 0 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-border bg-[#FFFBF7] px-3 py-2 text-xs text-[#645B55]">
        <span>{incomplete} hồ sơ chưa đủ khung giờ</span>
        <button type="button" className="rg-btn" onClick={onList}>Xem danh sách</button>
      </div>}
    </div>
  )
}
