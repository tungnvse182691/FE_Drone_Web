import type { InfiniteData } from '@tanstack/react-query'
import type { ReportingAvailabilityDto, ReportingItemsPageDto, ReportingTimelinePageDto } from '../../../api/pm12'
import type { ReportItem, TimelineItem } from '../../../api/services/projectReportingService'

const coverage = ['AVAILABLE', 'PARTIAL', 'UNAVAILABLE']

function collectReportingPages<T, R>(
  data: InfiniteData<{ items?: T[] | null; nextCursor?: string | null; schemaVersion?: string | null; availability?: ReportingAvailabilityDto }>,
  mapRow: (row: T) => R,
  rowKey: (row: R) => string,
) {
  const rows = new Map<string, R>()
  const reasons = new Set<string>()
  let level = 0
  for (const page of data.pages) {
    const rank = coverage.indexOf(page.availability?.availability ?? '')
    const codes = page.availability?.reasonCodes
    if (page.schemaVersion !== 'anh02.reporting.v1' || !Array.isArray(page.items) || rank < 0 ||
        !Array.isArray(codes) || codes.some(code => typeof code !== 'string')) {
      throw new Error('Báo cáo trả sai cấu trúc hoặc thiếu trạng thái nguồn.')
    }
    level = Math.max(level, rank)
    codes.forEach(code => reasons.add(code))
    for (const entry of page.items) {
      const row = mapRow(entry)
      const key = rowKey(row)
      if (!rows.has(key)) rows.set(key, row)
    }
  }
  const next = data.pages.at(-1)?.nextCursor
  return {
    items: [...rows.values()],
    availability: { availability: coverage[level], reasonCodes: [...reasons] },
    repeatedCursor: !!next && data.pageParams.includes(next),
  }
}

export function timelineEventKey(row: TimelineItem) {
  return JSON.stringify([row.source.type, row.eventId])
}

export function timelineActorName(row: TimelineItem) {
  if (row.actorKind === 'SYSTEM') return 'Hệ thống'
  if (row.actorUnavailableReason === 'ACCOUNT_UNAVAILABLE') return 'Không xác định được tài khoản người thực hiện'
  if (row.actorUnavailableReason === 'ACTOR_NOT_RECORDED') return 'Chưa ghi nhận người thực hiện'
  if (row.actorKind === 'UNKNOWN') return 'Chưa xác định người thực hiện'
  return row.actorDisplay?.trim() || 'Chưa có tên người thực hiện'
}

export function collectTimeline(data: InfiniteData<ReportingTimelinePageDto>) {
  return collectReportingPages(data, (row): TimelineItem => {
    const { eventId, occurredAt, actorDisplay, action, summary, source, ...fields } = row
    if (!eventId || !occurredAt || !action || !source?.type || !source.id || !source.version) {
      throw new Error('Sự kiện thiếu mã, thời gian, hành động hoặc tham chiếu nguồn.')
    }
    return { ...fields, eventId, occurredAt, actorDisplay: actorDisplay ?? null, action, summary: summary ?? '',
      source: { type: source.type, id: source.id, version: source.version } }
  }, timelineEventKey)
}

export function collectReportItems(data: InfiniteData<ReportingItemsPageDto>, metric: string) {
  if (data.pages.some(page => page.metric !== metric)) throw new Error('Danh sách trả sai chỉ số báo cáo.')
  return collectReportingPages(data, (row): ReportItem => {
    const { id, type, version, ...fields } = row
    if (!id || !type || !version || fields.metric !== metric) throw new Error('Dòng báo cáo sai chỉ số hoặc thiếu tham chiếu.')
    return { ...fields, id, type, version, metric }
  }, row => row.id)
}
