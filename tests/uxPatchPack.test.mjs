import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

// Load progressiveDetectionReview with mock surveyService
const progPath = new URL('../src/pages/(pm)/drone-review/progressiveDetectionReview.ts', import.meta.url)
const progText = await readFile(progPath, 'utf8')
const { code: progCode } = await transform(
  progText.replace(
    "import { AiReviewAttemptChanged, surveyService } from '../../../api/services/surveyService'",
    'const surveyService = globalThis.uxPerfService; class AiReviewAttemptChanged extends Error {}',
  ),
  { loader: 'ts', format: 'esm' },
)
globalThis.uxPerfService = {}
const { startMissionDetectionReview } = await import(
  'data:text/javascript;base64,' + Buffer.from(progCode).toString('base64')
)

// Extract pure date helpers from FormControls.tsx
const formControlsText = await readFile(new URL('../src/components/ui/FormControls.tsx', import.meta.url), 'utf8')
const helperBlockStart = formControlsText.indexOf('export function parseLocalIsoDate')
const helperBlockEnd = formControlsText.indexOf('/* Inputs: RgSearchField')
assert.ok(helperBlockStart > 0 && helperBlockEnd > helperBlockStart, 'date helper block must exist in FormControls.tsx')
const { code: dateCode } = await transform(formControlsText.slice(helperBlockStart, helperBlockEnd), {
  loader: 'ts',
  format: 'esm',
})
const { parseDirectDateInput, formatVnDisplayDate, formatLocalIsoDate } = await import(
  'data:text/javascript;base64,' + Buffer.from(dateCode).toString('base64')
)

test('UX-04: parseDirectDateInput accepts dd/mm/yyyy, d/m/yyyy, ddmmyyyy, yyyy-mm-dd and rejects invalid dates', () => {
  assert.equal(formatLocalIsoDate(parseDirectDateInput('07/12/2026')), '2026-12-07')
  assert.equal(formatLocalIsoDate(parseDirectDateInput('5/6/2028')), '2028-06-05')
  assert.equal(formatLocalIsoDate(parseDirectDateInput('15-08-2030')), '2030-08-15')
  assert.equal(formatLocalIsoDate(parseDirectDateInput('25122027')), '2027-12-25')
  assert.equal(formatLocalIsoDate(parseDirectDateInput('2029-03-14')), '2029-03-14')
  assert.equal(formatLocalIsoDate(parseDirectDateInput('29/02/2024')), '2024-02-29') // leap year
  assert.equal(formatVnDisplayDate(parseDirectDateInput('2026-12-07')), '07/12/2026')

  // Reject impossible calendar dates & malformed strings
  assert.equal(parseDirectDateInput('29/02/2025'), undefined)
  assert.equal(parseDirectDateInput('31/02/2026'), undefined)
  assert.equal(parseDirectDateInput('31/04/2026'), undefined)
  assert.equal(parseDirectDateInput('15/13/2026'), undefined)
  assert.equal(parseDirectDateInput('00/01/2026'), undefined)
  assert.equal(parseDirectDateInput('abc'), undefined)
  assert.equal(parseDirectDateInput(''), undefined)
})

test('PERF-01: live UI concurrency=8 hydrates in bounded parallel batches and reuses custom cached candidate reader', async () => {
  const ids = Array.from({ length: 20 }, (_, i) => `det-${i}`)
  const row = (id) => ({ id, status: 'UNKNOWN', stateUnknown: true, detailState: 'unloaded' })
  let inflight = 0
  let peakInflight = 0
  const seen = new Set()
  const controller = new AbortController()
  let lastState = null

  Object.assign(globalThis.uxPerfService, {
    async getReviewVideoSource() {
      return { sourceVideoFileId: 'vid-1' }
    },
  })

  startMissionDetectionReview(
    {},
    {},
    controller.signal,
    (s) => { lastState = s },
    '',
    {
      concurrency: 8,
      async getReviewWork() {
        return { currentAttemptId: 'att-1', sourceVideoFileId: 'vid-1' }
      },
      async getReviewDetectionPage() {
        return { items: ids.map(row), hasMore: false }
      },
      async getReviewCandidate(_m, _s, _w, id) {
        assert.ok(!seen.has(id), `duplicate candidate fetch for ${id}`)
        seen.add(id)
        inflight++
        peakInflight = Math.max(peakInflight, inflight)
        await new Promise((r) => setTimeout(r, 8))
        inflight--
        return { ...row(id), detailState: 'ready', stateUnknown: false, status: 'PENDING', frameFileId: `frame-${id}` }
      },
    },
  )

  for (let i = 0; i < 100 && (!lastState?.listComplete || !lastState.items.every((x) => x.detailState === 'ready')); i++) {
    await new Promise((r) => setTimeout(r, 10))
  }
  controller.abort()

  assert.equal(lastState?.items.length, 20)
  assert.ok(lastState.items.every((x) => x.detailState === 'ready'))
  assert.ok(peakInflight >= 6 && peakInflight <= 8, `expected bounded batch concurrency 6..8, got ${peakInflight}`)
})

test('UX-01 / UX-02 / UX-03: static guardrails for Alignment text contrast, AI Review fallback, and AI Filter RgSelect', async () => {
  const alignmentMap = await readFile(new URL('../src/pages/(pm)/alignment/AlignmentMap.tsx', import.meta.url), 'utf8')
  const alignmentPage = await readFile(new URL('../src/pages/(pm)/AlignmentSegments.tsx', import.meta.url), 'utf8')
  const triageList = await readFile(new URL('../src/pages/(pm)/drone-review/FlightCandidateWorkspace.tsx', import.meta.url), 'utf8')
  const aiReview = await readFile(new URL('../src/pages/(pm)/DroneMissionAIReview.tsx', import.meta.url), 'utf8')

  assert.ok(!alignmentMap.includes('text-slate-100 text-xs tracking-wide uppercase'), 'HUD header must not hardcode low-contrast text-slate-100 on the light surface')
  assert.ok(alignmentMap.includes('alignment-route-type-badge'), 'HUD must render structured TRỤC CHÍNH / TUYẾN NHÁNH badge')
  const segments = await readFile(new URL('../src/pages/(pm)/alignment/SidebarSegmentsTab.tsx', import.meta.url), 'utf8')
  assert.ok(segments.includes('<RgSelect') && alignmentPage.includes('const routeAction = geometryRead.currentRoutes.length > 0 && <RgSelect') && !alignmentPage.includes('<select aria-label="Tuyến hiện hành'), 'Use the shared selector in the segment sidebar and route picker')
  assert.ok(triageList.includes('candidateSourceLabels') && triageList.includes('decisionLabels'))
  assert.ok(aiReview.includes('if (!session) return <p role="alert"') && aiReview.includes('<FlightCandidateWorkspace'))
  assert.ok(triageList.includes('catalog.isError && <ErrorState') && triageList.includes('!requested'))
})
