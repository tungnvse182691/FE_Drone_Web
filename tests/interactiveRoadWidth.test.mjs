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

test('source lock guards prevent width editing on SUBMITTED, CONFIRMED, and Supervisor roles', async () => {
  const [segmentsSrc, hookSrc, mapSrc, sidebarTabSrc, segCardSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/AlignmentSegments.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/alignment/useInteractiveWidthEdit.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/alignment/AlignmentMap.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/alignment/SidebarWidthProfileTab.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/alignment/SidebarSegmentCard.tsx', import.meta.url), 'utf8'),
  ])

  // AlignmentSegments restricts canEditWidth to PM + DRAFT/REJECTED + unlocked
  assert.match(segmentsSrc, /!isSupervisor\s*&&[\s\S]*?!contentLocked[\s\S]*?\['DRAFT',\s*'REJECTED'\]\.includes\(effectiveAlignmentStatus\)/)
  assert.match(segmentsSrc, /if\s*\(!canEditWidth\)\s*return/)

  // Hook exits and cleans up whenever canEditWidth becomes false
  assert.match(hookSrc, /if\s*\(!canEditWidth\s*&&\s*active\)/)
  assert.match(hookSrc, /if\s*\(!cur\.active\s*\|\|\s*!cur\.canEditWidth\)\s*return/)

  // Map tool & HUD only shown when allowed and expose Xác nhận / Hủy + m/Km
  assert.match(mapSrc, /data-testid="toggle-interactive-width-btn"/)
  assert.match(mapSrc, /data-testid="interactive-width-hud"/)
  assert.match(mapSrc, /data-testid="confirm-interactive-width-btn"/)

  // Sidebar width profile tab exposes batch edit & interactive button only when editable
  assert.match(sidebarTabSrc, /data-testid="sidebar-interactive-width-btn"/)
  assert.match(sidebarTabSrc, /data-testid="width-batch-edit-bar"/)

  // Segment card displays "Bề rộng thay đổi" for multi-width segments
  assert.match(segCardSrc, /Bề rộng thay đổi/)
})
