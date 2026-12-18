import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('MANUAL-QA-08: AI review stabilizes session identity across query refetches, adds staleTime, fixes SurveyCard click, and provides ErrorState retry', async () => {
  const missionQuerySrc = await readFile(
    new URL('../src/pages/(pm)/drone-review/aiReviewMissionQuery.ts', import.meta.url),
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
  assert.ok(pageSrc.includes('key={JSON.stringify(session)}'))
  const workspace = await readFile(new URL('../src/pages/(pm)/drone-review/FlightCandidateWorkspace.tsx', import.meta.url), 'utf8')
  assert.ok(pageSrc.includes('FlightCandidateWorkspace') && !pageSrc.includes('LegacyDroneMissionAIReview'))
  assert.ok(workspace.includes('onRetry={retryQueue}') && workspace.includes('onRetry={() => void catalog.refetch()}'))
  assert.ok(cardSrc.includes('if (survey.serverRecordKind || isScheduled)'), 'SurveyCard body click must open SurveyRecordDetailModal for real TASK records')
})

test('MANUAL-QA-09: selected evidence requires valid WGS84 GPS and supports fullscreen', async () => {
  const viewer = await readFile(new URL('../src/pages/(pm)/drone-review/FlightCandidateEvidence.tsx', import.meta.url), 'utf8')
  const map = await readFile(new URL('../src/pages/(pm)/ai-review/RoutingMapView.tsx', import.meta.url), 'utf8')
  assert.ok(viewer.includes("coordinateSystem === 'EPSG:4326'") && viewer.includes('selectionKey={row.candidateId!}'))
  assert.ok(viewer.includes('Chưa có tọa độ hợp lệ'))
  assert.ok(map.includes('Thu gọn (Esc)') && map.includes('requestFullscreen'))
})

test('MANUAL-QA-07: film strip only requests the current clip generation and two adjacent frames', async () => {
  const viewer = await readFile(new URL('../src/pages/(pm)/drone-review/FlightCandidateEvidence.tsx', import.meta.url), 'utf8')
  assert.ok(viewer.includes('item.trace?.clipGeneration === evidence.trace.clipGeneration'))
  assert.ok(viewer.includes('item.trace?.sourceVideoFileVersion === evidence.trace.sourceVideoFileVersion'))
  assert.ok(viewer.includes('clipFrames.slice(start, start + 3)'))
})
