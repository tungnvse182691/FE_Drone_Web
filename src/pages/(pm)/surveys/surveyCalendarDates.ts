export type SurveyCalendarView = 'DAY' | 'WEEK' | 'MONTH'

export const DAY_MS = 86_400_000
const MINUTE_MS = 60_000
const vietnamTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23',
})

// Use UTC date arithmetic on the Vietnam local clock, independent of the browser zone.
export function wallTime(timestamp: number) {
  const parts = Object.fromEntries(vietnamTime.formatToParts(timestamp).map(({ type, value }) => [type, Number(value)]))
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, timestamp % 1000)
}

export const startOfDay = (clock: number) => Math.floor(clock / DAY_MS) * DAY_MS
const startOfWeek = (clock: number) => startOfDay(clock) - ((new Date(clock).getUTCDay() + 6) % 7) * DAY_MS

export function calendarDays(anchor: number, view: SurveyCalendarView) {
  if (view === 'DAY') return [startOfDay(anchor)]
  const date = new Date(anchor)
  const first = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)
  const last = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)
  const start = startOfWeek(view === 'WEEK' ? anchor : first)
  const end = startOfWeek(view === 'WEEK' ? anchor : last) + 7 * DAY_MS
  return Array.from({ length: (end - start) / DAY_MS }, (_, index) => start + index * DAY_MS)
}

export function moveCalendar(anchor: number, view: SurveyCalendarView, direction: number) {
  if (view === 'MONTH') {
    const date = new Date(anchor)
    return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + direction, 1)
  }
  return anchor + direction * (view === 'WEEK' ? 7 : 1) * DAY_MS
}

export function surveyCalendarPlacement(startValue?: string | null, endValue?: string | null, days?: readonly number[]) {
  const start = Date.parse(startValue ?? '')
  const end = Date.parse(endValue ?? '')
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    const knownTime = Number.isFinite(start) ? start : end
    return Number.isFinite(knownTime)
      ? { kind: 'DATE_ONLY', day: startOfDay(wallTime(knownTime)) } as const
      : { kind: 'UNDATED' } as const
  }
  const first = wallTime(start)
  const last = wallTime(end)
  const visibleDays = days ?? Array.from(
    { length: (startOfDay(last - 1) - startOfDay(first)) / DAY_MS + 1 },
    (_, index) => startOfDay(first) + index * DAY_MS,
  )
  const slots = visibleDays.flatMap(day => {
    const from = Math.max(day, first)
    const to = Math.min(day + DAY_MS, last)
    return from < to ? [{ day, start: (from - day) / MINUTE_MS, end: (to - day) / MINUTE_MS }] : []
  })
  return { kind: 'TIMED', slots } as const
}

export function layoutDay<T extends { start: number; end: number }>(slots: readonly T[]) {
  const result: (T & { lane: number; laneCount: number })[] = []
  let group: (T & { lane: number })[] = []
  let lanes: number[] = []
  let groupEnd = -1
  const flush = () => {
    result.push(...group.map(slot => ({ ...slot, laneCount: lanes.length })))
    group = []
    lanes = []
  }
  for (const slot of [...slots].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (slot.start >= groupEnd) {
      flush()
      groupEnd = -1
    }
    const openLane = lanes.findIndex(end => end <= slot.start)
    const lane = openLane < 0 ? lanes.length : openLane
    lanes[lane] = slot.end
    group.push({ ...slot, lane })
    groupEnd = Math.max(groupEnd, slot.end)
  }
  flush()
  return result
}
