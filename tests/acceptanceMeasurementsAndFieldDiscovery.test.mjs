import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

async function loadExportedFunctions(relPath) {
  const src = await readFile(new URL(relPath, import.meta.url), 'utf8')
  const { code } = await transform(src.replace(/^import .+$/gm, ''), { loader: 'tsx', format: 'esm' })
  return code
}

test('mapSubmissionMeasurements preserves instrument, method, notes, zero values, multiple rows, and trims empty strings', async () => {
  const src = await readFile(new URL('../src/api/services/acceptanceService.ts', import.meta.url), 'utf8')
  const fnMatch = src.match(/export function mapSubmissionMeasurements[\s\S]*?\n\}/)
  assert.ok(fnMatch, 'mapSubmissionMeasurements must be exported in acceptanceService.ts')
  const { code } = await transform(fnMatch[0], { loader: 'ts', format: 'esm' })
  const { mapSubmissionMeasurements } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

  // 1. Full measurement with instrument, method, notes
  const full = mapSubmissionMeasurements([
    {
      sampleId: 's-1',
      type: 'DepressionDepth',
      value: 2,
      state: 'KNOWN',
      dimension: 'LENGTH',
      unit: 'cm',
      instrument: 'thuoc do',
      method: 'do bang may do duong',
      notes: 'Đo tại mép trái làn xe',
      locationReason: 'Chưa có tọa độ quan sát',
      longitude: 106.7,
      latitude: 10.8,
    },
  ])
  assert.equal(full.length, 1)
  assert.equal(full[0].instrument, 'thuoc do')
  assert.equal(full[0].method, 'do bang may do duong')
  assert.equal(full[0].notes, 'Đo tại mép trái làn xe')
  assert.equal(full[0].value, 2)
  assert.equal(full[0].dimension, 'LENGTH')
  assert.equal(full[0].longitude, 106.7)
  assert.equal(full[0].latitude, 10.8)

  // 2. Multiple measurements with null notes and zero value (0 must be preserved!)
  const multi = mapSubmissionMeasurements([
    { sampleId: 's-a', type: 'DepressionDepth', value: 0, state: 'KNOWN', unit: 'mm', instrument: 'LASER', method: 'MANUAL', notes: null },
    { sampleId: 's-b', type: 'Area', value: 1.5, state: 'KNOWN', unit: 'm²', instrument: 'thuoc', method: 'oke', notes: '   ' },
  ])
  assert.equal(multi.length, 2)
  assert.equal(multi[0].value, 0)
  assert.equal(multi[0].notes, null)
  assert.equal(multi[1].value, 1.5)
  assert.equal(multi[1].notes, null)

  // 3. Verify acceptanceService uses mapSubmissionMeasurements for current (gated by evidenceMatches) & preserves full measurements on historical lineage
  assert.match(src, /evidenceMatches \? mapSubmissionMeasurements\(submission\?\.measurements\) : \[\]/)
  assert.match(src, /measurements: detail\?\.measurements \?\? \[\]/)
})

test('TechnicalCriteriaCard formats known enums to Vietnamese, preserves Crew free-text, hides empty Notes column, and SubmissionHistoryPanel renders measurements', async () => {
  const cardSrc = await readFile(new URL('../src/pages/(sup)/evidence-closeout/TechnicalCriteriaCard.tsx', import.meta.url), 'utf8')
  const histSrc = await readFile(new URL('../src/pages/(sup)/evidence-closeout/SubmissionHistoryPanel.tsx', import.meta.url), 'utf8')

  const helperMatch = cardSrc.match(/const KNOWN_METHOD_OR_INSTRUMENT_LABELS[\s\S]*?export function formatMeasurementMethodInstrument[\s\S]*?\n\}/)
  assert.ok(helperMatch, 'formatMeasurementMethodInstrument must exist in TechnicalCriteriaCard.tsx')
  const { code } = await transform(helperMatch[0], { loader: 'ts', format: 'esm' })
  const { formatMeasurementMethodInstrument } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

  assert.equal(formatMeasurementMethodInstrument('do bang may do duong', 'thuoc do'), 'do bang may do duong · thuoc do')
  assert.equal(formatMeasurementMethodInstrument('MANUAL', 'LASER'), 'Đo thủ công · Máy đo laser')
  assert.equal(formatMeasurementMethodInstrument(null, null), 'Chưa có thông tin')
  assert.equal(formatMeasurementMethodInstrument('', '  '), 'Chưa có thông tin')

  // Conditional Notes column
  assert.match(cardSrc, /const hasAnyNotes = measurements\.some/)
  assert.match(cardSrc, /\{hasAnyNotes && <th[^>]*>Ghi chú<\/th>\}/)
  // Historical submission panel displays measurements
  assert.match(histSrc, /formatMeasurementMethodInstrument/)
  assert.match(histSrc, /v\.measurements\.map/)
})

test('Field Discovery KEEP_NEW invalidation, child Fast Track visibility, notification & defect backlink, and no Fast Track duplicate policy panel', async () => {
  const [eligSrc, obsDetailSrc, verifySrc, ftPageSrc] = await Promise.all([
    readFile(new URL('../src/api/services/defectProposalEligibility.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/ai-review/FieldObservationDetail.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/DefectDetailVerify.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/FastTrackDispatch.tsx', import.meta.url), 'utf8'),
  ])

  const { code } = await transform(eligSrc.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
  const { evaluateDefectForNewPackage, classifyDefectForFastTrackList, isFastTrackListIncluded } = await import(
    'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
  )

  // Field Discovery KEEP_NEW -> new OPEN defect with no packages -> eligible for Normal & Fast Track
  assert.equal(evaluateDefectForNewPackage('OPEN', [], 'ready').eligible, true)
  assert.equal(isFastTrackListIncluded(classifyDefectForFastTrackList({ status: 'OPEN', defectStatus: 'OPEN', repairProfiles: [] })), true)

  // Field Discovery child Fast Track item (ReadyToAssign / Assigned) -> NEVER dropped by classifyDefectForFastTrackList
  assert.equal(
    classifyDefectForFastTrackList({
      itemId: 'ft-child-1',
      status: 'ReadyToAssign',
      defectStatus: 'OPEN',
      repairProfiles: [{ packageId: 'pkg-ft', allMandatoryResolved: false, items: [{ id: 'ft-child-1', mode: 'FastTrack', state: 'ReadyToAssign' }] }],
    }),
    'ACTIVE_FAST_TRACK',
  )
  assert.equal(
    isFastTrackListIncluded(
      classifyDefectForFastTrackList({
        itemId: 'ft-child-2',
        status: 'Assigned',
        defectStatus: 'OPEN',
        repairProfiles: [{ packageId: 'pkg-ft', allMandatoryResolved: false, items: [{ id: 'ft-child-2', mode: 'FastTrack', state: 'Assigned' }] }],
      }),
    ),
    true,
  )

  // FieldObservationDetail invalidates repair workflow after KEEP_NEW/LINK_EXISTING and links to the stock dossier
  assert.match(obsDetailSrc, /invalidateRepairWorkflow/)
  assert.match(obsDetailSrc, /\/pm\/defect-stock\//)
  assert.match(obsDetailSrc, /from=field-observations&observationId=/)

  // DefectDetailVerify returns directly to the originating FieldObservationDetail
  assert.match(verifySrc, /detailParams\.get\('from'\) === 'field-observations'/)
  assert.match(verifySrc, /\/pm\/defect-stock/)
  assert.match(verifySrc, /tab: 'pending'/)

  // FastTrackDispatch keeps distinct sibling keys (no duplicate PolicySection regression)
  assert.match(ftPageSrc, /key=\{`policy:\$\{authEpoch\}:\$\{selectedProjectId\}`\}/)
  assert.match(ftPageSrc, /key=\{`modals:\$\{authEpoch\}:\$\{selectedProjectId\}`\}/)
  assert.match(ftPageSrc, /key=\{`coverage:\$\{authEpoch\}:\$\{selectedProjectId\}`\}/)
})
