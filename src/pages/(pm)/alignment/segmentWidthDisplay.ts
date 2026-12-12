import type { SegmentItem } from './types'
import type { WidthInterval } from './widthProfileEditorHelpers'

export function segmentWidthRanges(segment: SegmentItem, profile?: readonly WidthInterval[]) {
  if (!profile) {
    return !segment.isVariableWidth && Number.isFinite(segment.roadWidthM) && segment.roadWidthM > 0
      ? [{ from: segment.startKm * 1000, to: segment.endKm * 1000, width: segment.roadWidthM }]
      : []
  }
  return profile.flatMap(interval => {
    const from = Math.max(segment.fromOffsetMeters ?? NaN, interval.fromOffsetMeters)
    const to = Math.min(segment.toOffsetMeters ?? NaN, interval.toOffsetMeters)
    return to > from && Number.isFinite(interval.widthMeters) && interval.widthMeters > 0
      ? [{ from, to, width: interval.widthMeters }]
      : []
  }).sort((a, b) => a.from - b.from)
}
