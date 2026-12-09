import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('AI-UX-01: MissionTriageList traps sr-only absolute spans inside relative overflow-y-auto rail', async () => {
  const src = await readFile(new URL('../src/pages/(pm)/drone-review/MissionTriageList.tsx', import.meta.url), 'utf8')
  assert.match(src, /data-review-rail\s+className="relative\s+[^"]*overflow-y-auto/, '[data-review-rail] must be position: relative + overflow-y-auto')
  assert.match(src, /className="relative block w-full cursor-pointer/, 'detection row button must be position: relative to contain sr-only span')
})

test('AI-INIT-01: DroneMissionAIReview resets window scroll to top on survey/work/job/dataset navigation', async () => {
  const src = await readFile(new URL('../src/pages/(pm)/DroneMissionAIReview.tsx', import.meta.url), 'utf8')
  assert.ok(src.includes("window.scrollTo({ top: 0, behavior: 'auto' })"), 'DroneMissionAIReview must reset scrollY on navigation')
  assert.ok(src.includes('[id, workId, jobId, datasetId]'), 'scroll reset must trigger when survey/work/job/dataset changes')
})

test('AI-PERF-01: MissionViewport does not throttle candidate hydration while paused and progressiveDetectionReview batches background publishes', async () => {
  const vpSrc = await readFile(new URL('../src/pages/(pm)/drone-review/MissionViewport.tsx', import.meta.url), 'utf8')
  const progSrc = await readFile(new URL('../src/pages/(pm)/drone-review/progressiveDetectionReview.ts', import.meta.url), 'utf8')
  assert.ok(vpSrc.includes('const activeMediaDemand = !element.paused || element.seeking'), 'buffering signal must only trigger when playing or seeking')
  assert.ok(vpSrc.includes('reportBuffer(false)'), 'paused video mount must not initialize blocked=true')
  assert.ok(progSrc.includes('publishBackground'), 'progressiveDetectionReview must coalesce non-selected background updates')
})

test('OFFLINE-UX-01: OfflineCoordination separates PageHeader and project RgSelect controls bar without legacy tabs', async () => {
  const src = await readFile(new URL('../src/pages/(pm)/OfflineCoordination.tsx', import.meta.url), 'utf8')
  assert.ok(src.includes('data-testid="offline-controls-bar"'), 'OfflineCoordination must render dedicated controls bar below PageHeader')
  assert.ok(!src.includes('OfflineSyncResults'), 'OfflineCoordination must not render UUID sync lookup')
  assert.ok(!src.includes('showLegacy42A'), 'OfflineCoordination must not render legacy 42A handover tabs')
  assert.ok(src.includes('<RgSelect'), 'OfflineCoordination must use bounded shared RgSelect instead of wide native select in PageHeader')
  assert.ok(!src.includes('<select'), 'OfflineCoordination must not keep wide native select inside PageHeader actions')
})

test('MEDIA-PERF-01: DetectionFrame maintains bounded auth-isolated pre-decoded Object URL cache', async () => {
  const src = await readFile(new URL('../src/pages/(pm)/drone-review/DetectionFrame.tsx', import.meta.url), 'utf8')
  assert.ok(src.includes('MAX_FRAME_URL_CACHE = 48'), 'Object URL cache must be bounded')
  assert.ok(src.includes('getOrCreateDecodedFrameUrl'), 'DetectionFrame must expose synchronous Object URL cache helper')
  assert.ok(src.includes('preImg.decode'), 'Prefetched frames must trigger asynchronous Image.decode()')
  assert.ok(src.includes('evictAllFrameUrls'), 'Object URLs must be revoked on authEpoch change')
})

test('MEDIA-PERF-02: MissionViewport defers paused seek to prevent seek storm and shows loading state instead of error flash', async () => {
  const src = await readFile(new URL('../src/pages/(pm)/drone-review/MissionViewport.tsx', import.meta.url), 'utf8')
  assert.ok(src.includes('pendingDeferredSeekMs'), 'MissionViewport must track deferred paused seek for Play flush')
  assert.ok(src.includes('preload="auto"'), 'MissionViewport must keep preload="auto" for fast Play startup')
  assert.ok(src.includes('frame.isLoading') && src.includes('Đang tải khung hình phát hiện'), 'Loading frames must not flash image_not_supported')
})

test('MEDIA-PERF-03: Media-aware scheduler pauses neighbor prefetch during playback and yields background candidate slots when buffering', async () => {
  const viewerSrc = await readFile(new URL('../src/pages/(pm)/drone-review/MissionViewer.tsx', import.meta.url), 'utf8')
  const progSrc = await readFile(new URL('../src/pages/(pm)/drone-review/progressiveDetectionReview.ts', import.meta.url), 'utf8')
  const vpSrc = await readFile(new URL('../src/pages/(pm)/drone-review/MissionViewport.tsx', import.meta.url), 'utf8')
  const reviewSrc = await readFile(new URL('../src/pages/(pm)/DroneMissionAIReview.tsx', import.meta.url), 'utf8')
  assert.ok(viewerSrc.includes("viewerMode === 'ORTHO' && !isPlaying"), 'MissionViewer must pause neighbor image prefetch while video is playing')
  assert.ok(progSrc.includes('const backgroundCap = blocked ? 0 : maxConcurrency - 1'), 'progressiveDetectionReview must pause background candidates during active video buffering')
  assert.ok(vpSrc.includes('data-testid="video-buffering-indicator"') && vpSrc.includes('onPauseClear'), 'MissionViewport must show real buffered-ahead status during buffering and clear it on pause')
  assert.ok(reviewSrc.includes('navDirectionRef'), 'DroneMissionAIReview must adapt prefetch order to user navigation direction')
})
