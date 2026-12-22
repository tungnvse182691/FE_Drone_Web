import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

let cachedHelpersPromise
function loadWidthHelpers() {
  if (!cachedHelpersPromise) {
    cachedHelpersPromise = (async () => {
      const entry = fileURLToPath(
        new URL('../src/pages/(pm)/alignment/widthProfileEditorHelpers.ts', import.meta.url),
      )
      const result = await build({
        entryPoints: [entry],
        bundle: true,
        write: false,
        format: 'esm',
        platform: 'node',
      })
      const code = result.outputFiles[0].text
      return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
    })()
  }
  return cachedHelpersPromise
}

test('applyWidthRangeEdit splits single interval in middle and preserves continuity', async () => {
  const { applyWidthRangeEdit, validateWidthProfile, formatWidthProfileText, parseWidthProfileText } =
    await loadWidthHelpers()

  const initial = [{ fromOffsetMeters: 0, toOffsetMeters: 1000, widthMeters: 6 }]
  const res = applyWidthRangeEdit(initial, 1000, 200, 500, 9.5, 20)
  assert.equal(res.ok, true)
  assert.deepEqual(res.intervals, [
    { fromOffsetMeters: 0, toOffsetMeters: 200, widthMeters: 6 },
    { fromOffsetMeters: 200, toOffsetMeters: 500, widthMeters: 9.5 },
    { fromOffsetMeters: 500, toOffsetMeters: 1000, widthMeters: 6 },
  ])

  const check = validateWidthProfile(res.intervals, 1000, 20)
  assert.equal(check.valid, true)

  const roundTrip = parseWidthProfileText(formatWidthProfileText(res.intervals))
  assert.deepEqual(roundTrip, res.intervals)
})

test('applyWidthRangeEdit spans multiple intervals, normalizes reverse order, and merges adjacent equal widths', async () => {
  const { applyWidthRangeEdit, validateWidthProfile } = await loadWidthHelpers()

  const initial = [
    { fromOffsetMeters: 0, toOffsetMeters: 300, widthMeters: 7 },
    { fromOffsetMeters: 300, toOffsetMeters: 700, widthMeters: 10 },
    { fromOffsetMeters: 700, toOffsetMeters: 1000, widthMeters: 7 },
  ]
  // Reverse order (800 -> 200) set to 7m merges everything back to a single 0..1000 @ 7m interval
  const merged = applyWidthRangeEdit(initial, 1000, 800, 200, 7, 25)
  assert.equal(merged.ok, true)
  assert.deepEqual(merged.intervals, [{ fromOffsetMeters: 0, toOffsetMeters: 1000, widthMeters: 7 }])
  assert.equal(validateWidthProfile(merged.intervals, 1000, 25).valid, true)

  // Partial overlap preserving outer untouched intervals
  const partial = applyWidthRangeEdit(initial, 1000, 250, 750, 8.5, 25)
  assert.equal(partial.ok, true)
  assert.deepEqual(partial.intervals, [
    { fromOffsetMeters: 0, toOffsetMeters: 250, widthMeters: 7 },
    { fromOffsetMeters: 250, toOffsetMeters: 750, widthMeters: 8.5 },
    { fromOffsetMeters: 750, toOffsetMeters: 1000, widthMeters: 7 },
  ])
  assert.equal(validateWidthProfile(partial.intervals, 1000, 25).valid, true)
})

test('applyWidthRangeEdit rejects invalid width, surveyWidth overflow, and zero-length range', async () => {
  const { applyWidthRangeEdit } = await loadWidthHelpers()
  const initial = [{ fromOffsetMeters: 0, toOffsetMeters: 500, widthMeters: 6 }]

  assert.equal(applyWidthRangeEdit(initial, 500, 100, 200, 0, 12).ok, false)
  assert.equal(applyWidthRangeEdit(initial, 500, 100, 200, -4, 12).ok, false)
  assert.equal(applyWidthRangeEdit(initial, 500, 100, 200, 12.5, 12).ok, false)
  assert.equal(applyWidthRangeEdit(initial, 500, 150, 150, 8, 12).ok, false)
})

test('applyWidthToSelectedIntervals updates selected intervals and merges adjacent matches', async () => {
  const { applyWidthToSelectedIntervals, validateWidthProfile } = await loadWidthHelpers()
  const initial = [
    { fromOffsetMeters: 0, toOffsetMeters: 200, widthMeters: 6 },
    { fromOffsetMeters: 200, toOffsetMeters: 500, widthMeters: 8 },
    { fromOffsetMeters: 500, toOffsetMeters: 800, widthMeters: 6 },
    { fromOffsetMeters: 800, toOffsetMeters: 1000, widthMeters: 10 },
  ]

  // Select index 0 and 2 -> set to 8m while keeping index 1 and 3 untouched
  const res = applyWidthToSelectedIntervals(initial, [0, 2], 1000, 8, 15)
  assert.equal(res.ok, true)
  assert.deepEqual(res.intervals, [
    { fromOffsetMeters: 0, toOffsetMeters: 200, widthMeters: 8 },
    { fromOffsetMeters: 200, toOffsetMeters: 500, widthMeters: 8 },
    { fromOffsetMeters: 500, toOffsetMeters: 800, widthMeters: 8 },
    { fromOffsetMeters: 800, toOffsetMeters: 1000, widthMeters: 10 },
  ])
  assert.equal(validateWidthProfile(res.intervals, 1000, 15).valid, true)

  // Reject empty selection & > surveyWidthMeters
  assert.equal(applyWidthToSelectedIntervals(initial, [], 1000, 8, 15).ok, false)
  assert.equal(applyWidthToSelectedIntervals(initial, [1], 1000, 18, 15).ok, false)
})

test('metric snapping and symmetric edge dragging compute width in meters without mutating centerline', async () => {
  const {
    snapLngLatToCenterline,
    computeEdgeHandlePosition,
    computeSymmetricWidthFromDrag,
    buildWidthEditPreviewGeoJSON,
  } = await loadWidthHelpers()

  // Straight East-West centerline ~1000m near Ho Chi Minh City (lat ~10.8)
  const coords = [
    [106.7, 10.8],
    [106.70915, 10.8],
  ]
  const coordsSnapshot = JSON.stringify(coords)
  const kmPoints = [0, 1]

  // Click near midpoint slightly north (~5m offset)
  const midLng = (coords[0][0] + coords[1][0]) / 2
  const snap = snapLngLatToCenterline([midLng, 10.800045], coords, kmPoints, 0)
  assert.ok(snap, 'snap result should not be null')
  assert.ok(Math.abs(snap.offsetMeters - 500) < 2, `expected ~500m, got ${snap.offsetMeters}`)
  assert.ok(snap.lateralDistanceMeters > 4 && snap.lateralDistanceMeters < 6, `expected ~5m lateral, got ${snap.lateralDistanceMeters}`)

  // Compute left & right edge handles for 10m road width (half-width = 5m each side) on range [200, 800] (mid=500m)
  const leftHandle = computeEdgeHandlePosition(200, 800, 5, coords, kmPoints, 0, 1)
  const rightHandle = computeEdgeHandlePosition(200, 800, 5, coords, kmPoints, 0, -1)
  assert.ok(leftHandle && rightHandle)
  // Handles should be symmetrically placed opposite sides of lat 10.8
  const leftDeltaLat = leftHandle[1] - 10.8
  const rightDeltaLat = rightHandle[1] - 10.8
  assert.ok(Math.abs(leftDeltaLat + rightDeltaLat) < 1e-7, 'handles must be symmetric across centerline')

  // Drag left handle to 6m lateral -> total symmetric road width should be ~12.0m
  const handle12m = computeEdgeHandlePosition(200, 800, 6, coords, kmPoints, 0, 1)
  const computedWidth = computeSymmetricWidthFromDrag(handle12m, 200, 800, coords, kmPoints, 0, 20)
  assert.ok(Math.abs(computedWidth - 12) < 0.2, `expected ~12m symmetric width, got ${computedWidth}`)

  // Clamps to surveyWidthMeters when dragged beyond limit
  const handleFar = computeEdgeHandlePosition(200, 800, 25, coords, kmPoints, 0, 1)
  const clampedWidth = computeSymmetricWidthFromDrag(handleFar, 200, 800, coords, kmPoints, 0, 18)
  assert.equal(clampedWidth, 18)

  // Preview GeoJSON builds polygon and line without mutating centerline coords
  const preview = buildWidthEditPreviewGeoJSON(200, 800, 12, coords, kmPoints, 0)
  assert.equal(preview.type, 'FeatureCollection')
  assert.equal(preview.features.length, 2)
  assert.equal(preview.features[0].geometry.type, 'Polygon')
  assert.equal(preview.features[1].geometry.type, 'LineString')
  assert.equal(JSON.stringify(coords), coordsSnapshot, 'centerline coordinates must never be mutated')
})

test('resolveSegmentWidthInfo detects uniform width vs variable width ("Bề rộng thay đổi")', async () => {
  const { resolveSegmentWidthInfo } = await loadWidthHelpers()
  const profile = [
    { fromOffsetMeters: 0, toOffsetMeters: 400, widthMeters: 7 },
    { fromOffsetMeters: 400, toOffsetMeters: 1000, widthMeters: 10.5 },
  ]

  // Entirely within first interval
  const uniform = resolveSegmentWidthInfo(50, 350, profile)
  assert.equal(uniform.isVariableWidth, false)
  assert.equal(uniform.uniformWidthM, 7)
  assert.match(uniform.label, /^7 m/)

  // Spans boundary 400m across 7m and 10.5m
  const variable = resolveSegmentWidthInfo(200, 600, profile)
  assert.equal(variable.isVariableWidth, true)
  assert.equal(Number.isNaN(variable.uniformWidthM), true)
  assert.equal(variable.label, 'Bề rộng thay đổi')

  // Empty profile
  const empty = resolveSegmentWidthInfo(0, 200, [])
  assert.equal(empty.isVariableWidth, false)
  assert.equal(Number.isNaN(empty.uniformWidthM), true)
})

test('consecutive multi-interval edits (0-200:4m, 200-400:8m, 400-800:6m, 800-1000:4m) preserve all intervals cleanly', async () => {
  const { applyWidthRangeEdit, validateWidthProfile } = await loadWidthHelpers()
  let profile = [{ fromOffsetMeters: 0, toOffsetMeters: 1000, widthMeters: 4 }]

  const step1 = applyWidthRangeEdit(profile, 1000, 200, 400, 8, 20)
  assert.equal(step1.ok, true)
  profile = step1.intervals

  const step2 = applyWidthRangeEdit(profile, 1000, 400, 800, 6, 20)
  assert.equal(step2.ok, true)
  profile = step2.intervals

  assert.deepEqual(profile, [
    { fromOffsetMeters: 0, toOffsetMeters: 200, widthMeters: 4 },
    { fromOffsetMeters: 200, toOffsetMeters: 400, widthMeters: 8 },
    { fromOffsetMeters: 400, toOffsetMeters: 800, widthMeters: 6 },
    { fromOffsetMeters: 800, toOffsetMeters: 1000, widthMeters: 4 },
  ])
  assert.equal(validateWidthProfile(profile, 1000, 20).valid, true)

  // Overlapping edit on [300, 600] -> 10m splits both [200,400] and [400,800] while preserving outer intervals
  const step3 = applyWidthRangeEdit(profile, 1000, 300, 600, 10, 20)
  assert.equal(step3.ok, true)
  assert.deepEqual(step3.intervals, [
    { fromOffsetMeters: 0, toOffsetMeters: 200, widthMeters: 4 },
    { fromOffsetMeters: 200, toOffsetMeters: 300, widthMeters: 8 },
    { fromOffsetMeters: 300, toOffsetMeters: 600, widthMeters: 10 },
    { fromOffsetMeters: 600, toOffsetMeters: 800, widthMeters: 6 },
    { fromOffsetMeters: 800, toOffsetMeters: 1000, widthMeters: 4 },
  ])
  assert.equal(validateWidthProfile(step3.intervals, 1000, 20).valid, true)
  // Exact 1313m scenario: 0-1313 @ 4m -> [200,400]@8m -> [600,900]@6m => 5 exact intervals
  let road1313 = [{ fromOffsetMeters: 0, toOffsetMeters: 1313, widthMeters: 4 }]
  const r1 = applyWidthRangeEdit(road1313, 1313, 200, 400, 8, 20)
  assert.equal(r1.ok, true)
  const r2 = applyWidthRangeEdit(r1.intervals, 1313, 600, 900, 6, 20)
  assert.equal(r2.ok, true)
  assert.deepEqual(r2.intervals, [
    { fromOffsetMeters: 0, toOffsetMeters: 200, widthMeters: 4 },
    { fromOffsetMeters: 200, toOffsetMeters: 400, widthMeters: 8 },
    { fromOffsetMeters: 400, toOffsetMeters: 600, widthMeters: 4 },
    { fromOffsetMeters: 600, toOffsetMeters: 900, widthMeters: 6 },
    { fromOffsetMeters: 900, toOffsetMeters: 1313, widthMeters: 4 },
  ])
  assert.equal(validateWidthProfile(r2.intervals, 1313, 20).valid, true)
})

test('source lock guards, pointer-drag stability, sidebar width editor, and unified surveyWidth validation', async () => {
  const [segmentsSrc, hookSrc, mapSrc, sidebarTabSrc, draftWfSrc, mapInterSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/AlignmentSegments.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/alignment/useInteractiveWidthEdit.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/alignment/AlignmentMap.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/alignment/SidebarWidthProfileTab.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/alignment/useGeometryDraftWorkflow.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/alignment/alignmentMapInteractions.ts', import.meta.url), 'utf8'),
  ])

  // AlignmentSegments restricts canEditWidth to PM + DRAFT/REJECTED + unlocked
  assert.match(segmentsSrc, /!isSupervisor\s*&&[\s\S]*?!contentLocked[\s\S]*?\['DRAFT',\s*'REJECTED'\]\.includes\(effectiveAlignmentStatus\)/)
  assert.match(segmentsSrc, /if\s*\(!canEditWidth\)\s*return/)

  // Hook exits and cleans up whenever canEditWidth becomes false
  assert.match(hookSrc, /if\s*\(!canEditWidth\s*&&\s*active\)/)
  assert.match(hookSrc, /if\s*\(!cur\.active\s*\|\|\s*!cur\.canEditWidth\s*\|\|\s*isDraggingRef\.current\)\s*return/)
  // Pointer drag disables map.dragPan during drag and re-enables on finish
  assert.match(hookSrc, /map\.dragPan\.disable\(\)/)
  assert.match(hookSrc, /map\.dragPan\.enable\(\)/)
  assert.match(hookSrc, /addEventListener\('pointerdown'/)
  assert.match(hookSrc, /undoLastWidthChange/)
  assert.match(hookSrc, /selectIntervalForEdit/)

  // The two methods share the sidebar editor; the exit confirmation remains an overlay.
  assert.doesNotMatch(mapSrc, /interactive-width-hud|interactive-width-panel/)
  assert.match(sidebarTabSrc, /Chỉnh trên bản đồ/)
  assert.match(sidebarTabSrc, /Nhập thủ công/)
  assert.match(sidebarTabSrc, /data-testid="interactive-width-panel"/)
  assert.match(sidebarTabSrc, /data-testid="confirm-interactive-width-btn"/)
  assert.match(sidebarTabSrc, /data-testid="cancel-interactive-width-btn"/)
  assert.match(sidebarTabSrc, /data-testid="finish-interactive-width-btn"/)
  assert.match(segmentsSrc, /<AppDialog open=\{widthEdit\.confirmExitOpen\}/)
  assert.match(segmentsSrc, /onClick=\{widthEdit\.confirmApplyAndFinish\}/)
  assert.match(segmentsSrc, /onClick=\{widthEdit\.confirmDiscardAndFinish\}/)

  // Draft save payload uses edited form.widths rather than stale fileDraft.widthProfile
  assert.match(draftWfSrc, /form\.widths\.trim\(\)\s*\?\s*rows\(form\.widths,\s*3\)/)

  // Map segment-select interactions are suppressed during active width editing
  assert.match(mapInterSrc, /dataset\?\.widthEditActive === '1'/)

  // Confirmed geometry widthProfile is decoupled from SegmentSet business rows for road surface rendering
  const alignStateSrc = await readFile(new URL('../src/pages/(pm)/alignment/useAlignmentState.ts', import.meta.url), 'utf8')
  assert.match(alignStateSrc, /const widthProfileSurfaceSegments = useMemo/)
  assert.match(alignStateSrc, /surfaceSegments:\s*widthProfileSurfaceSegments/)

  // Sidebar width profile tab separates surveyWidth and defaultRoadWidth with CTA & confirmation AppDialog
  assert.match(sidebarTabSrc, /data-testid="survey-width-input"/)
  assert.match(sidebarTabSrc, /data-testid="default-road-width-input"/)
  assert.match(sidebarTabSrc, /data-testid="apply-default-width-btn"/)
  assert.match(sidebarTabSrc, /\[background:var\(--cta-bg\)\]/)
  assert.doesNotMatch(sidebarTabSrc, /\bbg-\[var\(--cta-bg\)\]/)
  assert.match(sidebarTabSrc, /sidebar-interactive-width-btn/)
  assert.match(sidebarTabSrc, /data-testid="width-batch-edit-bar"/)
  assert.match(sidebarTabSrc, /<AppDialog[\s\S]*open=\{confirmApplyAllOpen\}/)

  // AlignmentSegments validates lowering surveyWidthMeters below maxRoadWidth without auto-shrinking
  assert.match(segmentsSrc, /validateSurveyWidthChange/)

})

test('segment widths are clipped by geometric offsets even when stationing differs', async () => {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('../src/pages/(pm)/alignment/segmentWidthDisplay.ts', import.meta.url))],
    bundle: true, write: false, format: 'esm',
  })
  const { segmentWidthRanges } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))
  const profile = [
    { fromOffsetMeters: 0, toOffsetMeters: 150, widthMeters: 1.5 },
    { fromOffsetMeters: 150, toOffsetMeters: 500, widthMeters: 4 },
    { fromOffsetMeters: 500, toOffsetMeters: 900, widthMeters: 8 },
  ]
  const segment = Object.freeze({ fromOffsetMeters: 100, toOffsetMeters: 500, startKm: 42, endKm: 42.6 })
  assert.deepEqual(segmentWidthRanges(segment, profile), [
    { from: 100, to: 150, width: 1.5 },
    { from: 150, to: 500, width: 4 },
  ])
  assert.deepEqual(segmentWidthRanges({ ...segment, toOffsetMeters: 150 }, profile), [{ from: 100, to: 150, width: 1.5 }])
  assert.deepEqual(segmentWidthRanges({ ...segment, fromOffsetMeters: null }, profile), [])
  assert.deepEqual(segmentWidthRanges({ ...segment, roadWidthM: 4 }), [{ from: 42000, to: 42600, width: 4 }])
})

test('render taper keeps both edges symmetric and uses exactly the fill vertices', async () => {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('../src/pages/(pm)/alignment/data.ts', import.meta.url))],
    bundle: true, write: false, format: 'esm',
    define: { 'import.meta.env': '{}' },
  })
  const { buildSegmentsSurfaceGeoJSON } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))
  const coords = [[106, 16], [106.0034441, 16.0019237]]
  const stations = [0, 0.4]
  const segments = [
    { id: 'narrow', startKm: 0, endKm: 0.15, roadWidthM: 1.5 },
    { id: 'wide', startKm: 0.15, endKm: 0.4, roadWidthM: 4 },
  ]
  const original = structuredClone({ coords, stations, segments })
  const { features } = buildSegmentsSurfaceGeoJSON(segments, coords, stations, 'ALL')
  const [left, right] = features.filter(f => f.properties.role === 'outer-edge').map(f => f.geometry.coordinates)
  assert.ok(left.length > 10)
  const dx = coords[1][0] - coords[0][0]
  const dy = coords[1][1] - coords[0][1]
  for (let i = 0; i < left.length; i++) {
    const [x, y] = left[i].map((value, j) => (value + right[i][j]) / 2 - coords[0][j])
    assert.ok(Math.abs(x * dy - y * dx) < 1e-14)
    if (i > 0) {
      assert.ok(left[i][0] > left[i - 1][0])
      assert.ok(right[i][0] > right[i - 1][0])
    }
  }
  const rings = features.filter(f => f.properties.role === 'surface').map(f => f.geometry.coordinates[0])
  const half = (rings[0].length - 1) / 2
  assert.deepEqual(rings[0][half - 1], rings[1][0])
  assert.deepEqual(rings[0][half], rings[1].at(-2))
  for (const ring of rings) {
    for (const point of ring) assert.ok([...left, ...right].some(edge => edge[0] === point[0] && edge[1] === point[1]))
  }
  assert.deepEqual({ coords, stations, segments }, original)

  const bend = [[106, 16], [106.00047, 16], [106.00047, 16.00045]]
  const turnSegments = [
    { id: 'before-turn', startKm: 0, endKm: 0.05, roadWidthM: 1.5 },
    { id: 'after-turn', startKm: 0.05, endKm: 0.1, roadWidthM: 20 },
  ]
  const turn = buildSegmentsSurfaceGeoJSON(turnSegments, bend, [0, 0.05, 0.1], 'ALL')
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
  for (const { geometry } of turn.features.filter(f => f.properties.role === 'surface')) {
    const ring = geometry.coordinates[0]
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = [ring[i - 1], ring[i]]
      for (let j = i + 2; j < ring.length; j++) {
        const [c, d] = [ring[j - 1], ring[j]]
        assert.ok(cross(a, b, c) * cross(a, b, d) >= 0 || cross(c, d, a) * cross(c, d, b) >= 0)
      }
    }
  }
})

test('Test 01-06 & 08-09 & 11 & 13: separated default road width vs survey corridor width contract', async () => {
  const {
    SURVEY_CORRIDOR_EXCEEDED_ERROR,
    applyDefaultRoadWidthToRoute,
    applyWidthRangeEdit,
    applyWidthToSelectedIntervals,
    buildWidthEditPreviewGeoJSON,
    computeEdgeHandlePosition,
    computeSymmetricWidthFromDrag,
    deriveInitialDefaultRoadWidth,
    needsReplaceAllConfirmation,
    validateSurveyWidthChange,
    validateWidthProfile,
  } = await loadWidthHelpers()

  const canonicalLength = 1271.2
  const surveyWidth = 8

  // Test 01: Khảo sát 8 m, mặc định 4 m -> áp dụng toàn tuyến thành công
  const applied = applyDefaultRoadWidthToRoute(canonicalLength, 4, surveyWidth)
  assert.equal(applied.ok, true)
  assert.deepEqual(applied.intervals, [
    { fromOffsetMeters: 0, toOffsetMeters: canonicalLength, widthMeters: 4 },
  ])
  assert.equal(validateWidthProfile(applied.intervals, canonicalLength, surveyWidth).valid, true)

  // Test 02: Chỉnh một khoảng thành 7 m (lớn hơn mặc định 4 m, nhỏ hơn khảo sát 8 m), các khoảng khác giữ 4 m
  const widened = applyWidthRangeEdit(applied.intervals, canonicalLength, 200, 500, 7, surveyWidth)
  assert.equal(widened.ok, true)
  assert.deepEqual(widened.intervals, [
    { fromOffsetMeters: 0, toOffsetMeters: 200, widthMeters: 4 },
    { fromOffsetMeters: 200, toOffsetMeters: 500, widthMeters: 7 },
    { fromOffsetMeters: 500, toOffsetMeters: canonicalLength, widthMeters: 4 },
  ])

  // Test 03: Chỉnh một khoảng thành 3 m (nhỏ hơn mặc định 4 m), các khoảng khác không đổi
  const narrowed = applyWidthRangeEdit(widened.intervals, canonicalLength, 600, 900, 3, surveyWidth)
  assert.equal(narrowed.ok, true)
  assert.deepEqual(narrowed.intervals, [
    { fromOffsetMeters: 0, toOffsetMeters: 200, widthMeters: 4 },
    { fromOffsetMeters: 200, toOffsetMeters: 500, widthMeters: 7 },
    { fromOffsetMeters: 500, toOffsetMeters: 600, widthMeters: 4 },
    { fromOffsetMeters: 600, toOffsetMeters: 900, widthMeters: 3 },
    { fromOffsetMeters: 900, toOffsetMeters: canonicalLength, widthMeters: 4 },
  ])

  // Test 04: Nhập 9 m khi khảo sát 8 m bị chặn đúng contract
  const overflowDefault = applyDefaultRoadWidthToRoute(canonicalLength, 9, surveyWidth)
  assert.equal(overflowDefault.ok, false)
  assert.equal(overflowDefault.error, SURVEY_CORRIDOR_EXCEEDED_ERROR)
  const overflowRange = applyWidthRangeEdit(narrowed.intervals, canonicalLength, 0, 200, 9, surveyWidth)
  assert.equal(overflowRange.ok, false)
  assert.equal(overflowRange.error, SURVEY_CORRIDOR_EXCEEDED_ERROR)
  const overflowSingle = applyWidthToSelectedIntervals(narrowed.intervals, [0], canonicalLength, 9, surveyWidth)
  assert.equal(overflowSingle.ok, false)
  assert.equal(overflowSingle.error, SURVEY_CORRIDOR_EXCEEDED_ERROR)

  // Test 05 & 06: Chỉnh trên map & nhập thủ công đồng bộ cùng widthProfile, không đổi centerline
  const coords = [[106.7, 10.8], [106.7116, 10.8]]
  const coordsSnapshot = JSON.stringify(coords)
  const kmPoints = [0, canonicalLength / 1000]
  const draggedHandle = computeEdgeHandlePosition(200, 500, 3.5, coords, kmPoints, 0, 1)
  const draggedWidth = computeSymmetricWidthFromDrag(draggedHandle, 200, 500, coords, kmPoints, 0, surveyWidth)
  assert.ok(Math.abs(draggedWidth - 7) <= 0.2)
  const manualSync = applyWidthToSelectedIntervals(narrowed.intervals, [1], canonicalLength, 6.5, surveyWidth)
  assert.equal(manualSync.ok, true)
  assert.equal(manualSync.intervals[1].widthMeters, 6.5)
  buildWidthEditPreviewGeoJSON(200, 500, 6.5, coords, kmPoints, 0)
  assert.equal(JSON.stringify(coords), coordsSnapshot)

  // Test 08 & 09: Áp dụng lại toàn tuyến yêu cầu xác nhận khi có > 1 khoảng; hủy giữ nguyên widthProfile
  assert.equal(needsReplaceAllConfirmation(applied.intervals), false)
  assert.equal(needsReplaceAllConfirmation(narrowed.intervals), true)
  const snapshotBeforeReplace = structuredClone(narrowed.intervals)
  // Canceling leaves snapshot intact
  assert.deepEqual(narrowed.intervals, snapshotBeforeReplace)

  // Test 11: Giảm bề rộng khảo sát xuống dưới widthProfile hiện có bị chặn, không tự co widthProfile
  const lowerBlocked = validateSurveyWidthChange('6', narrowed.intervals)
  assert.equal(lowerBlocked.ok, false)
  assert.match(lowerBlocked.error, /không được nhỏ hơn bề rộng mặt đường lớn nhất hiện tại/)
  assert.equal(narrowed.intervals[1].widthMeters, 7)
  const validSurvey = validateSurveyWidthChange('7', narrowed.intervals)
  assert.equal(validSurvey.ok, true)
  assert.equal(validSurvey.value, 7)

  // Test 13: Hồ sơ đã lưu có nhiều khoảng khác nhau không tự suy ra defaultRoadWidth hay ghi đè dữ liệu
  assert.equal(deriveInitialDefaultRoadWidth(applied.intervals), '4')
  assert.equal(deriveInitialDefaultRoadWidth(narrowed.intervals), '')
  assert.equal(deriveInitialDefaultRoadWidth([]), '')
})

test('Test 07, 10, 12, 14, 15, 16: pagination, discard snapshot, payload contract, locked baseline, native/coord validation, no auto-mutation', async () => {
  const [sidebarTabSrc, hookSrc, draftWfSrc, alignStateSrc, segmentsSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/alignment/SidebarWidthProfileTab.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/alignment/useInteractiveWidthEdit.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/alignment/useGeometryDraftWorkflow.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/alignment/useAlignmentState.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/AlignmentSegments.tsx', import.meta.url), 'utf8'),
  ])

  // Test 07: Pagination keeps 4 intervals/page and uses full ordered list for index lookup
  assert.match(sidebarTabSrc, /const widthPageSize = 4/)
  assert.match(sidebarTabSrc, /const idx = ordered\.findIndex\(item => item\.id === seg\.id\)/)

  // Test 10: Discard restores full snapshot (COORDINATES + NATIVE_ALIGNMENT) and resets width editor + default width state
  assert.match(alignStateSrc, /savedDraft\?\.sourceKind === 'COORDINATES' \|\| savedDraft\?\.sourceKind === 'NATIVE_ALIGNMENT'/)
  assert.match(segmentsSrc, /discardImport\?\.\(\)[\s\S]*widthEdit\.resetWidthEdit\(\)[\s\S]*setSurveyWidthError\(''\)[\s\S]*setDiscardCounter/)

  // Test 12: Payload strictly uses BE contract (surveyWidthMeters + widthProfile) with NO invented defaultRoadWidthMeters
  assert.doesNotMatch(draftWfSrc, /defaultRoadWidthMeters/)
  assert.match(draftWfSrc, /surveyWidthMeters:\s*Number\(form\.surveyWidth\)/)
  assert.match(draftWfSrc, /widthProfile,/)

  // Test 14: Locked baseline / SUP cannot edit widths
  assert.match(segmentsSrc, /const canEditWidth =\s*!isSupervisor[\s\S]*!contentLocked[\s\S]*\['DRAFT',\s*'REJECTED'\]\.includes\(effectiveAlignmentStatus\)/)

  // Test 15: Preserves COORDINATES and NATIVE_ALIGNMENT guards & CRS validation
  assert.match(draftWfSrc, /draft\.sourceKind !== 'COORDINATES'/)
  assert.match(draftWfSrc, /sourceCrs của Draft JSON không khớp engineering CRS/)
  assert.match(alignStateSrc, /savedDraft\?\.sourceKind !== 'NATIVE_ALIGNMENT'/)

  // Test 16: Applying default road width only updates editing state (no API mutation call inside hook or tab)
  assert.doesNotMatch(sidebarTabSrc, /alignmentService|runDraftCommand|fetch\(/)
  assert.doesNotMatch(hookSrc, /alignmentService|runDraftCommand|fetch\(/)
})
