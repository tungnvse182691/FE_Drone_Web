import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import test from 'node:test'

const { outputFiles: [bundle] } = await build({
  entryPoints: [fileURLToPath(new URL('./buildRoadCorridorOutline.ts', import.meta.url))],
  bundle: true, write: false, format: 'esm', platform: 'node',
})
const { buildRoadCorridorOutline } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.contents).toString('base64'))

const origin = [105.8, 21]
const eastMPerDegree = 103970.6
const northMPerDegree = 110715.9
const point = (east, north) => [origin[0] + east / eastMPerDegree, origin[1] + north / northMPerDegree]
const metres = ([lng, lat]) => [(lng - origin[0]) * eastMPerDegree, (lat - origin[1]) * northMPerDegree]
const section = (fromM, toM, widthM) => ({ fromM, toM, widthM })
const within = (actual, expected, tolerance = 0.004) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `Expected ${actual} m to be within ${tolerance} m of ${expected} m`)

function offsetAt(edge, east) {
  const metric = edge.map(metres)
  const end = metric.findIndex(([x]) => x >= east)
  assert.ok(end > 0, `Missing the edge at ${east} m`)
  const [x1, y1] = metric[end - 1]
  const [x2, y2] = metric[end]
  return y1 + ((east - x1) / (x2 - x1)) * (y2 - y1)
}

function assertSimple(edge) {
  const orientation = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  const points = edge.map(metres)
  assert.ok(points.length >= 2)
  assert.notDeepEqual(points[0], points.at(-1))
  for (let i = 1; i < points.length; i++) {
    assert.ok(points[i].every(Number.isFinite))
    assert.notDeepEqual(points[i - 1], points[i])
    for (let j = i + 2; j < points.length; j++) {
      const [a, b, c, d] = [points[i - 1], points[i], points[j - 1], points[j]]
      const boxesTouch = [0, 1].every(axis =>
        Math.max(a[axis], b[axis]) >= Math.min(c[axis], d[axis]) &&
        Math.max(c[axis], d[axis]) >= Math.min(a[axis], b[axis]))
      if (boxesTouch) {
        assert.ok(orientation(a, b, c) * orientation(a, b, d) > 0 ||
          orientation(c, d, a) * orientation(c, d, b) > 0, 'Edge intersects itself')
      }
    }
  }
}

test('measures a 3 to 4 metre width change along a four-metre smoothstep taper', () => {
  const line = Object.freeze([Object.freeze(point(0, 0)), Object.freeze(point(60, 0))])
  const profile = Object.freeze([Object.freeze(section(0, 30, 3)), Object.freeze(section(30, 60, 4))])
  const edges = buildRoadCorridorOutline(line, profile)
  assert.equal(edges.length, 2)
  for (const [index, edge] of edges.entries()) {
    const sign = index === 0 ? 1 : -1
    within(offsetAt(edge, 27) * sign, 1.5)
    within(offsetAt(edge, 29) * sign, 1.578125)
    within(offsetAt(edge, 30) * sign, 1.75)
    within(offsetAt(edge, 31) * sign, 1.921875)
    within(offsetAt(edge, 33) * sign, 2)
    assertSimple(edge)
  }
})

test('keeps the physical offsets through a right-angle bend with a repeated vertex', () => {
  const [left, right] = buildRoadCorridorOutline(
    [point(0, 0), point(15, 0), point(15, 0), point(15, 15)], [section(0, 30, 4)])
  for (const [edge, corner, end] of [
    [left, [13, 2], [13, 15]],
    [right, [17, -2], [17, 15]],
  ]) {
    assertSimple(edge)
    assert.ok(edge.map(metres).some(([x, y]) => Math.hypot(x - corner[0], y - corner[1]) < 0.004))
    const [x, y] = metres(edge.at(-1))
    within(x, end[0])
    within(y, end[1])
  }
})

test('clamps adjacent tapers to half the shorter profile section', () => {
  const edges = buildRoadCorridorOutline([point(0, 0), point(2, 0)], [
    section(0, 0.5, 3), section(0.5, 1.5, 4), section(1.5, 2, 3),
  ])
  assert.equal(edges.length, 2)
  const [left] = edges
  within(offsetAt(left, 0.25), 1.5)
  within(offsetAt(left, 0.5), 1.75)
  within(offsetAt(left, 1), 2)
  within(offsetAt(left, 1.5), 1.75)
  within(offsetAt(left, 1.75), 1.5)
})

test('keeps acute turns bounded and removes the inside loop of a tight U-turn', () => {
  const line = [point(0, 0), point(12, 0), point(12, 1), point(2, 1)]
  const edges = buildRoadCorridorOutline(line, [section(0, 23, 6)])
  assert.equal(edges.length, 2)
  for (const edge of edges) {
    assertSimple(edge)
    assert.ok(edge.map(metres).every(([x, y]) => x >= -3.1 && x <= 15.1 && y >= -3.1 && y <= 4.1))
  }
  const acute = buildRoadCorridorOutline(
    [point(0, 0), point(12, 0), point(2, 2)], [section(0, 22.2, 4)])
  assert.equal(acute.length, 2)
  for (const edge of acute) {
    assertSimple(edge)
    assert.ok(edge.map(metres).every(([x]) => x < 16.1))
  }
})

test('returns an empty outline for malformed routes and unusable profiles', () => {
  const line = [point(0, 0), point(60, 0)]
  for (const profile of [
    [], [section(5, 60, 4)], [section(0, 30, 4)], [section(0, 100, 4)],
    [section(0, 30, 4), section(35, 60, 4)], [section(0, 30, 4), section(25, 60, 4)],
    [section(0, 60, NaN)], [section(0, 60, 0)],
  ]) assert.deepEqual(buildRoadCorridorOutline(line, profile), [])
  for (const invalid of [[], [line[0]], [line[0], line[0]], [line[0], [NaN, 21]], [line[0], [105, 91]]]) {
    assert.deepEqual(buildRoadCorridorOutline(invalid, [section(0, 60, 4)]), [])
  }
})
