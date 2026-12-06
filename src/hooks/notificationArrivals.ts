import type { NotificationDto } from '../api/services/notificationService'

interface ArrivalState {
  seen: Set<string>
  latest: number
  count: number
}

export function nextNotificationArrivals(previous: ArrivalState | undefined, items: NotificationDto[]): ArrivalState {
  const seen = new Set(previous?.seen)
  const watermark = previous?.latest ?? -Infinity
  const firstKnown = items.findIndex(item => seen.has(item.id))
  let latest = watermark
  let count = 0
  items.forEach((item, index) => {
    const time = Date.parse(item.occurredAt)
    if (previous && !item.read && !seen.has(item.id) &&
        (time > watermark || (time === watermark && firstKnown >= 0 && index < firstKnown))) count++
    if (Number.isFinite(time)) latest = Math.max(latest, time)
    seen.add(item.id)
  })
  return { seen, latest, count }
}
