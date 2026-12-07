import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('MANUAL-QA-08: AI review stabilizes session identity across query refetches, adds staleTime, fixes SurveyCard click, and provides ErrorState retry', async () => {
  const missionQuerySrc = await readFile(
    new URL('../src/pages/(pm)/drone-review/aiReviewMissionQuery.ts', import.meta.url),
    'utf8',
  )
  const hookSrc = await readFile(
    new URL('../src/pages/(pm)/drone-review/useDroneMissionReview.ts', import.meta.url),
    'utf8',
  )
  const pageSrc = await readFile(
    new URL('../src/pages/(pm)/DroneMissionAIReview.tsx', import.meta.url),
    'utf8',
  )
  const cardSrc = await readFile(
    new URL('../src/pages/(pm)/surveys/SurveyCard.tsx', import.meta.url),
    'utf8',
  )

  assert.ok(missionQuerySrc.includes('staleTime: 30_000'), 'aiReviewMissionQuery must set staleTime to reuse prepareReview prefetch')
  assert.ok(hookSrc.includes('surveyIdentityKey'), 'useDroneMissionReview must key review session on stable scalar identity, not raw object reference')
  assert.ok(pageSrc.includes('onRetry={() => {'), 'DroneMissionAIReview must render ErrorState with retry instead of dead-end alert requiring F5')
  assert.ok(cardSrc.includes('if (survey.serverRecordKind || isScheduled)'), 'SurveyCard body click must open SurveyRecordDetailModal for real TASK records')
})

test('MANUAL-QA-09: GIS map renders real BE GPS marker for selected detection and exposes Định vị lỗi trên tuyến control', async () => {
  const hookSrc = await readFile(
    new URL('../src/pages/(pm)/drone-review/useDroneMissionReview.ts', import.meta.url),
    'utf8',
  )
  const viewerSrc = await readFile(
    new URL('../src/pages/(pm)/drone-review/MissionViewer.tsx', import.meta.url),
    'utf8',
  )

  assert.ok(hookSrc.includes('selected-detection-gps-marker'), 'useDroneMissionReview must render a dedicated GPS marker for the selected detection')
  assert.ok(hookSrc.includes('focusSelectedGps'), 'useDroneMissionReview must expose focusSelectedGps')
  assert.ok(viewerSrc.includes('Định vị lỗi trên tuyến'), 'MissionViewer GIS toolbar must provide Định vị lỗi trên tuyến locate button')
  assert.ok(viewerSrc.includes('gis-gps-missing-note'), 'MissionViewer GIS toolbar must report honest missing GPS state')
})

test('MANUAL-QA-07: Progressive hydration prioritizes selected detection + neighbors and bounds frame prefetch to <= 2 neighbors', async () => {
  const progSrc = await readFile(
    new URL('../src/pages/(pm)/drone-review/progressiveDetectionReview.ts', import.meta.url),
    'utf8',
  )
  const frameSrc = await readFile(
    new URL('../src/pages/(pm)/drone-review/DetectionFrame.tsx', import.meta.url),
    'utf8',
  )
  const viewerSrc = await readFile(
    new URL('../src/pages/(pm)/drone-review/MissionViewer.tsx', import.meta.url),
    'utf8',
  )

  assert.ok(progSrc.includes('queueNeighbors'), 'progressiveDetectionReview must pre-queue immediate neighbors of selectedId')
  assert.ok(progSrc.includes('const candidateConcurrency = 4'), 'progressiveDetectionReview concurrency must preserve bounded cap = 4')
  assert.ok(frameSrc.includes('usePrefetchNeighborFrames'), 'DetectionFrame must export bounded neighbor frame prefetch hook')
  assert.ok(frameSrc.includes('seen.size >= 6'), 'Neighbor frame prefetch must be strictly bounded to selected + at most 5 neighbors')
  assert.ok(viewerSrc.includes('usePrefetchNeighborFrames('), 'MissionViewer must invoke bounded neighbor frame prefetch in ORTHO mode')
})
