import { AiReviewAttemptChanged, surveyService } from '../../../api/services/surveyService'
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

const candidateConcurrency = 4

type ReviewListReads = Pick<typeof surveyService, 'getReviewWork' | 'getReviewDetectionPage'> & {
  getReviewCandidate?: typeof surveyService.getReviewCandidate
  concurrency?: number
}

/** One cancellable review scope; background pages never own selection or native player state. */
export function startMissionDetectionReview(mission: SurveyMissionItem, scope: ReviewDetectionScope,
  sessionSignal: AbortSignal, onChange: (state: ProgressiveReviewState) => void, wantedId = '', reads: ReviewListReads = surveyService) {
  const maxConcurrency = Math.max(2, reads.concurrency ?? candidateConcurrency)
  const readCandidate = (m: SurveyMissionItem, sc: ReviewDetectionScope, w: ReviewVideoWork, id: string, sig: AbortSignal) =>
    reads.getReviewCandidate ? reads.getReviewCandidate(m, sc, w, id, sig) : surveyService.getReviewCandidate(m, sc, w, id, sig)
  const attempt = new AbortController()
  const signal = attempt.signal
  if (sessionSignal.aborted) attempt.abort()
  else sessionSignal.addEventListener('abort', () => attempt.abort(), { once: true, signal })
  let work: ReviewVideoWork | undefined
  let offset = 0, pageBusy = false, blocked = false, selectedId = wantedId
  let listComplete = false, pageError = '', videoError = '', selectionError = '', videoSourceItem: AIDetectionItem | null = null
  const order: string[] = [], listIds = new Set<string>(), rows = new Map<string, AIDetectionItem>()
  const pending = new Map<string, Promise<void>>(), visible = new Set<string>()
  const failed = new Map<string, string>()
  let nextBackgroundIndex = 0, initialLoading = true
  let publishing = false
  let bgPublishTimer: ReturnType<typeof setTimeout> | null = null
  const live = () => !signal.aborted
  const emitNow = () => {
    if (bgPublishTimer !== null) {
      clearTimeout(bgPublishTimer)
      bgPublishTimer = null
    }
    if (!live()) return
    const selectedItem = rows.get(selectedId)
    onChange({ items: order.map(id => rows.get(id)!), selectedId, selectedItem, videoSourceItem,
      initialLoading, loadingNextBatch: pageBusy && !initialLoading, listComplete,
      error: pageError, videoError, selectionError,
      candidateLoadingId: pending.has(selectedId) ? selectedId : '' })
  }
  const publish = () => {
    if (publishing || !live()) return
    publishing = true
    queueMicrotask(() => {
      publishing = false
      emitNow()
    })
  }
  const publishBackground = () => {
    if (!live() || publishing || bgPublishTimer !== null) return
    bgPublishTimer = setTimeout(() => {
      bgPublishTimer = null
      emitNow()
    }, 60)
  }
  signal.addEventListener('abort', () => {
    if (bgPublishTimer !== null) {
      clearTimeout(bgPublishTimer)
      bgPublishTimer = null
    }
  }, { once: true })
  const hydrate = (id: string, retry = false): Promise<void> => {
    if (!live() || !work || !id) return Promise.resolve()
    const current = rows.get(id)
    if (!retry && (current?.detailState === 'ready' || current?.detailState === 'error' || failed.has(id))) return Promise.resolve()
    const inflight = pending.get(id)
    if (inflight) return inflight
    const loadingRow = current && { ...current, detailState: 'loading' as const }
    if (loadingRow) rows.set(id, loadingRow)
    const stillCurrent = () => {
      const row = rows.get(id)
      return live() && (loadingRow ? row === loadingRow : !row || row.detailState === 'unloaded')
    }
    const request = readCandidate(mission, scope, work, id, signal)
      .then(item => {
        if (!stillCurrent()) return
        rows.set(id, item)
        failed.delete(id)
        if (selectedId === id) selectionError = ''
      }).catch(error => {
        if (!stillCurrent()) return
        const message = errorText(error)
        failed.set(id, message)
        const item = rows.get(id)
        if (item) rows.set(id, { ...item, status: 'UNKNOWN', stateUnknown: true, detailState: 'error', stateError: message })
        if (id === selectedId) selectionError = message
      }).finally(() => {
        pending.delete(id)
        if (id === selectedId || pending.size === 0) publish()
        else publishBackground()
        pumpCandidates()
      })
    pending.set(id, request)
    if (id === selectedId) publish()
    else publishBackground()
    return request
  }
  const queueNeighbors = (id: string) => {
    const idx = order.indexOf(id)
    if (idx < 0) return
    for (const neighborIdx of [idx + 1, idx - 1, idx + 2, idx + 3, idx - 2]) {
      const nid = order[neighborIdx]
      if (!nid) continue
      const row = rows.get(nid)
      if (row && row.detailState === 'unloaded' && !failed.has(nid)) {
        visible.add(nid)
      }
    }
  }
  const pumpCandidates = () => {
    if (!work || !live()) return
    // Always prioritize the currently selected detection immediately without waiting behind background slots.
    if (selectedId) {
      void hydrate(selectedId)
      queueNeighbors(selectedId)
    }
    // Reserve bandwidth completely when video is actively playing/buffering; resume full concurrency when paused.
    const backgroundCap = blocked ? 0 : maxConcurrency - 1
    while (pending.size < backgroundCap) {
      const preferred = visible.values().next().value
      const id = preferred || order[nextBackgroundIndex++]
      if (!id) {
        nextBackgroundIndex = order.length
        break
      }
      visible.delete(id)
      void hydrate(id)
    }
  }
  const readPages = async () => {
    if (!work || pageBusy || listComplete || pageError || !live()) return
    pageBusy = true
    publish()
    try {
      do {
        const page = await reads.getReviewDetectionPage(mission, scope, work, offset, signal)
        if (!live()) return
        if (page.items.some(item => listIds.has(item.id))) {
          throw new Error('Phân trang AI có ID trùng với trang trước.')
        }
        for (const item of page.items) {
          listIds.add(item.id); order.push(item.id)
          // A selected deep link can already have verified facts; keep them.
          if (!rows.has(item.id)) {
            const message = failed.get(item.id)
            rows.set(item.id, message ? { ...item, detailState: 'error', stateError: message } : item)
          }
        }
        offset += page.items.length
        listComplete = !page.hasMore
        initialLoading = false
        if (!selectedId && order.length) selectedId = order[0]
        publish()
        pumpCandidates()
        if (listComplete && selectedId && !listIds.has(selectedId) && !rows.has(selectedId)) {
          selectionError = 'Không tìm thấy phát hiện AI trong bản nộp đang xem.'
          publish()
        }
        // Yield one paint; page one must be visible before subsequent work is scheduled.
        await new Promise<void>(resolve => setTimeout(resolve, 0))
      } while (!listComplete && live())
    } catch (error) {
      if (!live()) return
      pageError = errorText(error); initialLoading = false
      if (error instanceof AiReviewAttemptChanged) {
        attempt.abort()
        onChange({ items: [], selectedId: '', videoSourceItem: null, initialLoading: false,
          loadingNextBatch: false, listComplete: false, error: pageError, videoError: '', selectionError: '', candidateLoadingId: '' })
      }
    } finally {
      pageBusy = false
      publish()
    }
  }
  const initialize = async () => {
    initialLoading = true; pageError = ''; publish()
    try {
      work = await reads.getReviewWork(mission, scope, signal)
      if (!live()) return
      // Independently verified file metadata and first page both start immediately.
      void surveyService.getReviewVideoSource(mission, scope, work, signal)
        .then(item => { if (live()) videoSourceItem = item })
        .catch(error => { if (live()) videoError = errorText(error) })
        .finally(publish)
      pumpCandidates()
      void readPages()
    } catch (error) {
      if (live()) { pageError = errorText(error); initialLoading = false; publish() }
    }
  }
  void initialize()
  return {
    select(id: string) {
      if (!live() || !id) return
      selectedId = id; selectionError = failed.get(id) || ''; publish(); pumpCandidates()
    },
    visible(id: string) {
      if (!rows.has(id) || rows.get(id)?.detailState !== 'unloaded') return
      visible.add(id); pumpCandidates()
    },
    retryCandidate(id: string) {
      if (!live() || pending.has(id)) return
      if (pending.size < maxConcurrency) return hydrate(id, true)
      const row = rows.get(id)
      if (row) rows.set(id, { ...row, detailState: 'unloaded' })
      failed.delete(id)
      visible.add(id)
    },
    replace(item: AIDetectionItem) {
      if (!live() || !rows.has(item.id)) return
      failed.delete(item.id)
      rows.set(item.id, { ...item, detailState: item.stateUnknown ? 'error' : 'ready', status: item.stateUnknown || item.decisionRestricted ? 'UNKNOWN' : item.status })
      publish()
    },
    retryPage(restartReview: () => void) {
      if (sessionSignal.aborted) return
      if (attempt.signal.aborted) { restartReview(); return }
      if (pageBusy) return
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
      pumpCandidates()
    },
  }
}
