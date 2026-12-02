import { surveyService } from '../../../api/services/surveyService'
import type { ReviewDetectionScope, ReviewVideoWork, SurveyMissionItem } from '../../../api/services/surveyService'
import type { AIDetectionItem } from './types'

export interface ProgressiveReviewState {
  items: AIDetectionItem[]
  selectedId: string
  selectedItem?: AIDetectionItem
  videoSourceItem: AIDetectionItem | null
  initialLoading: boolean
  loadingNextBatch: boolean
  listComplete: boolean
  error: string
  videoError: string
  selectionError: string
  candidateLoadingId: string
}

const errorText = (error: unknown) => {
  const e = error as { response?: { status?: number; data?: { code?: string; detail?: string }; headers?: Record<string, string> }; message?: string }
  return [e.response?.status && `HTTP ${e.response.status}`, e.response?.data?.code,
    e.response?.data?.detail || e.message || 'Không đọc được dữ liệu AI.',
    e.response?.headers?.['x-correlation-id']].filter(Boolean).join(' · ')
}

function waitForBufferGrace(signal: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    if (signal.aborted) { resolve(); return }
    const finish = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', finish)
      resolve()
    }
    const timer = setTimeout(finish, 2000)
    signal.addEventListener('abort', finish, { once: true })
  })
}

/** One cancellable review scope; background pages never own selection or native player state. */
export function startMissionDetectionReview(mission: SurveyMissionItem, scope: ReviewDetectionScope,
  signal: AbortSignal, onChange: (state: ProgressiveReviewState) => void, wantedId = '', waitForBackground = waitForBufferGrace) {
  let work: ReviewVideoWork | undefined
  let offset = 0, pageBusy = false, blocked = false, selectedId = wantedId
  let listComplete = false, pageError = '', videoError = '', selectionError = '', videoSourceItem: AIDetectionItem | null = null
  const order: string[] = [], listIds = new Set<string>(), rows = new Map<string, AIDetectionItem>()
  const pending = new Map<string, Promise<void>>(), visible = new Set<string>()
  let visibleBusy = false, initialLoading = true
  let publishing = false
  let waitingForBuffer = false
  const live = () => !signal.aborted
  const publish = () => {
    if (publishing || !live()) return
    publishing = true
    queueMicrotask(() => {
      publishing = false
      if (!live()) return
      const selectedItem = rows.get(selectedId)
      onChange({ items: order.map(id => rows.get(id)!), selectedId, selectedItem, videoSourceItem,
        initialLoading, loadingNextBatch: pageBusy && !initialLoading, listComplete,
        error: pageError, videoError, selectionError,
        candidateLoadingId: pending.has(selectedId) ? selectedId : '' })
    })
  }
  const hydrate = (id: string, retry = false): Promise<void> => {
    if (!live() || !work || !id) return Promise.resolve()
    const current = rows.get(id)
    if (!retry && (current?.detailState === 'ready' || current?.detailState === 'error')) return Promise.resolve()
    const inflight = pending.get(id)
    if (inflight) return inflight
    if (current) rows.set(id, { ...current, detailState: 'loading' })
    const request = surveyService.getReviewCandidate(mission, scope, work, id, signal)
      .then(item => {
        if (!live()) return
        rows.set(id, item)
        if (selectedId === id) selectionError = ''
      }).catch(error => {
        if (!live()) return
        const item = rows.get(id)
        if (item) rows.set(id, { ...item, status: 'UNKNOWN', stateUnknown: true, detailState: 'error', stateError: errorText(error) })
        if (id === selectedId) selectionError = errorText(error)
      }).finally(() => { pending.delete(id); publish() })
    pending.set(id, request)
    publish()
    return request
  }
  const pumpVisible = async () => {
    if (!work || visibleBusy || blocked || !live()) return
    visibleBusy = true
    try {
      while (visible.size && !blocked && live()) {
        const id = visible.values().next().value as string
        visible.delete(id)
        await hydrate(id)
      }
    } finally { visibleBusy = false }
  }
  const readPages = async (onePageDuringBuffering = false) => {
    if (!work || pageBusy || listComplete || pageError || !live()) return
    if (blocked && !initialLoading && !onePageDuringBuffering) {
      if (!waitingForBuffer) {
        waitingForBuffer = true
        void waitForBackground(signal).then(() => {
          waitingForBuffer = false
          // Let video recover first. Under sustained buffering allow one lightweight page per grace period.
          void readPages(true)
        })
      }
      return
    }
    pageBusy = true
    publish()
    try {
      do {
        const page = await surveyService.getReviewDetectionPage(mission, scope, work, offset, signal)
        if (!live()) return
        let added = 0
        for (const item of page.items) {
          if (listIds.has(item.id)) continue
          listIds.add(item.id); order.push(item.id); added++
          // A selected deep link can already have verified facts; keep them.
          if (!rows.has(item.id)) rows.set(item.id, item)
        }
        if (page.hasMore && !added) throw new Error('Phân trang AI không tiến triển: toàn bộ ID bị trùng.')
        offset += 10
        listComplete = !page.hasMore
        initialLoading = false
        if (!selectedId && order.length) selectedId = order[0]
        publish()
        if (selectedId) void hydrate(selectedId)
        if (listComplete && selectedId && !listIds.has(selectedId) && !rows.has(selectedId)) {
          selectionError = 'Không tìm thấy phát hiện AI trong bản nộp đang xem.'
          publish()
        }
        // Yield one paint; page one must be visible before subsequent work is scheduled.
        await new Promise<void>(resolve => setTimeout(resolve, 0))
      } while (!listComplete && !blocked && live())
    } catch (error) {
      if (live()) { pageError = errorText(error); initialLoading = false }
    } finally {
      pageBusy = false
      publish()
      if (blocked) void readPages()
    }
  }
  const initialize = async () => {
    initialLoading = true; pageError = ''; publish()
    try {
      work = await surveyService.getReviewWork(mission, scope, signal)
      if (!live()) return
      // Independently verified file metadata and first page both start immediately.
      void surveyService.getReviewVideoSource(mission, scope, work, signal)
        .then(item => { if (live()) videoSourceItem = item })
        .catch(error => { if (live()) videoError = errorText(error) })
        .finally(publish)
      if (selectedId) void hydrate(selectedId)
      void readPages()
      void pumpVisible()
    } catch (error) {
      if (live()) { pageError = errorText(error); initialLoading = false; publish() }
    }
  }
  void initialize()
  return {
    select(id: string) {
      if (!live() || !id) return
      selectedId = id; selectionError = ''; publish(); void hydrate(id)
    },
    visible(id: string) {
      if (!rows.has(id) || rows.get(id)?.detailState !== 'unloaded') return
      visible.add(id); void pumpVisible()
    },
    retryCandidate(id: string) { return hydrate(id, true) },
    replace(item: AIDetectionItem) {
      if (!live() || !rows.has(item.id)) return
      rows.set(item.id, { ...item, detailState: item.stateUnknown ? 'error' : 'ready', status: item.stateUnknown || item.decisionRestricted ? 'UNKNOWN' : item.status })
      publish()
    },
    retryPage() {
      if (!live() || pageBusy) return
      pageError = ''; if (work) void readPages(); else void initialize()
    },
    retryVideo() {
      if (!live() || !work) return
      videoError = ''
      void surveyService.getReviewVideoSource(mission, scope, work, signal)
        .then(item => { if (live()) videoSourceItem = item })
        .catch(error => { if (live()) videoError = errorText(error) }).finally(publish)
    },
    setBuffering(value: boolean) {
      blocked = value
      if (!blocked) { void readPages(); void pumpVisible() }
    },
  }
}
