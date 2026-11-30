import React, { useMemo, useState } from 'react'
import type { SurveyMissionItem as SurveyMission } from '../../../api/services'
import { surveyStatusLabel } from '../../../api/services/surveyPlanningService'

export type SurveyCalendarView = 'DAY' | 'WEEK' | 'MONTH'

interface SurveyCalendarProps {
  missions: SurveyMission[]
  view: SurveyCalendarView
  onOpen: (mission: SurveyMission) => void
}

function parseVietnameseDate(value: string): Date | null {
  const match = value.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,\s*(\d{1,2}):(\d{2}))?/)
  if (!match) return null
  const [, day, month, year, hour = '0', minute = '0'] = match
  return new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute))
}

function startOfDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate())
}

function startOfWeek(value: Date): Date {
  const day = value.getDay() || 7
  const result = startOfDay(value)
  result.setDate(result.getDate() - day + 1)
  return result
}

function sameDay(left: Date, right: Date): boolean {
  return left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth() && left.getDate() === right.getDate()
}

function displayDate(value: Date): string {
  return value.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export const SurveyCalendar: React.FC<SurveyCalendarProps> = ({ missions, view, onOpen }) => {
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()))
  const dated = useMemo(() => missions.map(mission => ({ mission, date: parseVietnameseDate(mission.flight_date) })), [missions])
  const undated = dated.filter(item => !item.date)
  const move = (amount: number) => {
    const next = new Date(anchor)
    next.setDate(next.getDate() + (view === 'MONTH' ? amount * 30 : view === 'WEEK' ? amount * 7 : amount))
    setAnchor(startOfDay(next))
  }
  const days = view === 'DAY'
    ? [anchor]
    : Array.from({ length: view === 'WEEK' ? 7 : 35 }, (_, index) => {
      const first = view === 'WEEK' ? startOfWeek(anchor) : new Date(anchor.getFullYear(), anchor.getMonth(), 1)
      first.setDate(first.getDate() + index)
      return first
    })
  const title = view === 'DAY'
    ? displayDate(anchor)
    : view === 'WEEK'
      ? `${displayDate(days[0])} – ${displayDate(days[6])}`
      : anchor.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' })

  return (
    <div className="space-y-3" data-testid="survey-calendar">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button type="button" className="rg-btn" onClick={() => setAnchor(startOfDay(new Date()))}>Hôm nay</button>
          <button type="button" className="rg-btn" aria-label="Khoảng trước" onClick={() => move(-1)}>‹</button>
          <button type="button" className="rg-btn" aria-label="Khoảng sau" onClick={() => move(1)}>›</button>
        </div>
        <h2 className="text-sm font-bold text-brand-dark">{title}</h2>
      </div>

      <div className={`grid ${view === 'DAY' ? 'grid-cols-1' : view === 'WEEK' ? 'grid-cols-7' : 'grid-cols-7'} gap-px rounded-xl border border-brand-border overflow-hidden bg-brand-border`}>
        {days.map((day, index) => {
          const entries = dated.filter(item => item.date && sameDay(item.date, day))
          const outsideMonth = view === 'MONTH' && day.getMonth() !== anchor.getMonth()
          return (
            <div key={`${day.toISOString()}-${index}`} className={`min-h-28 bg-white p-2 ${outsideMonth ? 'opacity-45' : ''}`}>
              <div className="text-[11px] font-semibold text-slate-500 mb-2">{day.toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit' })}</div>
              <div className="space-y-1.5">
                {entries.map(({ mission }) => (
                  <button key={`${mission.serverRecordKind}:${mission.id}`} type="button" onClick={() => onOpen(mission)} className="w-full text-left rounded-lg border-l-2 border-[#F47C20] bg-[#FEE9D5] px-2 py-1.5 hover:bg-[#FFF3E9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A94109]">
                    <span className="block truncate text-xs font-semibold text-[#9B3D0A]">{mission.title}</span>
                    <span className="block truncate text-[11px] text-[#645B55]">{mission.status_label || surveyStatusLabel(mission.serverStatus || '')}</span>
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      {undated.length > 0 && <div className="rg-empty"><span>Chưa có khung thời gian</span><span className="text-xs">{undated.length} hồ sơ vẫn được giữ trong danh sách</span></div>}
    </div>
  )
}
