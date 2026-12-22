import type { RoadCoverageReadFact } from './fastTrackService'
import type { RepairItem } from './repairWorkflowService'

export type CoverageScope = RoadCoverageReadFact['scopes'][number]
export type CoverageHistory = RoadCoverageReadFact['history'][number]
export type ScopeModeTag = 'FAST_TRACK' | 'SHARED_UNASSIGNED' | 'NORMAL_CONFIRMED' | 'NORMAL_ONLY' | 'UNKNOWN'

export interface ClassifiedCoverageScope {
  scope: CoverageScope
  modeTag: ScopeModeTag
  visibleInFastTrack: boolean
  labelTag: string
}

const isFastTrackMode = (mode?: string | null) => {
  const m = (mode || '').toUpperCase().replace(/[^A-Z]/g, '')
  return m === 'FASTTRACK' || m === 'CONDITIONALFT'
}

const isNormalMode = (mode?: string | null) => (mode || '').toUpperCase() === 'NORMAL'

function hasHistoricalConfirmation(scope: CoverageScope, history: CoverageHistory[]): boolean {
  return history.some(
    (h) =>
      h.roadSectionId === scope.roadSectionId &&
      h.locationVersion === scope.locationVersion &&
      h.from <= scope.from &&
      h.to >= scope.to &&
      h.offsetFrom <= scope.offsetFrom &&
      h.offsetTo >= scope.offsetTo,
  )
}

/**
 * Phân loại phạm vi nghĩa vụ từ `GET /projects/{projectId}/road-coverage` bằng cách đối chiếu
 * `scope.obligationId` với `RepairItem.obligationId` (từ `repairWorkflowService.packages/items`).
 *
 * Nguyên tắc an toàn (fail-safe):
 * - Nếu đọc danh sách RepairItem thất bại (`itemsReadFailed = true` hoặc `items = null`), GIỮ TOÀN BỘ phạm vi (không mặc định là Normal).
 * - Nghĩa vụ chưa có RepairItem (`matching.length === 0`) → GIỮ (nghĩa vụ dùng chung / chưa gán hạng mục).
 * - Nghĩa vụ có ít nhất 1 hạng mục FastTrack → GIỮ và ưu tiên hiển thị.
 * - Nghĩa vụ chỉ có hạng mục Normal nhưng ĐÃ từng được xác nhận độ phủ trong history → GIỮ để bảo toàn lịch sử phê duyệt.
 * - Nghĩa vụ đã xác minh CHỈ phục vụ Normal (và chưa từng xác nhận độ phủ) → ẩn khỏi dropdown phê duyệt độ phủ Fast Track mặc định.
 * - Tuyệt đối không lọc theo lý trình, tên, UUID hardcode hay checklistVersion; không thay đổi readFact/scopeHash/ETag/version.
 */
export function classifyCoverageScopes(
  scopes: CoverageScope[],
  history: CoverageHistory[],
  items: Pick<RepairItem, 'obligationId' | 'mode'>[] | null,
  itemsReadFailed = false,
): {
  entries: ClassifiedCoverageScope[]
  visibleScopes: CoverageScope[]
  scopeModeLabels: Record<string, string>
} {
  if (itemsReadFailed || items === null) {
    const entries: ClassifiedCoverageScope[] = scopes.map((scope) => ({
      scope,
      modeTag: 'UNKNOWN',
      visibleInFastTrack: true,
      labelTag: '',
    }))
    return { entries, visibleScopes: scopes, scopeModeLabels: {} }
  }

  const entries: ClassifiedCoverageScope[] = scopes.map((scope) => {
    const matching = items.filter((it) => it.obligationId === scope.obligationId)
    const hasFT = matching.some((it) => isFastTrackMode(it.mode))
    const hasNormal = matching.some((it) => isNormalMode(it.mode))

    if (hasFT) {
      return { scope, modeTag: 'FAST_TRACK', visibleInFastTrack: true, labelTag: 'Xử lý nhanh' }
    }
    if (matching.length === 0) {
      return { scope, modeTag: 'SHARED_UNASSIGNED', visibleInFastTrack: true, labelTag: 'Nghĩa vụ chưa gán hạng mục' }
    }
    if (hasNormal && hasHistoricalConfirmation(scope, history)) {
      return { scope, modeTag: 'NORMAL_CONFIRMED', visibleInFastTrack: true, labelTag: 'Đã xác nhận trước đó' }
    }
    if (hasNormal) {
      return { scope, modeTag: 'NORMAL_ONLY', visibleInFastTrack: false, labelTag: 'Sửa chữa thông thường' }
    }
    // Bất kỳ mode chưa biết nào khác -> fail-safe giữ nguyên
    return { scope, modeTag: 'UNKNOWN', visibleInFastTrack: true, labelTag: '' }
  })

  // Ưu tiên Fast Track lên đầu, sau đó tới nghĩa vụ chưa gán hạng mục, sau đó tới đã xác nhận trước đó
  const priority: Record<ScopeModeTag, number> = {
    FAST_TRACK: 0,
    SHARED_UNASSIGNED: 1,
    NORMAL_CONFIRMED: 2,
    UNKNOWN: 3,
    NORMAL_ONLY: 4,
  }
  const visibleEntries = entries
    .filter((e) => e.visibleInFastTrack)
    .sort((a, b) => priority[a.modeTag] - priority[b.modeTag])

  const scopeModeLabels: Record<string, string> = {}
  for (const e of visibleEntries) {
    if (e.labelTag) scopeModeLabels[e.scope.obligationId] = e.labelTag
  }

  return {
    entries,
    visibleScopes: visibleEntries.map((e) => e.scope),
    scopeModeLabels,
  }
}
