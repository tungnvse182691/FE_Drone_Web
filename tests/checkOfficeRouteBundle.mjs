import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

// Run against a production build emitted with vite build --manifest.
const outDir = process.argv[2]
assert.ok(outDir, 'Usage: node tests/checkOfficeRouteBundle.mjs <outDir>')
const manifest = JSON.parse(readFileSync(join(outDir, '.vite/manifest.json'), 'utf8'))
const entry = 'index.html'
const login = 'src/pages/(auth)/Login.tsx'

function findChunk(name) {
  const key = Object.keys(manifest).find(key => {
    const chunk = manifest[key]
    return chunk.isDynamicEntry && (key.endsWith(`/${name}.tsx`) || chunk.file.startsWith(`assets/${name}-`))
  })
  assert.ok(key, `Missing dynamic entry for ${name}`)
  return key
}

function staticFiles(roots) {
  const visited = new Set()
  const files = new Set()
  function visit(key) {
    if (visited.has(key)) return
    visited.add(key)
    const chunk = manifest[key]
    assert.ok(chunk, `Missing manifest entry for ${key}`)
    for (const file of [chunk.file, ...(chunk.css ?? []), ...(chunk.assets ?? [])]) files.add(file)
    for (const dependency of chunk.imports ?? []) visit(dependency)
  }
  roots.forEach(visit)
  return files
}

function measure(files) {
  const totals = { jsGzip: 0, cssGzip: 0, jsCssFiles: 0 }
  for (const file of files) {
    if (!/\.(js|css)$/.test(file)) continue
    const bytes = gzipSync(readFileSync(join(outDir, file))).length
    totals[file.endsWith('.js') ? 'jsGzip' : 'cssGzip'] += bytes
    totals.jsCssFiles++
  }
  return { ...totals, totalGzip: totals.jsGzip + totals.cssGzip }
}

// Both office roles currently resolve to the same shell chunk.
const shell = findChunk('SupLayout')
const calendar = findChunk('OfficeCalendarPage')
const routes = {
  entry: staticFiles([entry]),
  '/login': staticFiles(manifest[login] ? [entry, login] : [entry]),
  '/pm, /sup calendar': staticFiles([entry, shell, calendar]),
  '/pm/dashboard': staticFiles([entry, shell, findChunk('PMDashboard')]),
  '/sup/dashboard': staticFiles([entry, shell, findChunk('SupDashboard')]),
}
console.table(Object.fromEntries(Object.entries(routes).map(([route, files]) => [route, measure(files)])))

const initial = routes.entry
const loginFiles = routes['/login']
const calendarFiles = routes['/pm, /sup calendar']
const loginBackground = file => /\/login-drone-bg-/.test(file)
const offRouteCode = file => /\/(maplibre|PMDashboard|SupDashboard|OfficeMap)-/i.test(file)
const authenticatedPrefetchCode = file => /\/(routePrefetch|projectQueries|projectService)-/.test(file)
const leaks = [
  ...[...initial].filter(loginBackground).map(file => `entry references ${file}`),
  ...[...calendarFiles].filter(loginBackground).map(file => `calendar references ${file}`),
  ...[...loginFiles].filter(offRouteCode).map(file => `login loads ${file}`),
  ...[...loginFiles].filter(authenticatedPrefetchCode).map(file => `login loads ${file} before sign-in`),
  ...[...calendarFiles].filter(offRouteCode).map(file => `calendar loads ${file}`),
]
assert.deepEqual(leaks, [], 'Entry, login and calendar have route-local dependencies')
assert.ok(manifest[login]?.isDynamicEntry, 'The login screen must have a lazy route chunk')
assert.ok([...loginFiles].some(loginBackground), 'The login screen retains its background')
